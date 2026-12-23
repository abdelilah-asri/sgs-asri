/* ===========================================================================
   Programme de formation — modules et horaires par filière et par année
   Établissement de formation professionnelle 2026/2027

   Les modules viennent de assets/js/programme-data.js (jeu de démonstration).
   La page n'invente aucun
   module et aucune heure : ce que le fichier ne donne pas reste absent.

   Les heures « au planning » sont comptées dans l'emploi du temps importé
   (assets/js/emploi-data.js) en rapprochant le code du module. Elles servent de
   comparaison : le calcul du taux d'absence n'est pas touché.

   Aucune requête réseau, aucune bibliothèque externe.
   =========================================================================== */
(function () {
  "use strict";

  var P = window.PROG_DATA || null;
  var EDT = window.EDT_DATA || { groupes: [], semaines: [] };
  var H = 2.5;                     /* une séance = 2,5 heures */

  /* Aucune filière ni liste de modules codée en dur : elles viennent des
     réglages de l'établissement, des fiches et des fichiers importés. */
  function ordre() {
    return window.ETAB ? ETAB.filieresEffectives().map(function (f) { return f.code; }) : [];
  }
  function nomFiliere(fil) {
    if (window.ETAB) return ETAB.libelleFiliere(fil);
    return fil === "AUTRE" ? "Filière non définie" : fil;
  }
  var ANNEES = { "": "Formation complète", "1": "1ère année", "2": "2ème année", "TC": "Tronc commun" };

  /* --------------------------------------------------------------- outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function heures(n) {
    if (n === null || n === undefined || n === "") return "—";
    return Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  }
  /* normalisation des codes module : SES.1 / SES-1 / SES 01 -> SES-01 */
  function canon(code) {
    var c = String(code == null ? "" : code).toUpperCase().trim();
    if (!c) return "";
    var plat = c.replace(/[^A-Z0-9]+/g, "");
    var m = plat.match(/^([A-Z]+)0*(\d+)$/);
    if (m) return m[1] + "-" + (m[2].length < 2 ? "0" + m[2] : m[2]);
    return c.replace(/[\s._]+/g, "-");
  }
  function filiereDe(code) {
    if (window.ETAB) return ETAB.codeFiliereGroupe(code) || "AUTRE";
    return "AUTRE";
  }

  /* ------------------------------------------------------------- données */
  function filiere(fil) { return P && P.filieres ? P.filieres[fil] : null; }
  function titreDe(fil) {
    var f = filiere(fil);
    return (f && f.titre) || nomFiliere(fil) || fil;
  }
  function annees(fil) {
    var f = filiere(fil);
    if (!f || !f.annees) return [];
    return Object.keys(f.annees).sort(function (a, b) {
      var va = a === "" ? -1 : (a === "TC" ? 9 : Number(a));
      var vb = b === "" ? -1 : (b === "TC" ? 9 : Number(b));
      return va - vb;
    });
  }
  function modules(fil, an) {
    var f = filiere(fil);
    if (!f || !f.annees || !f.annees[an]) return [];
    return f.annees[an].modules || [];
  }
  function tousLesModules() {
    var out = [];
    ordre().forEach(function (fil) {
      annees(fil).forEach(function (an) {
        modules(fil, an).forEach(function (m) { out.push({ fil: fil, annee: an, m: m }); });
      });
    });
    return out;
  }
  function totalHeures() {
    return tousLesModules().reduce(function (a, x) { return a + Number(x.m.total || 0); }, 0);
  }
  /* Sans programme importé, les modules se déduisent de l'emploi du temps
     importé : chaque code de module rencontré dans une séance, avec les heures
     réellement planifiées. Rien n'est inventé. */
  function programmeDepuisEdt() {
    /* un établissement réel n'a de modules que si son emploi du temps a été
       importé : celui de la démonstration ne compte pas pour lui */
    var demo = !window.ETAB || ETAB.profil().demo;
    if (!demo && !(EDT && EDT.importe)) return null;
    var seances = {};
    (EDT.semaines || []).forEach(function (s) {
      Object.keys(s.seances || {}).forEach(function (code) {
        (s.seances[code] || []).forEach(function (x) {
          var m = String(x[3] || "").trim();
          if (!m) return;
          var cle = filiereDe(code) + "|" + m;
          seances[cle] = (seances[cle] || 0) + 1;
        });
      });
    });
    var parFil = {};
    Object.keys(seances).forEach(function (k) {
      var parts = k.split("|"), f = parts[0], m = parts.slice(1).join("|");
      parFil[f] = parFil[f] || {};
      parFil[f][m] = (parFil[f][m] || 0) + seances[k];
    });
    var filieres = {}, nb = 0, total = 0;
    Object.keys(parFil).forEach(function (f) {
      var modules = Object.keys(parFil[f]).sort().map(function (m) {
        var h = Math.round(parFil[f][m] * H * 10) / 10;
        nb++; total += h;
        return { code: m, codeSource: m, intitule: m, cours: null, tp: null, evf: null,
          total: h, semestre: "", evaluation: "" };
      });
      filieres[f] = { code: f, nom: nomFiliere(f), titre: nomFiliere(f),
        source: "emploi du temps importé",
        annees: { "": { annee: "", modules: modules } } };
    });
    if (!nb) return null;
    return { genereLe: new Date().toISOString(), statut: "deduit",
      source: "emploi du temps importé",
      anneesScolaires: window.ETAB ? ETAB.annee() : "",
      filieres: filieres, groupes: {}, nbModules: nb, totalHeures: Math.round(total),
      note: "Modules et volumes déduits de l'emploi du temps importé.",
      alertes: [], deduit: true };
  }
  function donnees() {
    if (P && P.nbModules) return P;
    var d = programmeDepuisEdt();
    if (d) { P = d; return P; }
    return P;
  }
  function vide() { var d = donnees(); return !d || !d.nbModules; }
  function groupesDe(fil) {
    return (EDT.groupes || []).filter(function (g) { return !fil || filiereDe(g.code) === fil; });
  }
  function groupesCouverts() {
    var set = {};
    ordre().forEach(function (fil) {
      if (!annees(fil).length) return;
      groupesDe(fil).forEach(function (g) { set[g.code] = 1; });
    });
    return Object.keys(set).length;
  }
  function heuresGroupe(g, code) {
    var gd = P && P.groupes ? P.groupes[g] : null;
    if (gd && gd.modules) {
      for (var i = 0; i < gd.modules.length; i++) {
        if (canon(gd.modules[i].code) === canon(code)) return gd.modules[i].heures;
      }
    }
    return null;
  }

  /* séances du module déjà au planning, par groupe */
  var PLANIF = null;
  function planif() {
    if (PLANIF) return PLANIF;
    PLANIF = {};
    (EDT.semaines || []).forEach(function (s) {
      Object.keys(s.seances || {}).forEach(function (g) {
        (s.seances[g] || []).forEach(function (x) {
          if (window.VACANCES && window.VACANCES.contient &&
              window.VACANCES.contient(window.VACANCES.jourDe(s.date, x[0]))) return;
          var code = canon(x[3]);
          if (!code) return;
          if (!PLANIF[code]) PLANIF[code] = { seances: 0, groupes: {} };
          PLANIF[code].seances++;
          PLANIF[code].groupes[g] = (PLANIF[code].groupes[g] || 0) + 1;
        });
      });
    });
    return PLANIF;
  }
  function planifDe(code) { return planif()[canon(code)] || null; }

  /* --------------------------------------------------------------- état */
  var st = { fil: "", an: "" };

  function selection() {
    return tousLesModules().filter(function (x) {
      if (st.fil && x.fil !== st.fil) return false;
      if (st.an && x.annee !== st.an) return false;
      return true;
    });
  }
  function libelleVue() {
    if (!st.fil && !st.an) return "tout le programme";
    var t = st.fil ? titreDe(st.fil) : "toutes les filières";
    if (st.an) t += " — " + (ANNEES[st.an] || st.an + " année");
    return t;
  }

  /* -------------------------------------------------------------- rendu */
  function carteEtat() {
    var ok = !vide();
    var maj = P && P.genereLe ? esc(String(P.genereLe).replace("T", " ").slice(0, 16)) : "—";
    var srcs = (P && P.source) || "aucun fichier";
    var fichiers = (P && P.fichiers) || [];
    var srcCourt = fichiers.length
      ? fichiers.length + " fichier" + (fichiers.length > 1 ? "s" : "") + " de programme (" +
        ordre().filter(function (f) { return annees(f).length; }).join(", ") + ")"
      : "aucun fichier";
    return '<div class="card prog-head">' +
      '<div class="prog-head-l">' +
      "<h3>Programme de formation " + esc((P && P.anneesScolaires) || "2026/2027") + "</h3>" +
      '<p class="dim">Modules, durées et horaires par filière et par année, croisés avec les groupes de l\'emploi du temps.</p>' +
      '<div class="prog-etats">' +
      (ok ? (P && P.deduit
          ? '<span class="prog-etat ok">Modules déduits de l\'emploi du temps</span>'
          : '<span class="prog-etat ok">Programme chargé</span>')
          : '<span class="prog-etat attente">En attente du programme</span>') +
      '<span class="prog-src" title="' + esc(srcs) + '">Source : <b>' +
      esc(P && P.deduit ? "emploi du temps importé (codes de module des séances)" : srcCourt) +
      "</b> · mise à jour : " + maj + "</span>" +
      "</div></div>" +
      '<div class="prog-actions">' +
      '<button class="btn primary" data-prog="docx"' + (ok ? "" : ' disabled title="Disponible dès que le programme est chargé"') + ">" +
      "Télécharger en Word (.docx)</button>" +
      '<button class="btn" data-prog="pdf"' + (ok ? "" : ' disabled title="Disponible dès que le programme est chargé"') + ">" +
      "Télécharger en PDF</button>" +
      '<span class="prog-hint">' + (ok
        ? "Export de la vue affichée : <b>" + esc(libelleVue()) + "</b>."
        : "Les deux exports s'activent dès que le programme est chargé.") + "</span>" +
      "</div></div>";
  }

  function carteAlertes() {
    var al = (P && P.alertes) || [];
    al = al.filter(function (a) { return !st.fil || a.fil === st.fil; });
    if (!al.length) return "";
    return '<div class="card prog-alertes">' +
      '<div class="prog-alertes-head">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.5"/></svg>' +
      "À vérifier dans le fichier source</div><ul>" +
      al.map(function (a) { return "<li><b>" + esc(a.fil) + "</b> — " + esc(a.texte) + "</li>"; }).join("") +
      "</ul></div>";
  }

  function carteAttente() {
    return '<div class="card prog-vide">' +
      '<div class="prog-vide-ico">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 5.5A1.5 1.5 0 015.5 4H9l2 2.5h7.5A1.5 1.5 0 0120 8v10a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 18z"/><path d="M9 13h6M9 16.5h4"/></svg></div>' +
      "<h3>En attente du programme de formation</h3>" +
      '<p class="dim">Aucun module n\'est encore chargé. Rien n\'est inventé : ni module, ni heure, ni semestre.</p>' +
      '<div class="prog-vide-etapes"><ol>' +
      "<li>Déposer le fichier du programme (CSV, JSON ou Excel) dans le dossier <code>assets/js/</code>.</li>" +
      "<li>Régénérer <code>assets/js/programme-data.js</code>.</li>" +
      "<li>Recharger cette page : les modules, les heures et les exports apparaissent.</li>" +
      "</ol></div></div>";
  }

  function kpis() {
    var fils = ordre().filter(function (f) { return annees(f).length; });
    return '<div class="grid kpis abs-kpis prog-kpis">' +
      '<div class="card kpi"><div class="label">Filières</div><div class="value">' + fmt(fils.length) + "</div>" +
      '<div class="sub">' + (fils.length ? fils.join(" · ") : "aucune") + "</div></div>" +
      '<div class="card kpi"><div class="label">Modules</div><div class="value">' + fmt(P.nbModules) + "</div>" +
      '<div class="sub">toutes filières confondues</div></div>' +
      '<div class="card kpi"><div class="label">Heures programmées</div><div class="value">' + heures(totalHeures()) + "</div>" +
      '<div class="sub">durées reprises du fichier, telles quelles</div></div>' +
      '<div class="card kpi"><div class="label">Groupes concernés</div><div class="value">' + fmt(groupesCouverts()) + "</div>" +
      '<div class="sub">groupes de l\'établissement dans ces filières</div></div>' +
      "</div>";
  }

  function onglets() {
    var fils = ordre().filter(function (f) { return annees(f).length; });
    var h = '<div class="prog-tabs">' +
      '<button class="prog-tab' + (!st.fil ? " on" : "") + '" data-prog="fil" data-f="">Toutes les filières' +
      ' <span class="p">' + P.nbModules + "</span></button>" +
      fils.map(function (f) {
        var n = annees(f).reduce(function (a, an) { return a + modules(f, an).length; }, 0);
        return '<button class="prog-tab' + (st.fil === f ? " on" : "") + '" data-prog="fil" data-f="' + f + '">' +
          esc(titreDe(f)) + ' <span class="p">' + f + " · " + n + "</span></button>";
      }).join("") + "</div>";
    var ans = [];
    fils.forEach(function (f) {
      if (st.fil && f !== st.fil) return;
      annees(f).forEach(function (a) { if (ans.indexOf(a) < 0) ans.push(a); });
    });
    ans.sort(function (a, b) {
      var va = a === "" ? -1 : (a === "TC" ? 9 : Number(a));
      var vb = b === "" ? -1 : (b === "TC" ? 9 : Number(b));
      return va - vb;
    });
    if (ans.length > 1) {
      h += '<div class="prog-tabs prog-tabs-an">' +
        '<button class="prog-tab' + (!st.an ? " on" : "") + '" data-prog="an" data-a="">Toutes les années</button>' +
        ans.map(function (a) {
          return '<button class="prog-tab' + (st.an === a ? " on" : "") + '" data-prog="an" data-a="' + esc(a) + '">' +
            esc(ANNEES[a] || a + " année") + "</button>";
        }).join("") + "</div>";
    }
    return h;
  }

  function tableauModules() {
    var rows = selection();
    if (!rows.length) {
      return '<div class="card"><div class="empty"><b>Aucun module pour cette sélection</b>' +
        "Le fichier du programme ne contient rien pour cette filière ou cette année.</div></div>";
    }
    var t = { cours: 0, tp: 0, evf: 0, total: 0 }, partage = false;
    var body = rows.map(function (x) {
      var m = x.m, pl = planifDe(m.code);
      if (m.cours !== null || m.tp !== null || m.evf !== null) partage = true;
      t.cours += Number(m.cours || 0); t.tp += Number(m.tp || 0); t.evf += Number(m.evf || 0);
      t.total += Number(m.total || 0);
      return '<tr data-mod="' + esc(x.fil + "|" + x.annee + "|" + m.code) + '">' +
        '<td class="mono">' + esc(m.code || "—") +
        (m.codeSource && m.codeSource !== m.code ? ' <span class="dim prog-src-code">(' + esc(m.codeSource) + ")</span>" : "") + "</td>" +
        "<td>" + esc(m.intitule || "—") + "</td>" +
        '<td class="dim prog-fil">' + esc(st.fil ? (ANNEES[x.annee] || x.annee) : (x.fil + " · " + (ANNEES[x.annee] || x.annee))) + "</td>" +
        '<td class="num">' + heures(m.cours) + "</td>" +
        '<td class="num">' + heures(m.tp) + "</td>" +
        '<td class="num">' + heures(m.evf) + "</td>" +
        '<td class="num"><b>' + heures(m.total) + "</b></td>" +
        '<td class="dim">' + esc(m.semestre || "—") + "</td>" +
        '<td class="num">' + (pl ? pl.seances + ' <span class="dim">(' + heures(pl.seances * H) + " h)</span>"
                                  : '<span class="dim">—</span>') + "</td></tr>";
    }).join("");
    return '<div class="card">' +
      '<div class="prog-sec-head"><h4>Modules et durées</h4>' +
      '<span class="dim">' + rows.length + " module" + (rows.length > 1 ? "s" : "") + " · " + heures(t.total) + " h" +
      (st.fil && filiere(st.fil) && filiere(st.fil).unites ? " · " + fmt(filiere(st.fil).unites) + " unités" : "") +
      "</span></div>" +
      '<div class="table-wrap"><div class="table-scroll"><table class="prog-table">' +
      "<thead><tr><th>Code</th><th>Module</th><th>" + (st.fil ? "Année" : "Filière · année") + "</th>" +
      '<th class="num">Cours</th><th class="num">TP</th><th class="num">EVF</th><th class="num">Total</th>' +
      '<th>Semestre</th><th class="num">Au planning <small>séances · tous groupes</small></th></tr></thead>' +
      "<tbody>" + body + "</tbody>" +
      '<tfoot><tr><td colspan="3">Total</td>' +
      '<td class="num">' + (partage ? heures(t.cours) : "—") + "</td>" +
      '<td class="num">' + (partage ? heures(t.tp) : "—") + "</td>" +
      '<td class="num">' + (partage ? heures(t.evf) : "—") + "</td>" +
      '<td class="num"><b>' + heures(t.total) + "</b></td><td></td><td></td></tr></tfoot>" +
      "</table></div></div>" +
      '<p class="prog-note">Les durées sont celles du fichier, telles quelles' +
      (partage ? "" : " ; il ne sépare pas cours, TP et EVF, donc ces colonnes restent vides") +
      '. La colonne « Au planning » compte les séances du module déjà présentes dans l\'emploi du temps importé ' +
      "(une séance = 2,5 h) : c'est une comparaison, pas un calcul d'absence.</p></div>";
  }

  function matrice() {
    var rows = selection();
    var grp = {};
    rows.forEach(function (x) {
      groupesDe(st.fil && !st.an ? x.fil : x.fil).forEach(function (g) { grp[g.code] = g; });
    });
    var codes = Object.keys(grp).sort();
    if (!rows.length || !codes.length) {
      return '<div class="card"><div class="empty"><b>Pas de groupes à croiser</b>' +
        "Aucun groupe de l'emploi du temps ne correspond à cette sélection.</div></div>";
    }
    var tot = {};
    codes.forEach(function (c) { tot[c] = 0; });
    var body = rows.map(function (x) {
      var pl = planifDe(x.m.code) || { groupes: {} };
      var cells = codes.map(function (c) {
        var h = pl.groupes[c] ? pl.groupes[c] * H : 0;
        var prop = heuresGroupe(c, x.m.code);
        tot[c] += h;
        if (!h && prop === null) return '<td class="num"><span class="dim">—</span></td>';
        return '<td class="num">' + (h ? heures(h) : '<span class="dim">0</span>') +
          (prop !== null ? ' <span class="dim prog-prop">(' + heures(prop) + ")</span>" : "") + "</td>";
      }).join("");
      return '<tr><td class="mono">' + esc(x.m.code || "—") + '</td><td class="prog-mat-nom">' +
        esc(x.m.intitule || "—") + '</td><td class="num prog-prog">' + heures(x.m.total) + "</td>" + cells + "</tr>";
    }).join("");
    return '<div class="card">' +
      '<div class="prog-sec-head"><h4>Heures par module et par groupe</h4>' +
      '<span class="dim">' + rows.length + " module" + (rows.length > 1 ? "s" : "") + " × " + codes.length +
      " groupe" + (codes.length > 1 ? "s" : "") + "</span></div>" +
      '<div class="table-wrap prog-matrix-wrap"><div class="table-scroll"><table class="prog-table prog-matrix">' +
      '<thead><tr><th class="sticky">Code</th><th class="sticky prog-mat-nom">Module</th><th class="num">Programme</th>' +
      codes.map(function (c) {
        return '<th class="num">' + esc(c) + "<small>" + esc(grp[c].responsable || "") + "</small></th>";
      }).join("") + "</tr></thead><tbody>" + body + "</tbody>" +
      '<tfoot><tr><td colspan="3">Heures au planning</td>' + codes.map(function (c) {
        return '<td class="num"><b>' + (tot[c] ? heures(tot[c]) : "—") + "</b></td>";
      }).join("") + "</tr></tfoot></table></div></div>" +
      '<p class="prog-note">Chaque case compte les séances du module pour ce groupe dans l\'emploi du temps importé ' +
      "(× 2,5 h). La colonne « Programme » rappelle la durée officielle du module. " +
      "Un tiret signifie que le module n'est pas au planning de ce groupe dans les semaines reçues — ce n'est pas une absence.</p></div>";
  }

  function view() {
    var h = carteEtat() + carteAlertes();
    if (vide()) return h + carteAttente();
    return h + kpis() + onglets() + tableauModules() + matrice();
  }

  /* ------------------------------------------------------------- export */
  /* le logo est embarqué : ExportDoc.docx attend ses octets, ExportDoc.pdf son data-URL */
  function logoBytes() {
    var b64 = String(window.LOGO_DATA || "").split(",")[1] || "";
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function logoSize(bytes) {
    if (!bytes || bytes.length < 24) return null;
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4E || bytes[3] !== 0x47) return null;
    var w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    var h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    return (w > 0 && h > 0) ? { w: w, h: h } : null;
  }

  function docDe() {
    var rows = selection();
    var fils = [];
    rows.forEach(function (x) { if (fils.indexOf(x.fil) < 0) fils.push(x.fil); });
    var srcs = fils.map(function (f) { return (filiere(f) || {}).source; }).filter(Boolean);
    var total = rows.reduce(function (a, x) { return a + Number(x.m.total || 0); }, 0);
    var une = fils.length === 1;

    /* colonnes : la filière n'apparaît que si l'export couvre plusieurs filières,
       sinon elle est déjà dans le sous-titre (et la colonne serait trop étroite). */
    var cols = [
      { label: "Code", w: une ? 0.10 : 0.09, get: function (x) { return x.m.code || ""; } },
      { label: "Module", w: une ? 0.40 : 0.36, get: function (x) { return x.m.intitule || ""; } }
    ];
    if (!une) {
      cols.push({ label: "Filière", w: 0.10, get: function (x) { return x.fil; } });
    }
    var anLong = rows.some(function (x) { return x.annee === ""; });
    cols.push({ label: "Année", w: anLong ? 0.15 : 0.12, get: function (x) { return ANNEES[x.annee] || x.annee; } });
    /* une colonne n'est exportée que si le fichier donne la donnée : pas de colonne
       de tirets dans le document. */
    var aCours = rows.some(function (x) { return x.m.cours !== null && x.m.cours !== undefined; });
    var aTP = rows.some(function (x) { return x.m.tp !== null && x.m.tp !== undefined; });
    var aEVF = rows.some(function (x) { return x.m.evf !== null && x.m.evf !== undefined; });
    var aSem = rows.some(function (x) { return !!x.m.semestre; });
    if (aCours) cols.push({ label: "Cours", w: 0.07, num: true, get: function (x) { return heures(x.m.cours); } });
    if (aTP) cols.push({ label: "TP", w: 0.06, num: true, get: function (x) { return heures(x.m.tp); } });
    if (aEVF) cols.push({ label: "EVF", w: 0.06, num: true, get: function (x) { return heures(x.m.evf); } });
    cols.push({ label: "Total", w: 0.07, num: true, get: function (x) { return heures(x.m.total); } });
    if (aSem) cols.push({ label: "Semestre", w: 0.08, get: function (x) { return x.m.semestre || ""; } });

    /* les largeurs sont ramenées à 1 : le module prend la place laissée libre */
    var somme = cols.reduce(function (a, c) { return a + c.w; }, 0);
    var iMod = cols.findIndex(function (c) { return c.label === "Module"; });
    cols[iMod].w = Math.round((cols[iMod].w + (1 - somme)) * 1000) / 1000;

    return {
      title: "Programme de formation " + ((P && P.anneesScolaires) || "2026/2027"),
      subtitle: "Établissement de formation professionnelle — " + libelleVue(),
      meta: "Source : fichier du programme de formation" + (srcs.length ? " (" + fils.join(", ") + ")" : "") +
        " · " + rows.length + " module" + (rows.length > 1 ? "s" : "") + " · " + heures(total) + " heures",
      columns: cols,
      rows: rows,
      footer: etabNom() + " · Programme de formation · Année scolaire " + anScol(),
      note: "Durées reprises telles quelles du programme de formation. Une séance de l'emploi du temps vaut 2,5 h ; " +
        "ce document ne calcule aucun taux d'absence.",
      logoData: window.LOGO_DATA
    };
  }

  function exporter(kind) {
    if (vide()) return;
    if (!window.ExportDoc || !window.ExportDoc.docx) { alert("L'export n'est pas disponible sur cette page."); return; }
    var doc = docDe();
    doc.logoBytes = logoBytes();
    doc.logoSize = logoSize(doc.logoBytes);
    var base = "Programme_de_formation_" + (st.fil || "toutes") + (st.an ? "_" + (st.an || "C") + "A" : "") + "_2026-2027";
    try {
      if (kind === "docx") {
        ExportDoc.download(ExportDoc.docx(doc), base + ".docx");
      } else {
        ExportDoc.pdf(doc).then(function (blob) {
          ExportDoc.download(blob, base + ".pdf");
        }).catch(function (e) {
          alert("Le PDF n'a pas pu être généré : " + e.message);
        });
      }
    } catch (e) {
      alert("L'export a échoué : " + e.message);
    }
  }

  /* ------------------------------------------------------------ écouteurs */
  function rafraichir() {
    var v = document.getElementById("view");
    if (v) v.innerHTML = view();
  }
  function surClic(e) {
    var b = e.target.closest("[data-prog]");
    if (!b || b.disabled) return;
    var a = b.getAttribute("data-prog");
    if (a === "fil") { st.fil = b.getAttribute("data-f") || ""; st.an = ""; rafraichir(); return; }
    if (a === "an") { st.an = b.getAttribute("data-a") || ""; rafraichir(); return; }
    if (a === "docx" || a === "pdf") { exporter(a); return; }
  }
  function brancher() {
    var v = document.getElementById("view");
    if (!v || v.getAttribute("data-prog-branche")) return;
    v.setAttribute("data-prog-branche", "1");
    v.addEventListener("click", surClic);
  }

  window.PROGRAMME = {
    view: view,
    brancher: brancher,
    enAttente: function () { return vide(); },
    totalHeures: totalHeures,
    module: function (code) {
      var c = canon(code), out = null;
      tousLesModules().forEach(function (x) { if (!out && canon(x.m.code) === c) out = x.m; });
      return out;
    }
  };

  if (document.readyState !== "loading") brancher();
  else document.addEventListener("DOMContentLoaded", brancher);
})();
