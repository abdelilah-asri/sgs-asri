/* ===========================================================================
   Absences — taux par groupe, par filière et par année
   Établissement scolaire

   Deux sources possibles, une seule méthode de calcul :

   - l'établissement a importé des absences (Import Excel) : les heures
     viennent de ces lignes, les effectifs des personnes présentes dans
     l'application, et les séances prévues de l'emploi du temps importé ;
   - aucune absence importée : le profil de démonstration affiche le relevé
     fourni avec l'application, et le dit.

   Taux = heures d'absence non justifiée ÷ (effectif × séances prévues × 2,5 h)

   Aucune requête réseau, aucune bibliothèque externe.
   =========================================================================== */
(function () {
  "use strict";

  var H = 2.5;                       // une séance = 2,5 heures
  var METHODE = "Taux = heures d'absence non justifiée ÷ (effectif × séances prévues × 2,5 h)";
  /* Aucune filière n'est codée ici : elles viennent des réglages de
     l'établissement et des fiches (voir etab.js). */

  /* ------------------------------------------------------------- outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function nombre(v, dec) { return Number(v || 0).toFixed(dec).replace(".", ","); }
  function dateFr(iso) {
    if (!iso) return "";
    var p = String(iso).split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function norm(x) { return String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function nombreDe(v) {
    var n = parseFloat(String(v == null ? "" : v).replace(",", ".").replace(/[^\d.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function filiere(code) {
    if (window.ETAB) return ETAB.codeFiliereGroupe(code) || "AUTRE";
    return "AUTRE";
  }
  function libelleFiliere(code) {
    if (window.ETAB) return ETAB.libelleFiliere(code);
    return code === "AUTRE" ? "Filière non définie" : code;
  }
  /* ordre d'affichage : réglages, puis les filières rencontrées dans les données */
  function ordreFilieres() {
    var out = [];
    if (window.ETAB) {
      ETAB.filieresEffectives().forEach(function (f) { if (out.indexOf(f.code) < 0) out.push(f.code); });
    }
    BILANS.forEach(function (b) { if (b.filiere && out.indexOf(b.filiere) < 0) out.push(b.filiere); });
    if (out.indexOf("AUTRE") < 0) out.push("AUTRE");
    return out;
  }
  /* numéro de semaine ISO, pour l'affichage « S04 » */
  function semaineIso(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    var jour = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - jour);
    var debut = Date.UTC(d.getUTCFullYear(), 0, 1);
    var n = Math.ceil(((d - debut) / 86400000 + 1) / 7);
    return "S" + ("0" + n).slice(-2);
  }

  /* =========================================================================
     Source des chiffres
     ========================================================================= */
  var GROUPES = [], SEM = [], ABS = { groupes: {} }, BILANS = [], MAX = 1,
    FENETRE = { de: "", a: "", semaines: 0 }, PERIMETRE = { base: 0, ecarts: [], communs: 0 },
    SRC = { origine: "demo", note: "", alerte: "", fichiers: [] }, st = { g: "" };

  function profilDemo() { return !window.ETAB || ETAB.profil().demo; }

  function signature() {
    if (!window.ETAB) return "demo";
    var imp = ETAB.absencesImportees();
    var edt = ETAB.emploi ? ETAB.emploi() : null;
    return [ETAB.profil().id, imp.length, imp[0] ? imp[0].id : "", edt ? "edt:" + (edt.cree || edt.semaines.length) : "noedt"].join("|");
  }

  /* personnes de l'établissement ouvert (démonstration ou importées) */
  function personnes() {
    var base = window.DB ? (window.DB.personnes || []) : [];
    if (!window.ETAB) return base;
    if (!profilDemo()) base = [];
    try { base = base.concat(ETAB.personnesImportees()); } catch (e) { }
    return base;
  }

  /* ---- source « import » : les lignes du fichier de l'établissement ---- */
  function sourceImport() {
    var lignes = ETAB.absencesImportees();
    var edt = ETAB.emploi ? ETAB.emploi() : null;
    var P = personnes();

    var effectif = {};
    P.forEach(function (p) { if (p.groupe) effectif[String(p.groupe).toUpperCase()] = (effectif[String(p.groupe).toUpperCase()] || 0) + 1; });

    var parNom = {};
    P.forEach(function (p) {
      var k = norm((p.nom || "") + (p.prenom || ""));
      if (k) parNom[k] = p;
    });

    var groupes = {}, sansDuree = 0, fichiers = {};
    lignes.forEach(function (a) {
      var code = String(a.groupe || "—").toUpperCase();
      var g = groupes[code];
      if (!g) {
        g = groupes[code] = { feuille: code, eleves: effectif[code] || 0, heures: 0, heures_justifiees: 0,
          total_fichier: 0, stagiaires: [], _stag: {}, semaines: { de: "", a: "" } };
      }
      var h = nombreDe(a.heures) || nombreDe(a.creneaux);
      if (!h) { sansDuree++; return; }
      var justifiee = String(a.just || "").trim() !== "";
      g.total_fichier += h;
      if (justifiee) g.heures_justifiees += h; else g.heures += h;

      var d = a.date || "";
      if (d) {
        if (!g.semaines.de || d < g.semaines.de) g.semaines.de = d;
        if (!g.semaines.a || d > g.semaines.a) g.semaines.a = d;
      }
      if (a.fichier) fichiers[a.fichier] = 1;

      var cle = norm(a.nom);
      var s = g._stag[cle];
      if (!s) {
        var parts = String(a.nom || "").trim().split(/\s+/);
        var ref = parNom[cle];
        s = g._stag[cle] = { nom: ref ? ref.nom : parts[0] || "", prenom: ref ? (ref.prenom || "") : parts.slice(1).join(" "),
          cin: ref ? ref.cin : "", massar: ref ? ref.massar : "", heures: 0, justifiees: 0, sem: [] };
        g.stagiaires.push(s);
      }
      if (justifiee) s.justifiees += h; else s.heures += h;
      s.sem.push([semaineIso(d), h]);
    });

    /* groupes des réglages sans aucune absence : visibles à zéro */
    if (window.ETAB) {
      ETAB.groupes().forEach(function (x) {
        var c = String(x.code).toUpperCase();
        if (!groupes[c]) groupes[c] = { feuille: c, eleves: effectif[c] || 0, heures: 0, heures_justifiees: 0, total_fichier: 0, stagiaires: [], _stag: {}, semaines: { de: "", a: "" } };
      });
    }

    var codes = Object.keys(groupes).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
    var groupesEdt = codes.map(function (c) {
      var reg = window.ETAB ? ETAB.groupes().filter(function (x) { return String(x.code).toUpperCase() === c; })[0] : null;
      var an = reg ? reg.annee : (/1$/.test(c) ? "1" : "2");
      /* responsable repris de l'emploi du temps importé (formateur le plus présent) */
      var resp = "";
      if (edt && edt.groupes) {
        var ge = edt.groupes.filter(function (x) { return String(x.code).toUpperCase() === c; })[0];
        if (ge) resp = ge.responsable || "";
      }
      return { code: c, annee: an === "1" ? "1ère année" : (an === "3" ? "3ème année" : "2ème année"),
        niveau: "TS", mode: "Présentiel", responsable: resp };
    });

    var semaines = edt && edt.semaines ? edt.semaines : [];
    var note = lignes.length + " absence(s) importée(s)" +
      (Object.keys(fichiers).length ? " — " + Object.keys(fichiers).join(", ") : "") + ".";
    var alerte = "";
    if (!semaines.length) {
      alerte = "Emploi du temps non importé : les séances prévues sont inconnues, le taux ne peut donc pas être calculé. " +
        "Les heures d'absence, elles, sont bien comptées. Importez l'emploi du temps (Import Excel → Emploi du temps) " +
        "pour obtenir les taux.";
    }
    if (sansDuree) {
      alerte += (alerte ? " " : "") + sansDuree + " ligne(s) sans durée d'absence n'ont pas été comptées : " +
        "ajoutez une colonne « heures » au fichier pour les inclure.";
    }
    return {
      origine: "import",
      groupes: groupes,
      groupesEdt: groupesEdt,
      semaines: semaines,
      note: note,
      alerte: alerte,
      sansDuree: sansDuree,
      fichiers: Object.keys(fichiers)
    };
  }

  /* ---- source « démonstration » : le relevé fourni avec l'application ---- */
  function sourceDemo() {
    var A = window.ABSENCES_DATA, E = window.EDT_DATA;
    if (!A || !E) return null;
    return {
      origine: "demo",
      groupes: A.groupes || {},
      groupesEdt: E.groupes || [],
      semaines: E.semaines || [],
      note: "Chiffres du relevé de démonstration (« " + (A.fichier || "relevé fictif") + " ») : aucune absence n'a été importée " +
        "dans cet établissement.",
      alerte: ""
    };
  }

  /* ---- choix de la source ---- */
  function chargerSource() {
    var lignes = (window.ETAB ? ETAB.absencesImportees() : []);
    if (lignes.length) return sourceImport();
    if (profilDemo()) {
      var d = sourceDemo();
      if (d) return d;
    }
    return { origine: "vide", groupes: {}, groupesEdt: [], semaines: [], note: "", alerte: "" };
  }

  /* =========================================================================
     Calcul (un seul endroit)
     ========================================================================= */
  function enVacances(dateIso) {
    return !!(window.VACANCES && window.VACANCES.semaine && window.VACANCES.semaine(dateIso));
  }
  function seancesPrevues(code) {
    var n = 0;
    SEM.forEach(function (s) {
      (s.seances && s.seances[code] ? s.seances[code] : []).forEach(function (x) {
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
      annee: g ? g.annee : "",
      filiere: filiere(code),
      eleves: a ? (a.eleves || 0) : 0,
      heures: a ? (a.heures || 0) : 0,
      seances: seances,
      heures_justifiees: a ? (a.heures_justifiees || 0) : 0,
      periode: a && a.semaines ? a.semaines : null,
      taux: null
    };
    var denom = r.eleves * seances * H;
    if (a && denom > 0) r.taux = Math.min(100, r.heures / denom * 100);
    return r;
  }

  function recalculer() {
    SRC = chargerSource();
    ABS = { groupes: SRC.groupes || {} };
    GROUPES = SRC.groupesEdt || [];
    SEM = SRC.semaines || [];
    var dates = SEM.map(function (s) { return s.date; }).filter(Boolean).sort();
    FENETRE = { de: dates[0] || "", a: dates[dates.length - 1] || "", semaines: SEM.length };
    BILANS = GROUPES.map(function (g) { return bilan(g.code); });
    MAX = Math.max.apply(null, BILANS.map(function (b) { return b.taux || 0; }).concat([0.0001]));

    var base = personnes();
    var parBase = {};
    base.forEach(function (p) { if (p.groupe) parBase[norm(p.groupe)] = (parBase[norm(p.groupe)] || 0) + 1; });
    var ecarts = [];
    GROUPES.forEach(function (g) {
      var a = ABS.groupes[g.code];
      var b = parBase[norm(g.code)];
      if (!a || b === undefined) return;
      if ((a.eleves || 0) !== b) ecarts.push({ code: g.code, classeur: a.eleves || 0, base: b });
    });
    PERIMETRE = { base: base.length, ecarts: ecarts, communs: 0 };

    var best = BILANS.slice().sort(function (a, b) { return (b.taux || 0) - (a.taux || 0); })[0];
    var encore = BILANS.some(function (b) { return b.code === st.g; });
    if (!encore) st.g = best ? best.code : (GROUPES[0] ? GROUPES[0].code : "");
    else if (best && (bilan(st.g).taux == null) && best.taux != null) st.g = best.code;
  }

  function tauxTexte(t) { return t == null ? "—" : nombre(t, t < 1 ? 2 : 1) + " %"; }
  function barre(t) {
    var w = t == null ? 0 : Math.max(2, Math.min(100, t / MAX * 100));
    return '<span class="abs-bar"><i style="width:' + w.toFixed(1) + '%"></i></span>';
  }
  function periodeTexte() {
    if (!FENETRE.semaines) return "emploi du temps non importé";
    return FENETRE.semaines + " semaine" + (FENETRE.semaines > 1 ? "s" : "") + " d'emploi du temps (" +
      dateFr(FENETRE.de) + " → " + dateFr(FENETRE.a) + ")";
  }

  /* =========================================================================
     Vues
     ========================================================================= */
  function bandeauSource() {
    if (SRC.origine === "vide") return "";
    var cls = SRC.origine === "import" ? "" : "";
    var icone = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 3l8 3v6c0 5-3.5 7.8-8 9-4.5-1.2-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';
    return '<div class="note ' + cls + '" style="margin-bottom:0">' + icone + "<div><b>Source des chiffres.</b> " +
      esc(SRC.note) + (SRC.alerte ? " <span style=\"color:var(--warn)\">" + esc(SRC.alerte) + "</span>" : "") +
      (SRC.origine === "import" ? ' <a href="#import">Voir les imports</a>.' : "") + "</div></div>";
  }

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
      '<div class="sub">sur ' + GROUPES.length + " groupes de l'établissement</div></div>" +
      '<div class="card kpi"><div class="label">Élèves</div><div class="value">' + fmt(eleves) + "</div>" +
      '<div class="sub">' + (SRC.origine === "import" ? "effectifs de l'application" : "relevé des absences · base " + anScol() + " : " + fmt(PERIMETRE.base)) + "</div></div>" +
      '<div class="card kpi warn"><div class="label">Heures non justifiées</div><div class="value">' + nombre(heures, 1) + "</div>" +
      '<div class="sub">' + fmt(Math.round(heures / H)) + " séances · " + nombre(just, 1) + " h justifiées non comptées</div></div>" +
      '<div class="card kpi violet"><div class="label">Taux global</div><div class="value">' + tauxTexte(taux) + "</div>" +
      '<div class="sub">' + esc(periodeTexte()) + "</div></div>" +
      "</div>";
  }

  function cartePerimetre() {
    var elevesReleve = BILANS.reduce(function (a, b) { return a + b.eleves; }, 0);
    var li;
    if (SRC.origine === "import") {
      li = "<li><b>Ce qui est compté.</b> Les heures viennent des lignes d'absences importées pour cet établissement " +
        "(" + esc(SRC.note) + "). Les effectifs sont ceux des personnes présentes dans l'application, groupe par groupe. " +
        "Une absence justifiée (colonne « justification » remplie) n'entre pas dans le numérateur ; les heures justifiées " +
        "sont affichées à part.</li>" +
        "<li><b>Dénominateur.</b> Les séances prévues viennent de l'emploi du temps importé : " + esc(periodeTexte()) +
        ". Une séance qui tombe pendant les vacances ou un jour férié ne compte pas.</li>" +
        "<li><b>Précision.</b> Le taux porte sur la période couverte par l'emploi du temps importé ; il évolue avec chaque " +
        "semaine et chaque fichier ajoutés.</li>";
    } else {
      var ec = PERIMETRE.ecarts.map(function (e) {
        return e.code + " " + (e.classeur > e.base ? "+" : "") + (e.classeur - e.base);
      }).join(", ");
      li = "<li><b>Dates couvertes.</b> Le numérateur (absences) et le dénominateur (séances prévues) portent sur les mêmes " +
        "semaines : " + esc(periodeTexte()) + ". La colonne « Absences relevées » indique seulement la première et la dernière " +
        "semaine où une absence a été notée pour le groupe — ce n'est pas la période du taux.</li>" +
        "<li><b>Effectifs.</b> Le relevé des absences compte <b>" + fmt(elevesReleve) + "</b> inscrits ; la base " + esc(anScol()) +
        " en compte <b>" + fmt(PERIMETRE.base) + "</b>" + (ec ? ". Écarts sur les groupes communs : " + esc(ec) + "." : ".") + "</li>" +
        "<li><b>Chiffres provisoires.</b> " + FENETRE.semaines + " semaines sont importées ; l'année n'est pas terminée. " +
        "Le taux évoluera avec les semaines suivantes.</li>";
    }
    return '<div class="card abs-perim"><div class="card-head"><h3>Périmètre des chiffres</h3>' +
      '<span class="hint">à lire avant de comparer deux chiffres</span></div><ul class="abs-perim-l">' + li + "</ul></div>";
  }

  function tableauGroupe(liste) {
    return '<div class="table-wrap"><table class="abs-table"><thead><tr>' +
      "<th>Groupe</th><th>Responsable</th><th class=\"num\">Effectif</th>" +
      "<th class=\"num\">Heures non just.</th><th class=\"num\">Séances</th>" +
      '<th class="taux">Taux<small>' + esc(METHODE) + " · " + esc(periodeTexte()) + "</small></th>" +
      "<th>Absences relevées<br><small>du → au</small></th></tr></thead><tbody>" +
      liste.map(function (b) {
        return '<tr data-abs="' + esc(b.code) + '"' + (b.code === st.g ? ' class="on"' : "") + ">" +
          "<td><b>" + esc(b.code) + "</b></td>" +
          '<td class="dim">' + esc(b.responsable || "—") + "</td>" +
          '<td class="num">' + b.eleves + "</td>" +
          '<td class="num">' + nombre(b.heures, 1) + "</td>" +
          '<td class="num">' + (b.seances || "—") + "</td>" +
          '<td class="taux"><b>' + tauxTexte(b.taux) + "</b>" + barre(b.taux) + "</td>" +
          '<td class="dim">' + (b.periode && b.periode.de
            ? dateFr(b.periode.de) + " → " + dateFr(b.periode.a) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
  }

  function parFiliere() {
    var h = '<div class="card"><div class="card-head"><h3>Par filière et par année</h3>' +
      '<span class="hint">' + BILANS.length + " groupes · " + METHODE + "</span></div>";
    ordreFilieres().forEach(function (f) {
      var groupes = BILANS.filter(function (b) { return b.filiere === f; });
      if (!groupes.length) return;
      var heures = 0, eleves = 0, denom = 0;
      groupes.forEach(function (b) { heures += b.heures; eleves += b.eleves; denom += b.eleves * b.seances * H; });
      var taux = denom ? heures / denom * 100 : null;
      h += '<section class="abs-fil"><div class="abs-fil-head"><h4>' + esc(libelleFiliere(f)) + " <span>" + esc(f) + "</span></h4>" +
        '<div class="abs-fil-kpi"><span>' + groupes.length + " groupes</span><span>" + fmt(eleves) + " élèves</span>" +
        "<span>" + nombre(heures, 1) + " h non just.</span><b>" + tauxTexte(taux) + "</b></div></div>";
      ["1ère année", "2ème année", "3ème année", "Tronc commun"].forEach(function (a) {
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
    stagiaires = stagiaires.slice().sort(function (x, y) {
      if (y.heures !== x.heures) return y.heures - x.heures;
      return (x.nom + " " + x.prenom).localeCompare(y.nom + " " + y.prenom);
    });

    var h = '<div class="card" id="abs-detail"><div class="card-head"><h3>Groupe ' + esc(b.code) + "</h3>" +
      '<span class="hint">' + esc(b.responsable || "responsable non renseigné") + " · " + esc(b.annee) + "</span></div>" +
      '<div class="abs-resume">' +
      '<div><span class="k">Effectif</span><b>' + b.eleves + "</b></div>" +
      '<div><span class="k">Heures non justifiées</span><b>' + nombre(b.heures, 1) + " h</b></div>" +
      '<div><span class="k">Séances</span><b>' + (b.seances || "—") + "</b></div>" +
      '<div><span class="k">Taux</span><b class="t">' + tauxTexte(b.taux) + "</b><small>" + esc(METHODE) + "</small></div>" +
      '<div><span class="k">Période du taux</span><b>' + esc(FENETRE.de ? dateFr(FENETRE.de) + " → " + dateFr(FENETRE.a) : "—") +
      "</b><small>" + esc(periodeTexte()) + "</small></div>" +
      '<div><span class="k">Absences relevées</span><b>' + (b.periode && b.periode.de
        ? dateFr(b.periode.de) + " → " + dateFr(b.periode.a) : "—") + "</b><small>première et dernière absence notée</small></div>" +
      "</div>";

    if (!stagiaires.length) {
      return h + '<div class="empty"><b>Aucune absence pour ce groupe</b>' +
        "Aucune ligne d'absence importée ne concerne " + esc(b.code) + ".</div></div>";
    }
    h += '<p class="count-line"><b>' + fmt(avec.length) + "</b> élève" + (avec.length > 1 ? "s" : "") +
      " avec absence sur <b>" + fmt(stagiaires.length) + "</b> · total " + nombre(b.heures, 1) + " h · " +
      (b.heures_justifiees ? nombre(b.heures_justifiees, 1) + " h justifiées non comptées" : "aucune absence justifiée") + "</p>";
    h += '<div class="table-wrap"><div class="table-scroll" style="max-height:560px"><table class="abs-eleves">' +
      "<thead><tr><th>Nom et prénom</th><th>CIN</th><th>Code Massar</th>" +
      '<th class="num">Heures</th><th class="num">Séances</th><th>Semaines</th></tr></thead><tbody>' +
      stagiaires.map(function (s) {
        var sem = (s.sem || []).map(function (x) {
          return '<span class="abs-sem">' + esc(x[0] || "") + " · " + nombre(x[1], 1) + " h</span>";
        }).join(" ");
        return "<tr" + (s.heures ? "" : ' class="zero"') + ">" +
          "<td><b>" + esc(s.nom) + "</b> " + esc(s.prenom) + "</td>" +
          '<td class="mono">' + esc(s.cin || "—") + "</td>" +
          '<td class="mono">' + esc(s.massar || "—") + "</td>" +
          '<td class="num">' + (s.heures ? nombre(s.heures, 1) : "—") + "</td>" +
          '<td class="num">' + (s.heures ? nombre(s.heures / H, 0) : "—") + "</td>" +
          '<td class="sem">' + (sem || '<span class="dim">—</span>') + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<div class="pager"><span>Une séance = 2,5 h. Les absences justifiées ne sont pas comptées.</span></div></div></div>';
    return h;
  }

  function vide() {
    return '<div class="card"><div class="card-head"><h3>Taux d\'absence</h3></div>' +
      '<div class="empty"><b>Aucune absence importée pour cet établissement</b>' +
      "Les taux se calculent à partir des fichiers d'absences importés (Import Excel → Absences) et des séances de " +
      "l'emploi du temps importé. Rien n'est inventé : tant qu'aucun fichier n'est importé, il n'y a pas de taux " +
      "à afficher. Tout est enregistré dans ce navigateur, sur ce poste.</div></div>";
  }

  function view() {
    if (signature() !== (view._sig || "")) { recalculer(); view._sig = signature(); }
    if (SRC.origine === "vide") return vide();
    return '<div class="grid">' + bandeauSource() + kpis() + cartePerimetre() + parFiliere() + detail() + "</div>";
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
    rafraichir: function () { recalculer(); view._sig = signature(); },
    bilan: function (code) { return bilan(code); },
    source: function () { return SRC; },
    total: function () { return BILANS.reduce(function (a, b) { return a + b.heures; }, 0); }
  };

  if (document.readyState !== "loading") brancher();
  else document.addEventListener("DOMContentLoaded", brancher);
})();
