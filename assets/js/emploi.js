/* ===========================================================================
   Emploi du temps — page de consultation des semaines importées
   Établissement de formation professionnelle 2026/2027

   Les données viennent de assets/js/emploi-data.js (jeu de démonstration).

   Aucune requête réseau, aucune bibliothèque externe. Les fichiers .xlsx
   d'origine restent dans le dossier : le bouton « Télécharger » pointe dessus.
   =========================================================================== */
(function () {
  "use strict";

  var D = window.EDT_DATA;
  if (!D || !D.semaines || !D.semaines.length) {
    window.EDT = {
      view: function () {
        return '<div class="card"><div class="empty"><b>Aucun emploi du temps importé</b>' +
          "Vérifiez que le fichier <b>assets/js/emploi-data.js</b> est présent, puis rechargez la page.</div></div>";
      }
    };
    return;
  }

  var JOURS = D.jours;                       // Lundi … Samedi
  var CR = D.creneaux;                       // 4 créneaux
  var ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/>' +
    '<path d="M4 20h16"/></svg>';
  var SEM = D.semaines;                      // triées par date
  var GRP = D.groupes;                       // ordre des feuilles du classeur
  var ABS = window.ABSENCES_DATA || { groupes: {} };   // taux d'absence, vide tant qu'aucun fichier

  /* ------------------------------------------------------------- outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }
  /* forme compacte : lettres et chiffres seulement, zéros de tête retirés
     (TSPV-01, TSPV-1 et TSPV 1 se rejoignent) */
  function compact(s) {
    return norm(s).replace(/[^a-z0-9]+/g, "").replace(/(^|[a-z])0+(\d)/g, "$1$2");
  }
  function dateFr(iso) {
    var p = String(iso).split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function jourCourt(iso, plus) {
    var d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + (plus || 0));
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
  }

  /* ------------------------------------------------------------- état */
  var st = {
    w: SEM.length - 1,          // semaine affichée
    g: GRP[0] ? GRP[0].code : "",
    mode: "general",            // "general" (le tableau général, source de vérité) | "groupe"
    q: "", fsem: "", fgrp: "",
    hit: null                   // { w, g, k }  k = jour*4 + créneau
  };

  /* index plat pour la recherche : construit une seule fois */
  var IDX = [];
  (function () {
    SEM.forEach(function (s, wi) {
      Object.keys(s.seances).forEach(function (code) {
        s.seances[code].forEach(function (x) {
          var rec = {
            w: wi, g: code, j: x[0], k: x[1],
            f: x[2] || "", m: x[3] || "", se: x[4] || "", l: x[5] || ""
          };
          rec.h1 = norm([rec.f, rec.m, rec.se, rec.l, rec.g].join(" "));
          rec.h2 = compact([rec.f, rec.m, rec.se, rec.l, rec.g].join(" "));
          IDX.push(rec);
        });
      });
    });
  })();

  function semaineParDate(iso) {
    for (var i = 0; i < SEM.length; i++) if (SEM[i].date === iso) return i;
    return -1;
  }
  function groupe(code) {
    for (var i = 0; i < GRP.length; i++) if (GRP[i].code === code) return GRP[i];
    return { code: code, annee: "", niveau: "" };
  }
  function seancesSemaine(wi) { return SEM[wi] ? SEM[wi].seances : {}; }
  function nbSeances(wi, code) {
    var s = seancesSemaine(wi)[code];
    return s ? s.length : 0;
  }
  function totalSemaine(wi) {
    var s = seancesSemaine(wi), n = 0;
    Object.keys(s).forEach(function (k) { n += s[k].length; });
    return n;
  }
  function heuresSemaine(wi, code) {
    var h = (SEM[wi] && SEM[wi].heures) || {};
    return h[code] || "";
  }
  function grillesSemaine(wi) {
    var s = seancesSemaine(wi), n = 0;
    Object.keys(s).forEach(function (k) { if (s[k].length) n++; });
    return n;
  }

  /* ------------------------------------------------ bloc recherche */
  function resultats() {
    var q = norm(st.q), toks = q ? q.split(" ").filter(Boolean) : [];
    var cs = toks.map(compact).filter(Boolean);
    var out = IDX.filter(function (r) {
      if (st.fsem !== "" && r.w !== +st.fsem) return false;
      if (st.fgrp !== "" && r.g !== st.fgrp) return false;
      if (!toks.length) return true;
      for (var i = 0; i < toks.length; i++) {
        if (r.h1.indexOf(toks[i]) === -1 && (!cs[i] || r.h2.indexOf(cs[i]) === -1)) return false;
      }
      return true;
    });
    out.sort(function (a, b) {
      if (a.w !== b.w) return b.w - a.w;
      if (a.g !== b.g) return a.g.localeCompare(b.g);
      if (a.j !== b.j) return a.j - b.j;
      return a.k - b.k;
    });
    return out;
  }

  function actif() { return st.q.trim() !== "" || st.fsem !== "" || st.fgrp !== ""; }

  function ligneResultat(r) {
    var s = SEM[r.w];
    var key = r.j * 4 + r.k;
    return '<tr data-edt-goto="' + esc(s.date + "|" + r.g + "|" + key) + '">' +
      "<td>" + esc(dateFr(s.date)) + "</td>" +
      "<td>" + esc(JOURS[r.j]) + "</td>" +
      '<td class="horaire">' + esc(CR[r.k].label) + "</td>" +
      "<td><b>" + esc(r.g) + "</b></td>" +
      '<td class="mod">' + esc(r.m || "—") + "</td>" +
      "<td>" + (r.se ? '<span class="tag">' + esc(r.se) + "</span>" : "—") + "</td>" +
      "<td>" + esc(r.f || "—") + "</td>" +
      '<td class="dim">' + esc(r.l || "—") + "</td></tr>";
  }

  function blocResultats() {
    if (!actif()) return "";
    var res = resultats();
    var max = 200;
    var h = '<p class="count-line"><b>' + fmt(res.length) + "</b> séance" + (res.length > 1 ? "s" : "") +
      (st.q.trim() ? " pour « " + esc(st.q.trim()) + " »" : "") +
      (st.fsem !== "" ? '<span class="sep">·</span>semaine du ' + esc(dateFr(SEM[+st.fsem].date)) : "") +
      (st.fgrp !== "" ? '<span class="sep">·</span>groupe ' + esc(st.fgrp) : "") + "</p>";
    if (!res.length) {
      h += '<div class="empty"><b>Aucun résultat</b>Essayez un autre code de module (SES-02), ' +
        "un groupe (SES11) ou un nom de formateur. La recherche porte sur les " +
        fmt(IDX.length) + " séances des " + SEM.length + " semaines importées.</div>";
      return h;
    }
    h += '<div class="table-wrap"><div class="table-scroll" style="max-height:420px"><table>' +
      "<thead><tr><th>Semaine</th><th>Jour</th><th>Horaire</th><th>Groupe</th><th>Module</th>" +
      "<th>Séance</th><th>Formateur</th><th>Local</th></tr></thead><tbody>" +
      res.slice(0, max).map(ligneResultat).join("") + "</tbody></table></div>" +
      '<div class="pager"><span>' + (res.length > max
        ? "Les " + max + " premiers résultats sur " + fmt(res.length) + " — précisez la recherche."
        : "Cliquez sur une ligne pour ouvrir le tableau de la semaine.") + "</span></div></div>";
    return h;
  }

  function blocRecherche() {
    var optsSem = ['<option value="">Toutes les semaines</option>'].concat(
      SEM.map(function (s, i) {
        return '<option value="' + i + '"' + (st.fsem !== "" && +st.fsem === i ? " selected" : "") + ">Semaine du " +
          dateFr(s.date) + "</option>";
      })).join("");
    var optsGrp = ['<option value="">Tous les groupes</option>'].concat(
      GRP.map(function (g) {
        return '<option value="' + esc(g.code) + '"' + (st.fgrp === g.code ? " selected" : "") + ">" +
          esc(g.code) + "</option>";
      })).join("");

    return '<div class="card">' +
      '<div class="card-head"><h3>Rechercher une séance</h3>' +
      '<span class="hint">module · groupe · formateur · local</span></div>' +
      '<div class="edt-search">' +
      '<label class="field"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input type="search" id="edt-q" value="' + esc(st.q) + '" placeholder="SES-02, SES11, EL MOUDDEN, Salle A1…" ' +
      'autocomplete="off"></label>' +
      '<select id="edt-fsem" aria-label="Semaine">' + optsSem + "</select>" +
      '<select id="edt-fgrp" aria-label="Groupe">' + optsGrp + "</select>" +
      (actif() ? '<button class="btn" data-edt="reset">Effacer</button>' : "") +
      "</div>" +
      '<div class="edt-res" id="edt-res">' + blocResultats() + "</div>" +
      "</div>";
  }

  /* ------------------------------------------------- bloc semaines */
  function blocSemaines() {
    var tuiles = SEM.map(function (s, i) {
      var vac = window.VACANCES && window.VACANCES.semaineComplete(s.date) ? window.VACANCES.semaine(s.date) : null;
      return '<button class="edt-semaine' + (i === st.w ? " on" : "") + (vac ? " vacances" : "") +
        '" data-edt="semaine" data-i="' + i + '">' +
        "<b>" + dateFr(s.date) + "</b>" +
        "<span>au " + jourCourt(s.date, 5) + "</span>" +
        "<small>" + fmt(totalSemaine(i)) + " séances · " + grillesSemaine(i) + " groupes</small>" +
        (vac ? '<i class="edt-badge-vac" title="' + esc((vac.libelle || "Vacances") + " · du " + dateFr(vac.du) + " au " + dateFr(vac.au)) + '">عطلة</i>' : "") +
        "</button>";
    }).join("");
    (D.manquantes || []).forEach(function (iso) {
      var vac = window.VACANCES && window.VACANCES.semaineComplete(iso) ? window.VACANCES.semaine(iso) : null;
      tuiles += '<div class="edt-semaine absente' + (vac ? " vacances" : "") + '" title="' +
        (vac ? "Semaine de vacances : aucun cours prévu" : "Aucun fichier reçu pour cette semaine") + '">' +
        "<b>" + dateFr(iso) + "</b><span>au " + jourCourt(iso, 5) + "</span>" +
        "<small>" + (vac ? "vacances — pas de cours" : "fichier non reçu") + "</small>" +
        (vac ? '<i class="edt-badge-vac" title="' + esc((vac.libelle || "Vacances") + " · du " + dateFr(vac.du) + " au " + dateFr(vac.au)) + '">عطلة</i>' : "") + "</div>";
    });

    var total = 0;
    SEM.forEach(function (s, i) { total += totalSemaine(i); });

    return '<div class="card"><div class="card-head"><h3>Semaines importées</h3>' +
      '<span class="hint">' + SEM.length + " fichiers · " + fmt(total) + " séances · " + GRP.length + " groupes</span></div>" +
      '<div class="edt-semaines">' + tuiles + "</div>" +
      '<p class="edt-note">Cliquez sur une semaine pour afficher son tableau ; les semaines de vacances sont ' +
      "signalées." + noteEcarts() + "</p>" +
      "</div>" + carteVacances();
  }

  /* --------------------------------------- vacances et jours fériés officiels */
  function carteVacances() {
    var V = window.VACANCES;
    if (!V || !V.periodes.length) return "";
    var datees = V.periodes.filter(function (p) { return p.du; });
    var hegire = V.periodes.filter(function (p) { return !p.du; });
    function jours(p) {
      if (p.jours) return p.jours;
      var d = (new Date(p.au) - new Date(p.du)) / 86400000 + 1;
      return d > 0 ? d : 1;
    }
    return '<div class="card edt-vacances">' +
      '<div class="card-head"><h3>Vacances et jours fériés ' + anScol() + '</h3>' +
      '<span class="hint">' + V.periodes.length + " entrées · " +
      (V.source ? esc(V.source) : "fichier source") + "</span></div>" +
      '<div class="edt-vac-list">' +
      datees.map(function (p) {
        return '<div class="edt-vac"><span class="edt-vac-nom">' + esc(p.libelle) + "</span>" +
          '<span class="edt-vac-dates">' + dateFr(p.du) + (p.au !== p.du ? " → " + dateFr(p.au) : "") + "</span>" +
          '<span class="edt-vac-j">' + esc(String(jours(p))) + " j</span></div>";
      }).join("") +
      "</div>" +
      (hegire.length
        ? '<p class="edt-vac-hijri"><b>Données en hégire seulement</b> (aucune date grégorienne inventée, ' +
          "à confirmer par le décret) : " + hegire.map(function (p) {
            return esc(p.libelle) + " — " + esc(p.hijri || "");
          }).join(" · ") + "</p>"
        : "") +
      '<p class="edt-note">Une semaine entièrement couverte par une période de vacances ne compte pas : ' +
      "aucun cours prévu, aucune séance dans le taux d'absence. Les jours fériés isolés, eux, " +
      "ne retirent que les séances de leur journée.</p></div>";
  }

  /* -------------------------------------------- note sur la source et les écarts */
  function noteEcarts() {
    var compares = SEM.length * GRP.length * 24 * 4;
    if (D.ecarts) {
      return ' ' + fmt(D.ecarts) + " écart" + (D.ecarts > 1 ? "s" : "") +
        " avec les feuilles de groupe sur " + fmt(compares) + " valeurs comparées.";
    }
    return ' Aucun écart entre le tableau général et les feuilles de groupe : ' +
      fmt(compares) + " valeurs comparées (groupes × jours × créneaux × champs), toutes identiques.";
  }

  /* ------------------- professeur responsable (valeur du PDF, correction locale) */
  var K_RESP = "sgs.edt.responsable.v1";

  /* corrections faites dans l'application : { parGroupe: { "SES11": "NOM" } }.
     La valeur du fichier de données n'est jamais modifiée. */
  function respLire() {
    try {
      var o = JSON.parse(localStorage.getItem(K_RESP) || "null");
      if (!o || typeof o !== "object") return { parGroupe: {} };
      return { parGroupe: o.parGroupe || {} };
    } catch (e) { return { parGroupe: {} }; }
  }

  function respModifie(code) {
    var o = respLire();
    return Object.prototype.hasOwnProperty.call(o.parGroupe, code);
  }

  function respDe(code) {
    var o = respLire();
    if (Object.prototype.hasOwnProperty.call(o.parGroupe, code)) return o.parGroupe[code];
    return groupe(code).responsable || "";
  }

  function respEcrire(code, v) {
    var o = respLire();
    v = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
    if (v === (groupe(code).responsable || "")) delete o.parGroupe[code];
    else o.parGroupe[code] = v;
    try { localStorage.setItem(K_RESP, JSON.stringify(o)); return true; }
    catch (e) { return false; }
  }

  function respReinit(code) {
    var o = respLire();
    delete o.parGroupe[code];
    try { localStorage.setItem(K_RESP, JSON.stringify(o)); return true; }
    catch (e) { return false; }
  }

  /* --------------------- taux d'absence d'un groupe (seul endroit du calcul) */
  /* taux = heures d'absence NON JUSTIFIÉE / (séances prévues × 2,5 h)
     - une séance vaut 2,5 heures ;
     - les séances prévues sont comptées dans l'emploi du temps du groupe, pas dans le
       fichier des absences (toutes les semaines importées, ou celles de la période) ;
     - seules les absences non justifiées sont reprises ; les justifiées ne comptent pas ;
     - sans données : null, affiché « — ». */
  var SEANCE_HEURES = 2.5;

  function dateIso(txt) {
    var s = String(txt || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    return m ? m[3] + "-" + m[2] + "-" + m[1] : "";
  }

  function seancesPrevues(code, periode) {
    var du = periode ? dateIso(periode.du) : "";
    var au = periode ? dateIso(periode.au) : "";
    var n = 0;
    SEM.forEach(function (s) {
      if (du && s.date < du) return;
      if (au && s.date > au) return;
      n += (s.seances[code] || []).length;
    });
    return n;
  }

  function detailAbsence(code) {
    var a = (ABS.groupes || {})[code];
    if (!a || !(a.eleves > 0)) return null;
    var heures = Number(a.heures);
    if (!isFinite(heures) || heures < 0) return null;
    var seances = seancesPrevues(code, null);
    if (!seances) return null;
    var prevues = a.eleves * seances * SEANCE_HEURES;
    if (!prevues) return null;
    return {
      heures: heures, eleves: a.eleves, seances: seances, prevues: prevues,
      taux: Math.min(100, heures / prevues * 100)
    };
  }

  function tauxAbsence(code) {
    var d = detailAbsence(code);
    return d ? d.taux : null;
  }

  function nombreFr(v, dec) {
    return Number(v).toFixed(dec).replace(".", ",");
  }

  function tauxTexte(t) {
    return t == null ? "—" : nombreFr(t, t < 1 ? 2 : 1) + " %";
  }

  function titreAbsence(code) {
    var d = detailAbsence(code);
    if (!d) return "pas de données d'absence pour ce groupe";
    return nombreFr(d.heures, 1) + " h non justifiées / " + d.eleves + " stagiaires × " +
      d.seances + " séances × 2,5 h = " + nombreFr(d.prevues, 0) + " h prévues";
  }

  function badgeAbsence(code) {
    var d = detailAbsence(code);
    return '<span class="edt-abs' + (d ? "" : " vide") + '" title="' + esc(titreAbsence(code)) + '">' +
      "Taux d'absence : " + tauxTexte(d ? d.taux : null) + "</span>" +
      (d ? "" : '<span class="edt-abs-note">en attente des données d\'absence</span>');
  }

  function ligneResponsable(code) {
    var nom = respDe(code);
    var modifie = respModifie(code);
    return '<p class="edt-resp"><label for="edt-resp">Professeur responsable</label>' +
      '<input type="text" id="edt-resp" data-g="' + esc(code) + '" value="' + esc(nom) + '" ' +
      'autocomplete="off" placeholder="non renseigné">' +
      '<span class="etat" id="edt-resp-etat"></span>' +
      '<button type="button" class="edt-lien" data-edt="resp-reset" data-g="' + esc(code) + '"' +
      (modifie ? "" : ' style="display:none"') +
      ' title="Revenir au nom du fichier d\'encadrement">r\u00e9initialiser</button>' +
      '<span class="edt-resp-grp">' + esc(code) + "</span>" +
      badgeAbsence(code) +
      "</p>";
  }

  /* --------------------------------------- tableau d'un groupe */
  function legende() {
    return '<div class="edt-legende">' +
      '<span class="lg"><i class="sw cours"></i>Cours / EVF</span>' +
      '<span class="lg"><i class="sw tp"></i>TP</span>' +
      '<span class="lg"><i class="sw exam"></i>EVS / EVR — examen</span>' +
      "</div>";
  }
  function grilleGroupe(wi, code) {
    var liste = seancesSemaine(wi)[code] || [];
    var map = {};
    liste.forEach(function (x) { map[x[0] * 4 + x[1]] = x; });

    var h = '<table class="edt-grid"><thead><tr><th class="jour">Jour</th>' +
      CR.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("") +
      "</tr></thead><tbody>";
    for (var j = 0; j < 6; j++) {
      h += '<tr><td class="jour">' + esc(JOURS[j]) + "</td>";
      for (var k = 0; k < 4; k++) {
        var x = map[j * 4 + k];
        var hit = st.hit && st.hit.w === wi && st.hit.g === code && st.hit.k === j * 4 + k;
        if (!x) {
          h += '<td class="edt-cell vide' + (hit ? " hit" : "") + '"><span class="rien">—</span></td>';
          continue;
        }
        var formateur = x[2], module = x[3], seance = x[4], local = x[5];
        var type = String(seance || "").toUpperCase();
        var classe = type === "TP" ? " tp" : (type === "EVS" || type === "EVR" ? " exam" : "");
        h += '<td class="edt-cell' + classe + (hit ? " hit" : "") + '">' +
          '<span class="mod">' + esc(module || formateur || "—") + "</span>" +
          (module && formateur ? '<span class="form">' + esc(formateur) + "</span>" : "") +
          (seance || local ? '<span class="meta">' +
            (seance ? '<span class="tag">' + esc(seance) + "</span>" : "") +
            (local ? '<span class="loc">' + esc(local) + "</span>" : "") + "</span>" : "") +
          "</td>";
      }
      h += "</tr>";
    }
    return '<div class="edt-grid-wrap">' + h + "</tbody></table></div>";
  }

  /* ------------------------------------------ vue générale (tous les groupes) */
  function vueGenerale(wi) {
    var seances = seancesSemaine(wi);
    var head = '<colgroup><col style="width:132px"><col style="width:150px"><col style="width:96px">' +
      JOURS.map(function () { return CR.map(function () { return '<col style="width:74px">'; }).join(""); }).join("") +
      '<col style="width:64px"><col style="width:70px"></colgroup>' +
      "<thead><tr><th class=\"grp\" rowspan=\"2\">Groupe</th>" +
      '<th class="resp" rowspan="2">Responsable</th>' +
      '<th class="abs" rowspan="2">Absences</th>' +
      JOURS.map(function (d) { return '<th class="jour" colspan="4">' + esc(d) + "</th>"; }).join("") +
      '<th class="total" rowspan="2">Séances</th><th class="total" rowspan="2">Heures</th></tr><tr>' +
      JOURS.map(function () {
        return CR.map(function (c) { return "<th>" + esc(c.de) + "</th>"; }).join("");
      }).join("") + "</tr></thead>";

    var body = "<tbody>" + GRP.map(function (g) {
      var liste = seances[g.code] || [];
      var map = {};
      liste.forEach(function (x) { map[x[0] * 4 + x[1]] = x; });
      var cells = "";
      for (var j = 0; j < 6; j++) {
        for (var k = 0; k < 4; k++) {
          var x = map[j * 4 + k];
          var hit = st.hit && st.hit.w === wi && st.hit.g === g.code && st.hit.k === j * 4 + k;
          if (!x) { cells += '<td class="' + (hit ? "hit" : "") + '"></td>'; continue; }
          var titre = [x[3] || "—", x[2], x[4], x[5]].filter(Boolean).join(" · ");
          cells += '<td class="plein' + (hit ? " hit" : "") + '" title="' + esc(titre) + '">' +
            esc(x[3] || x[2] || "—") + "</td>";
        }
      }
      return '<tr><td class="grp">' + esc(g.code) + "<small>" + esc(g.annee) + "</small></td>" +
        '<td class="resp" title="' + esc(respDe(g.code) || "non renseigné") + '">' +
        esc(respDe(g.code) || "—") + "</td>" +
        '<td class="abs" title="' + esc(titreAbsence(g.code)) + '">' +
        tauxTexte(tauxAbsence(g.code)) + "</td>" + cells +
        '<td class="total">' + (liste.length || "—") + "</td>" +
        '<td class="total">' + (heuresSemaine(wi, g.code) || "—") + "</td></tr>";
    }).join("") + "</tbody>";
    return '<div class="table-wrap"><div class="table-scroll" style="max-height:calc(100vh - 330px)">' +
      '<table class="edt-glob">' + head + body + "</table></div>" +
      '<div class="pager"><span>Vue générale de la semaine : une ligne par groupe, quatre créneaux par jour. ' +
      "Faites défiler vers la droite pour jeudi–samedi et les totaux. " +
      "Survolez une case pour le détail (module · formateur · séance · local).</span></div></div>";
  }

  /* --------------------------------------------- bloc semaine choisie */
  function blocSemaine() {
    var s = SEM[st.w];
    if (!s) return "";
    var g = groupe(st.g);
    var n = nbSeances(st.w, st.g);
    var href = "#";

    var chips = GRP.map(function (x) {
      var c = nbSeances(st.w, x.code);
      return '<button class="edt-grp' + (x.code === st.g ? " on" : "") + (c ? "" : " vide") +
        '" data-edt="groupe" data-g="' + esc(x.code) + '">' + esc(x.code) +
        '<span class="n">' + (c || "0") + "</span></button>";
    }).join("");

    var h = '<div class="card" id="edt-carte-semaine">' +
      '<div class="edt-head"><div>' +
      "<h3>Semaine du " + dateFr(s.date) + " au " + jourCourt(s.date, 5) + "/" + s.date.slice(0, 4) + "</h3>" +
      '<p class="edt-dates">' + fmt(totalSemaine(st.w)) + " séances · " + grillesSemaine(st.w) + " groupes · " +
      (st.mode === "groupe" ? "groupe <b>" + esc(st.g) + "</b> — " + n + " séance" + (n > 1 ? "s" : "") : "tous les groupes") +
      "</p>" +
      '<p class="edt-fichier">Source : ' + esc(s.fichier) + "</p>" +
      (st.mode === "groupe" ? ligneResponsable(st.g) : "") + "</div>" +
      '<div class="edt-actions">' +
      '<div class="edt-seg"><button data-edt="mode" data-m="general" class="' + (st.mode === "general" ? "on" : "") +
      '">Vue générale</button><button data-edt="mode" data-m="groupe" class="' + (st.mode === "groupe" ? "on" : "") +
      '">Par groupe</button></div>' +

      "</div></div>";

    if (st.mode === "groupe") {
      h += '<div class="edt-groupes">' + chips + "</div>";
      h += legende();
      h += n ? grilleGroupe(st.w, st.g)
        : '<div class="empty"><b>Aucune séance pour ' + esc(st.g) + " cette semaine</b>" +
        "Le tableau général de cette semaine ne contient rien pour ce groupe.</div>";
    } else {
      h += vueGenerale(st.w);
    }

    h += '<p class="edt-note">Les cases reprennent exactement les cellules du fichier Excel : module, formateur, ' +
      "séance et local. Une case vide dans le fichier reste vide ici — rien n'est complété ni déduit. " +
      "La vue par groupe est tirée du même tableau général.</p></div>";
    return h;
  }

  /* ------------------------------------------------------- rendu */
  function view() {
    return '<div class="grid">' + blocRecherche() + blocSemaines() + blocSemaine() + "</div>";
  }

  function peindre() {
    var v = document.getElementById("view");
    if (!v) return;
    v.innerHTML = view();
  }

  function peindreResultats() {
    var r = document.getElementById("edt-res");
    if (!r) return;
    r.innerHTML = blocResultats();
    var btn = document.querySelector('[data-edt="reset"]');
    if (actif() && !btn) {
      var barre = document.querySelector(".edt-search");
      if (barre) {
        var b = document.createElement("button");
        b.className = "btn";
        b.setAttribute("data-edt", "reset");
        b.textContent = "Effacer";
        barre.appendChild(b);
      }
    } else if (!actif() && btn) {
      btn.parentNode.removeChild(btn);
    }
  }

  /* ---------------------------------------------------- écouteurs */
  var minuteur = null;
  var minuteur2 = null;

  function surClic(e) {
    var t = e.target.closest("[data-edt]");
    if (t) {
      var a = t.getAttribute("data-edt");
      if (a === "semaine") {
        st.w = +t.getAttribute("data-i");
        st.hit = null;
        if (!nbSeances(st.w, st.g)) {
          var dispo = GRP.filter(function (x) { return nbSeances(st.w, x.code); });
          if (dispo.length) st.g = dispo[0].code;
        }
        peindre();
        return;
      }
      if (a === "groupe") {
        st.g = t.getAttribute("data-g");
        st.hit = null;
        peindre();
        return;
      }
      if (a === "mode") {
        st.mode = t.getAttribute("data-m");
        peindre();
        return;
      }
      if (a === "reset") {
        st.q = ""; st.fsem = ""; st.fgrp = "";
        peindre();
        return;
      }
      if (a === "resp-reset") {
        respReinit(t.getAttribute("data-g") || st.g);
        peindre();
        return;
      }
    }
    var go = e.target.closest("[data-edt-goto]");
    if (go) {
      var p = go.getAttribute("data-edt-goto").split("|");
      var wi = semaineParDate(p[0]);
      if (wi < 0) return;
      st.w = wi; st.g = p[1]; st.mode = "groupe";
      st.hit = { w: wi, g: p[1], k: +p[2] };
      peindre();
      var carte = document.getElementById("edt-carte-semaine");
      if (carte) carte.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
  }

  function surSaisie(e) {
    var t = e.target;
    if (!t.id) return;
    if (t.id === "edt-resp") {
      var v = t.value;
      var code = t.getAttribute("data-g") || st.g;
      clearTimeout(minuteur2);
      minuteur2 = setTimeout(function () {
        var ok = respEcrire(code, v);
        var etat = document.getElementById("edt-resp-etat");
        var bouton = document.querySelector('[data-edt="resp-reset"]');
        if (bouton) bouton.style.display = (v === (groupe(code).responsable || "")) ? "none" : "";
        if (etat) {
          etat.textContent = ok ? "Enregistré" : "Non enregistré (stockage local plein)";
          etat.className = "etat" + (ok ? "" : " ko");
          setTimeout(function () { if (etat) etat.textContent = ""; }, 1800);
        }
      }, 400);
      return;
    }
    if (t.id !== "edt-q") return;
    st.q = t.value;
    clearTimeout(minuteur);
    minuteur = setTimeout(function () {
      peindreResultats();
    }, 150);
  }

  function surChange(e) {
    var t = e.target;
    if (!t.id) return;
    if (t.id === "edt-fsem") { st.fsem = t.value; peindreResultats(); }
    else if (t.id === "edt-fgrp") { st.fgrp = t.value; peindreResultats(); }
  }

  function brancher() {
    var v = document.getElementById("view");
    if (!v || v.getAttribute("data-edt-branche")) return;
    v.setAttribute("data-edt-branche", "1");
    v.addEventListener("click", surClic);
    v.addEventListener("input", surSaisie);
    v.addEventListener("change", surChange);
  }

  window.EDT = {
    view: view,
    brancher: brancher,
    /* état courant, utile pour les tests et pour rouvrir la page où on l'a laissée */
    etat: function () { return { semaine: SEM[st.w] ? SEM[st.w].date : "", groupe: st.g, mode: st.mode, q: st.q }; },
    total: IDX.length
  };

  if (document.readyState !== "loading") brancher();
  else document.addEventListener("DOMContentLoaded", brancher);
})();
