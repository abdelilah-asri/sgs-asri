/* ===========================================================================
   SGS ASRI — lecture des fichiers tabulaires, sans bibliothèque externe.

   .xlsx  : archive ZIP + XML, décompressée par le navigateur
            (DecompressionStream "deflate-raw"), toutes les feuilles lues.
   .csv / .tsv / .txt : séparateur détecté (; , tabulation |), guillemets gérés.

   Aucune requête réseau, aucun CDN, aucune dépendance : le fichier de
   l'établissement ne quitte jamais le poste.
   =========================================================================== */
(function () {
  "use strict";

  var MAX_LIGNES = 20000;      // garde-fou : au-delà, la feuille est tronquée

  /* ------------------------------------------------------------------ ZIP */
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function texte(b) { return new TextDecoder("utf-8").decode(b); }

  function entrees(buf) {
    var b = new Uint8Array(buf), i, eocd = -1, out = {};
    for (i = b.length - 22; i >= 0 && i > b.length - 70000; i--) {
      if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("archive ZIP illisible (le fichier n'est pas un .xlsx valide)");
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16);
    for (i = 0; i < n; i++) {
      if (u32(b, off) !== 0x02014b50) break;
      var methode = u16(b, off + 10), taille = u32(b, off + 20);
      var nlen = u16(b, off + 28), elen = u16(b, off + 30), clen = u16(b, off + 32);
      var lho = u32(b, off + 42);
      var nom = texte(b.subarray(off + 46, off + 46 + nlen));
      var dstart = lho + 30 + u16(b, lho + 26) + u16(b, lho + 28);
      out[nom] = { methode: methode, data: b.subarray(dstart, dstart + taille) };
      off += 46 + nlen + elen + clen;
    }
    return out;
  }

  function gonfler(bytes) {
    if (typeof DecompressionStream === "undefined") {
      return Promise.reject(new Error("ce navigateur ne sait pas décompresser un fichier Excel ; " +
        "enregistrez la feuille en CSV et importez-la"));
    }
    var flux = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(flux).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }

  function lire(e, nom) {
    var f = e[nom];
    if (!f) return Promise.resolve(null);
    if (f.methode === 0) return Promise.resolve(f.data);
    return gonfler(f.data);
  }

  function xml(bytes) { return new DOMParser().parseFromString(texte(bytes), "application/xml"); }

  /* ------------------------------------------------------- classeur Excel */
  function chainesPartagees(bytes) {
    var doc = xml(bytes), sis = doc.getElementsByTagName("si"), out = [];
    for (var i = 0; i < sis.length; i++) {
      var ts = sis[i].getElementsByTagName("t"), t = "";
      for (var j = 0; j < ts.length; j++) t += ts[j].textContent || "";
      out.push(t);
    }
    return out;
  }

  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(String(ref || "").toUpperCase());
    if (!m) return -1;
    var s = m[1], n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
  }

  function feuillesClasseur(wbBytes, relBytes, e) {
    var out = [];
    if (wbBytes) {
      var doc = xml(wbBytes), sl = doc.getElementsByTagName("sheet");
      var cibles = {};
      if (relBytes) {
        var rd = xml(relBytes), rels = rd.getElementsByTagName("Relationship");
        for (var r = 0; r < rels.length; r++) {
          var id = rels[r].getAttribute("Id"), tg = rels[r].getAttribute("Target") || "";
          cibles[id] = tg.replace(/^\/?xl\//, "").replace(/^\.\//, "");
        }
      }
      for (var i = 0; i < sl.length; i++) {
        var rid = sl[i].getAttribute("r:id") || sl[i].getAttribute("id");
        var chemin = cibles[rid] || ("worksheets/sheet" + (i + 1) + ".xml");
        out.push({ nom: sl[i].getAttribute("name") || ("Feuille " + (i + 1)), chemin: "xl/" + chemin.replace(/^xl\//, "") });
      }
    }
    if (!out.length) {
      Object.keys(e).filter(function (k) { return /^xl\/worksheets\/.*\.xml$/.test(k); }).sort()
        .forEach(function (k, i) { out.push({ nom: "Feuille " + (i + 1), chemin: k }); });
    }
    return out;
  }

  function lignesFeuille(bytes, shared) {
    var doc = xml(bytes), rows = doc.getElementsByTagName("row"), out = [];
    for (var r = 0; r < rows.length && out.length < MAX_LIGNES; r++) {
      var cells = rows[r].getElementsByTagName("c"), ligne = [];
      for (var c = 0; c < cells.length; c++) {
        var cell = cells[c], ci = colIndex(cell.getAttribute("r"));
        if (ci < 0) ci = ligne.length;
        var type = cell.getAttribute("t"), val = "";
        if (type === "s") {
          var v = cell.getElementsByTagName("v")[0];
          val = v ? (shared[parseInt(v.textContent, 10)] || "") : "";
        } else if (type === "inlineStr") {
          var is = cell.getElementsByTagName("t")[0];
          val = is ? (is.textContent || "") : "";
        } else if (type === "b") {
          var vb = cell.getElementsByTagName("v")[0];
          val = vb && String(vb.textContent).trim() === "1" ? "Vrai" : "Faux";
        } else {
          var v2 = cell.getElementsByTagName("v")[0];
          val = v2 ? (v2.textContent || "") : "";
        }
        while (ligne.length < ci) ligne.push("");
        ligne[ci] = String(val).replace(/\u00a0/g, " ").trim();
      }
      out.push(ligne);
    }
    return out;
  }

  function lireClasseur(buf) {
    var e;
    try { e = entrees(buf); }
    catch (err) { return Promise.reject(err); }
    return Promise.all([
      lire(e, "xl/sharedStrings.xml"),
      lire(e, "xl/workbook.xml"),
      lire(e, "xl/_rels/workbook.xml.rels")
    ]).then(function (r) {
      var shared = r[0] ? chainesPartagees(r[0]) : [];
      var liste = feuillesClasseur(r[1], r[2], e);
      if (!liste.length) throw new Error("aucune feuille de calcul dans ce classeur");
      return Promise.all(liste.map(function (f) {
        return lire(e, f.chemin).then(function (bytes) {
          return { nom: f.nom, rows: bytes ? lignesFeuille(bytes, shared) : [] };
        });
      }));
    }).then(function (liste) {
      var garde = liste.filter(function (f) {
        return f.rows.some(function (l) { return l.join("").trim().length > 0; });
      });
      if (!garde.length) throw new Error("classeur vide : aucune ligne de données");
      return { sheets: garde };
    });
  }

  /* ------------------------------------------------------------ CSV / TSV */
  function compter(horsGuillemets, c) {
    var n = 0;
    for (var i = 0; i < horsGuillemets.length; i++) if (horsGuillemets.charAt(i) === c) n++;
    return n;
  }
  function detecterSep(txt) {
    var t = String(txt || "").split(/\r?\n/).slice(0, 5).join("\n");
    var propre = t.replace(/"[^"]*"/g, "");
    var cands = [";", "\t", ",", "|"], best = ";", n = -1;
    cands.forEach(function (c) {
      var k = compter(propre, c);
      if (k > n) { n = k; best = c; }
    });
    return best;
  }

  function lireDelimite(txt, sep) {
    var s = String(txt || "").replace(/^\ufeff/, "");
    var d = sep || detecterSep(s);
    var rows = [], ligne = [], cell = "", q = false, i = 0;
    while (i < s.length && rows.length < MAX_LIGNES) {
      var c = s.charAt(i);
      if (q) {
        if (c === '"') {
          if (s.charAt(i + 1) === '"') { cell += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        cell += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === d) { ligne.push(cell); cell = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { ligne.push(cell); rows.push(ligne); ligne = []; cell = ""; i++; continue; }
      cell += c; i++;
    }
    if (cell.length || ligne.length) { ligne.push(cell); rows.push(ligne); }
    return rows.map(function (l) {
      return l.map(function (v) { return String(v).replace(/\u00a0/g, " ").trim(); });
    }).filter(function (l) { return l.join("").trim().length > 0; });
  }

  /* --------------------------------------------------------- point d'entrée */
  function extension(nom) {
    var m = /\.([a-z0-9]+)$/i.exec(String(nom || ""));
    return m ? m[1].toLowerCase() : "";
  }

  function lireFichier(file) {
    var ext = extension(file && file.name);
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error("lecture du fichier impossible")); };
      fr.onload = function () {
        try {
          if (ext === "xlsx" || ext === "xlsm") {
            lireClasseur(fr.result).then(function (wb) { res({ nom: file.name, sheets: wb.sheets }); }, rej);
            return;
          }
          if (ext === "xls") {
            rej(new Error("le format .xls (Excel 97-2003) n'est pas pris en charge : " +
              "ouvrez le fichier et enregistrez-le en .xlsx ou en .csv"));
            return;
          }
          var txt = typeof fr.result === "string" ? fr.result : texte(new Uint8Array(fr.result));
          var rows = lireDelimite(txt, ext === "tsv" ? "\t" : "");
          if (!rows.length) { rej(new Error("fichier vide : aucune ligne de données")); return; }
          res({ nom: file.name, sheets: [{ nom: "Feuille 1", rows: rows }] });
        } catch (err) { rej(err); }
      };
      if (ext === "xlsx" || ext === "xlsm") fr.readAsArrayBuffer(file);
      else fr.readAsText(file, "utf-8");
    });
  }

  /* Numéro de série Excel -> date ISO (les classeurs stockent les dates ainsi) */
  function dateSerie(v) {
    var n = Number(String(v == null ? "" : v).replace(",", "."));
    if (!isFinite(n) || n < 1 || n > 120000) return "";
    var ms = Math.round((n - 25569) * 86400 * 1000);
    var d = new Date(ms);
    if (isNaN(d.getTime())) return "";
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }

  window.SGSX = {
    lireFichier: lireFichier,
    lireClasseur: lireClasseur,
    lireDelimite: lireDelimite,
    detecterSep: detecterSep,
    dateSerie: dateSerie,
    MAX_LIGNES: MAX_LIGNES
  };
})();
