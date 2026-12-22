/* ===========================================================================
   Absences — taux par groupe, par filière et par année
   Établissement de formation professionnelle 2026/2027

   Les chiffres viennent de assets/js/absences-data.js (relevé de démonstration).
   Les séances prévues viennent de l'emploi du temps
   (assets/js/emploi-data.js). Le calcul est fait ici, à un seul endroit.

   Aucune requête réseau, aucune bibliothèque externe.
   =========================================================================== */
(function () {
  "use strict";

  var ABS = window.ABSENCES_DATA;
  var EDT = window.EDT_DATA;
  if (!ABS || !EDT) {
    window.ABSENCES = {
      view: function () {
        return '<div class="card"><div class="empty"><b>Absences indisponibles</b>' +
          "Vérifiez que les fichiers de données sont présents, puis rechargez la page.</div></div>";
      }
    };
    return;
  }

  var H = 2.5;                       // une séance = 2,5 heures
  var GROUPES = EDT.groupes;         // ordre officiel des groupes
  var SEM = EDT.semaines;

  /* ------------------------------------------------------------- outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function nombre(v, dec) { return Number(v).toFixed(dec).replace(".", ","); }
  function dateFr(iso) {
    if (!iso) return "";
    var p = String(iso).split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function filiere(code) {
    if (/^SES/i.test(code)) return "SES";
    if (/^EE/i.test(code)) return "EE";
    if (/^SEO/i.test(code)) return "SEO";
    if (/^TSPV/i.test(code)) return "TSPV";
    return "BAC";
  }
  var FILIERES = {
    SES: "Systèmes Energie Solaire",
    EE: "Efficacité Energétique",
    SEO: "Systèmes Eoliens",
    TSPV: "Technicien des systèmes photovoltaïques",
    BAC: "Bac Pro"
  };
  var ORDRE_FIL = ["SES", "EE", "SEO", "TSPV", "BAC"];

  function annee(g) {
    if (/tronc/i.test(g.annee)) return "Tronc commun";
    if (/^1/i.test(g.annee)) return "1ère année";
    return "2ème année";
  }

  /* --------------------------------------------- calcul (un seul endroit) */
  function enVacances(dateIso) {
    return !!(window.VACANCES && window.VACANCES.semaine && window.VACANCES.semaine(dateIso));
  }
  function seancesPrevues(code) {
    var n = 0;
    SEM.forEach(function (s) {
      (s.seances[code] || []).forEach(function (x) {
        /* une séance qui tombe un jour de vacances ou férié ne compte pas */
        if (window.VACANCES && window.VACANCES.contient(window.VACANCES.jourDe(s.date, x[0]))) return;
        n++;
      });
    });
    return n;
  }

  function bilan(code) {
    var a = (ABS.groupes || {})[code];
    var g = null;
    for (var i = 0; i < GROUPES.length; i++) if (GROUPES[i].code === code) g = GROUPES[i];
    var seances = seancesPrevues(code);
    var r = {
      code: code,
      responsable: (g && g.responsable) || "",
      annee: g ? annee(g) : "",
      filiere: filiere(code),
      eleves: a ? a.eleves : 0,
      heures: a ? a.heures : 0,
      seances: seances,
      heures_justifiees: a ? a.heures_justifiees : 0,
      periode: a && a.semaines ? a.semaines : null,
      taux: null
    };
    /* taux = heures non justifiées / (effectif × séances prévues × 2,5 h) */
    var denom = r.eleves * seances * H;
    if (a && denom > 0) r.taux = Math.min(100, r.heures / denom * 100);
    return r;
  }

  /* fenêtre couverte par le taux : les semaines d'emploi du temps importées.
     Le numérateur (absences) est relevé sur les mêmes semaines que le relevé :
     toutes les cases du relevé tombent entre S1 et S12, soit 14/09 → 21/12/2026. */
  var FENETRE = (function () {
    var dates = SEM.map(function (s) { return s.date; }).filter(Boolean).sort();
    return { de: dates[0] || "", a: dates[dates.length - 1] || "", semaines: SEM.length };
  })();

  /* périmètre des effectifs : classeur des absences vs base 2026/2027 */
  var PERIMETRE = (function () {
    var P = (window.DB && window.DB.personnes) || [];
    function norm(x) { return String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
    var parBase = {};
    P.forEach(function (p) { if (p.groupe) parBase[norm(p.groupe)] = (parBase[norm(p.groupe)] || 0) + 1; });
    var communs = 0, ecarts = [];
    GROUPES.forEach(function (g) {
      var a = (ABS.groupes || {})[g.code];
      if (!a) return;
      var b = parBase[norm(g.code)];
      if (b === undefined) return;
      communs += b;
      if (a.eleves !== b) ecarts.push({ code: g.code, classeur: a.eleves, base: b });
    });
    var bacClasseur = 0, bacGroupes = 0;
    GROUPES.forEach(function (g) {
      if (filiere(g.code) !== "BAC") return;
      var a = (ABS.groupes || {})[g.code];
      if (a) { bacClasseur += a.eleves; bacGroupes++; }
    });
    return {
      base: P.length,
      communs: communs,
      ecarts: ecarts,
      bacClasseur: bacClasseur,
      bacGroupes: bacGroupes
    };
  })();

  var BILANS = GROUPES.map(function (g) { return bilan(g.code); });
  var MAX = Math.max.apply(null, BILANS.map(function (b) { return b.taux || 0; }).concat([0.0001]));

  function tauxTexte(t) { return t == null ? "—" : nombre(t, t < 1 ? 2 : 1) + " %"; }

  function barre(t) {
    var w = t == null ? 0 : Math.max(2, Math.min(100, t / MAX * 100));
    return '<span class="abs-bar"><i style="width:' + w.toFixed(1) + '%"></i></span>';
  }

  var METHODE = "Taux = heures d'absence non justifiée ÷ (effectif × séances prévues × 2,5 h)";

  function periodeTexte() {
    return FENETRE.semaines + " semaines importées (" + dateFr(FENETRE.de) + " → " + dateFr(FENETRE.a) + ")";
  }

  /* ---------------------------------------------------------------- état */
  var st = { g: "" };
  (function () {
    var best = BILANS.slice().sort(function (a, b) { return (b.taux || 0) - (a.taux || 0); })[0];
    st.g = best ? best.code : (GROUPES[0] ? GROUPES[0].code : "");
  })();

  /* --------------------------------------------------------------- vues */
  function kpis() {
    var eleves = 0, heures = 0, just = 0, denom = 0;
    BILANS.forEach(function (b) {
      eleves += b.eleves;
      heures += b.heures;
      just += b.heures_justifiees;
      denom += b.eleves * b.seances * H;
    });
    var taux = denom ? heures / denom * 100 : null;
    return '<div class="grid kpis abs-kpis">' +
      '<div class="card kpi green"><div class="label">Groupes suivis</div><div class="value">' + BILANS.length + "</div>" +
      '<div class="sub">sur ' + GROUPES.length + " groupes de l'institut</div></div>" +
      '<div class="card kpi"><div class="label">Stagiaires</div><div class="value">' + fmt(eleves) + "</div>" +
      '<div class="sub">relevé des absences · base 2026/2027 : ' + fmt(PERIMETRE.base) + " (voir le périmètre)</div></div>" +
      '<div class="card kpi warn"><div class="label">Heures non justifiées</div><div class="value">' + nombre(heures, 1) + "</div>" +
      '<div class="sub">' + fmt(nombre(heures / H, 0)) + " séances · " + nombre(just, 1) + " h justifiées non comptées</div></div>" +
      '<div class="card kpi violet"><div class="label">Taux global</div><div class="value">' + tauxTexte(taux) + "</div>" +
      '<div class="sub">' + esc(periodeTexte()) + "</div></div>" +
      "</div>";
  }

  function cartePerimetre() {
    var ec = PERIMETRE.ecarts.map(function (e) {
      return e.code + " " + (e.classeur > e.base ? "+" : "") + (e.classeur - e.base);
    }).join(", ");
    return '<div class="card abs-perim">' +
      '<div class="card-head"><h3>Périmètre des chiffres</h3>' +
      '<span class="hint">à lire avant de comparer deux chiffres</span></div>' +
      '<ul class="abs-perim-l">' +
      "<li><b>Dates couvertes.</b> Le numérateur (absences) et le dénominateur (séances prévues) portent sur " +
      "les mêmes semaines : " + esc(periodeTexte()) + ". Toutes les cases du relevé tombent entre S1 et S12, " +
      "donc dans cette fenêtre. La colonne « Absences relevées » indique seulement la première et la dernière " +
      "semaine où une absence a été notée pour le groupe — ce n'est pas la période du taux.</li>" +
      "<li><b>Effectifs.</b> Le relevé des absences compte <b>" + fmt(BILANS.reduce(function (a, b) { return a + b.eleves; }, 0)) +
      "</b> inscrits ; la base 2026/2027 en compte <b>" + fmt(PERIMETRE.base) + "</b>. Sur les groupes communs, " +
      "l'écart est de " + (PERIMETRE.ecarts.reduce(function (a, e) { return a + (e.classeur - e.base); }, 0) > 0 ? "+" : "") +
      PERIMETRE.ecarts.reduce(function (a, e) { return a + (e.classeur - e.base); }, 0) + " élève(s)" +
      (ec ? " (" + esc(ec) + ")" : "") + ". Les " + PERIMETRE.bacGroupes + " groupes de Bac Pro du relevé (" +
      PERIMETRE.bacClasseur + " élèves) portent d'autres codes dans la base (BPR1, BPR2) : " +
      "les deux périmètres ne se recouvrent pas exactement.</li>" +
      "<li><b>Chiffres provisoires.</b> " + FENETRE.semaines + " semaines sont importées ; l'année n'est pas terminée. " +
      "Le taux évoluera avec les semaines suivantes (et les fichiers d'emploi du temps manquants).</li>" +
      "</ul></div>";
  }

  function tableauGroupe(liste) {
    return '<div class="table-wrap"><table class="abs-table"><thead><tr>' +
      "<th>Groupe</th><th>Responsable</th><th class=\"num\">Effectif</th>" +
      "<th class=\"num\">Heures non just.</th><th class=\"num\">Séances</th>" +
      '<th class="taux">Taux<small>' + esc(METHODE) + " · " + esc(periodeTexte()) + "</small></th>" +
      '<th>Absences relevées<br><small>du → au</small></th>' +
      "</tr></thead><tbody>" +
      liste.map(function (b) {
        return '<tr data-abs="' + esc(b.code) + '"' + (b.code === st.g ? ' class="on"' : "") + ">" +
          "<td><b>" + esc(b.code) + "</b></td>" +
          '<td class="dim">' + esc(b.responsable || "—") + "</td>" +
          '<td class="num">' + b.eleves + "</td>" +
          '<td class="num">' + nombre(b.heures, 1) + "</td>" +
          '<td class="num">' + b.seances + "</td>" +
          '<td class="taux"><b>' + tauxTexte(b.taux) + "</b>" + barre(b.taux) + "</td>" +
          '<td class="dim">' + (b.periode && b.periode.de
            ? dateFr(b.periode.de) + " → " + dateFr(b.periode.a)
            : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function parFiliere() {
    var h = '<div class="card"><div class="card-head"><h3>Par filière et par année</h3>' +
      '<span class="hint">' + BILANS.length + " groupes · " + METHODE + "</span></div>";

    ORDRE_FIL.forEach(function (f) {
      var groupes = BILANS.filter(function (b) { return b.filiere === f; });
      if (!groupes.length) return;
      var heures = 0, eleves = 0, denom = 0;
      groupes.forEach(function (b) { heures += b.heures; eleves += b.eleves; denom += b.eleves * b.seances * H; });
      var taux = denom ? heures / denom * 100 : null;

      h += '<section class="abs-fil">' +
        '<div class="abs-fil-head"><h4>' + esc(FILIERES[f]) + " <span>" + f + "</span></h4>" +
        '<div class="abs-fil-kpi"><span>' + groupes.length + " groupes</span><span>" + fmt(eleves) + " stagiaires</span>" +
        "<span>" + nombre(heures, 1) + " h non just.</span><b>" + tauxTexte(taux) + "</b></div></div>";

      var annees = ["1ère année", "2ème année", "Tronc commun"];
      annees.forEach(function (a) {
        var sous = groupes.filter(function (b) { return b.annee === a; });
        if (!sous.length) return;
        h += '<p class="abs-annee">' + esc(a) + "</p>" + tableauGroupe(sous);
      });
      h += "</section>";
    });
    return h + "</div>";
  }

  function detail() {
    var b = bilan(st.g);
    var a = (ABS.groupes || {})[st.g];
    var stagiaires = (a && a.stagiaires) || [];
    var avec = stagiaires.filter(function (s) { return s.heures > 0; });
    /* les stagiaires avec le plus d'heures d'abord, puis par nom */
    stagiaires = stagiaires.slice().sort(function (a, b) {
      if (b.heures !== a.heures) return b.heures - a.heures;
      return (a.nom + " " + a.prenom).localeCompare(b.nom + " " + b.prenom);
    });

    var h = '<div class="card" id="abs-detail"><div class="card-head"><h3>Groupe ' + esc(b.code) + "</h3>" +
      '<span class="hint">' + esc(b.responsable || "responsable non renseigné") + " · " + esc(b.annee) + "</span></div>" +
      '<div class="abs-resume">' +
      '<div><span class="k">Effectif</span><b>' + b.eleves + "</b></div>" +
      '<div><span class="k">Heures non justifiées</span><b>' + nombre(b.heures, 1) + " h</b></div>" +
      '<div><span class="k">Séances</span><b>' + b.seances + "</b></div>" +
      '<div><span class="k">Taux</span><b class="t">' + tauxTexte(b.taux) + "</b><small>" + esc(METHODE) + "</small></div>" +
      '<div><span class="k">Période du taux</span><b>' + esc(dateFr(FENETRE.de) + " → " + dateFr(FENETRE.a)) +
      "</b><small>" + FENETRE.semaines + " semaines importées</small></div>" +
      '<div><span class="k">Absences relevées</span><b>' + (b.periode && b.periode.de
        ? dateFr(b.periode.de) + " → " + dateFr(b.periode.a) : "—") + "</b><small>première et dernière semaine avec absence</small></div>" +
      "</div>";

    if (!stagiaires.length) {
      return h + '<div class="empty"><b>Aucune feuille d\'absences pour ce groupe</b>' +
        "Aucun relevé n'est relié à " + esc(b.code) + ".</div></div>";
    }

    h += '<p class="count-line"><b>' + fmt(avec.length) + "</b> stagiaire" + (avec.length > 1 ? "s" : "") +
      " avec absence sur <b>" + fmt(stagiaires.length) + "</b> · total " + nombre(b.heures, 1) + " h · " +
      (b.heures_justifiees ? nombre(b.heures_justifiees, 1) + " h justifiées non comptées" : "aucune absence justifiée") +
      "</p>";

    h += '<div class="table-wrap"><div class="table-scroll" style="max-height:560px"><table class="abs-eleves">' +
      "<thead><tr><th>Nom et prénom</th><th>CIN</th><th>Code Massar</th>" +
      '<th class="num">Heures</th><th class="num">Séances</th><th>Semaines</th></tr></thead><tbody>' +
      stagiaires.map(function (s) {
        var sem = (s.sem || []).map(function (x) {
          return '<span class="abs-sem">' + esc(x[0]) + " · " + nombre(x[1], 1) + " h</span>";
        }).join(" ");
        return "<tr" + (s.heures ? "" : ' class="zero"') + ">" +
          "<td><b>" + esc(s.nom) + "</b> " + esc(s.prenom) + "</td>" +
          '<td class="mono">' + esc(s.cin || "—") + "</td>" +
          '<td class="mono">' + esc(s.massar || "—") + "</td>" +
          '<td class="num">' + (s.heures ? nombre(s.heures, 1) : "—") + "</td>" +
          '<td class="num">' + (s.heures ? nombre(s.heures / H, 0) : "—") + "</td>" +
          '<td class="sem">' + (sem || '<span class="dim">—</span>') + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<div class="pager"><span>Les heures sont celles des cases du relevé (une séance = 2,5 h). ' +
      "Les cases commentées (absences justifiées) ne sont pas comptées.</span></div></div></div>";
    return h;
  }

  function view() {
    return '<div class="grid">' + kpis() + cartePerimetre() + parFiliere() + detail() + "</div>";
  }

  /* ---------------------------------------------------- interactions */
  function peindre() {
    var v = document.getElementById("view");
    if (v) v.innerHTML = view();
  }

  function surClic(e) {
    var tr = e.target.closest("[data-abs]");
    if (!tr) return;
    st.g = tr.getAttribute("data-abs");
    peindre();
    var d = document.getElementById("abs-detail");
    if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function brancher() {
    var v = document.getElementById("view");
    if (!v || v.getAttribute("data-abs-branche")) return;
    v.setAttribute("data-abs-branche", "1");
    v.addEventListener("click", surClic);
  }

  window.ABSENCES = {
    view: view,
    brancher: brancher,
    bilan: function (code) { return bilan(code); },
    total: BILANS.reduce(function (a, b) { return a + b.heures; }, 0)
  };

  if (document.readyState !== "loading") brancher();
  else document.addEventListener("DOMContentLoaded", brancher);
})();
