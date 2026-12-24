/* ===========================================================================
   SGS ASRI — écrans « Établissement », « Import Excel » et « Documents ».
   Interface seulement : les données et le stockage sont dans etab.js,
   la lecture des fichiers dans xlsx.js.
   =========================================================================== */
(function () {
  "use strict";

  var E = window.ETAB, X = window.SGSX;

  /* --------------------------------------------------------------- outils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }
  function fld(label, input, wide, aide) {
    return '<label class="field' + (wide ? " wide" : "") + '"><span>' + esc(label) + "</span>" + input +
      (aide ? '<small class="et-aide">' + esc(aide) + "</small>" : "") + "</label>";
  }
  function sel(attrs, options, value, premier) {
    var h = "<select " + attrs + ">";
    if (premier != null) h += '<option value="">' + esc(premier) + "</option>";
    options.forEach(function (o) {
      var v = typeof o === "string" ? o : o.v, l = typeof o === "string" ? o : o.l;
      h += '<option value="' + esc(v) + '"' + (String(value) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>";
    });
    return h + "</select>";
  }
  function dateFr(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
  }

  var UI = {
    flash: "", flashType: "",
    imp: { cible: "élèves", fichier: "", feuille: "", entetes: [], rows: [], mapping: {}, resultat: null, enCours: false, erreur: "" },
    docs: { enCours: false }
  };

  /* rapport d'import affiché après le rechargement qui suit un import d'emploi du temps */
  try {
    var msgEtab = sessionStorage.getItem("sgs.etab.flash");
    if (msgEtab) { UI.flash = msgEtab; sessionStorage.removeItem("sgs.etab.flash"); }
    var dernier = sessionStorage.getItem("sgs.imp.resultat");
    if (dernier) {
      UI.imp.resultat = JSON.parse(dernier);
      sessionStorage.removeItem("sgs.imp.resultat");
    }
  } catch (e) { }

  function flash(msg, type) { UI.flash = msg || ""; UI.flashType = type || "ok"; }
  function flashHTML() {
    if (!UI.flash) return "";
    return '<div class="note ' + (UI.flashType === "err" ? "warn" : "et-ok") + '">' + esc(UI.flash) + "</div>";
  }

  /* ======================================================================
     1. ÉTABLISSEMENT — réglages, filières, groupes, profils
     ====================================================================== */
  function viewEtablissement() {
    var p = E.profil(), profs = E.profils();
    var h = flashHTML();

    h += '<div class="card"><div class="card-head"><h3>Réglages de l\'établissement</h3>' +
      '<span class="hint">' + (p.demo ? "profil de démonstration" : "profil " + esc(p.id)) + "</span></div>" +
      '<p class="dim" style="margin:0 0 14px">Ce nom et cette année remplacent les valeurs de démonstration dans l\'en-tête, ' +
      "les titres des écrans et les documents exportés (Word, PDF). Rien n'est envoyé sur Internet : tout reste dans ce navigateur.</p>" +
      '<div class="grid2">' +
      fld("Nom de l'établissement", '<input type="text" data-etab="nom" value="' + esc(p.nom) + '" maxlength="90">', true) +
      fld("Nom court (barre latérale, en-têtes)", '<input type="text" data-etab="nomCourt" value="' + esc(p.nomCourt || "") + '" maxlength="48">') +
      fld("Année scolaire", '<input type="text" data-etab="annee" value="' + esc(p.annee || "") + '" maxlength="14" placeholder="2026/2027">') +
      fld("Ville", '<input type="text" data-etab="ville" value="' + esc(p.ville || "") + '" maxlength="60">') +
      fld("Adresse (documents exportés)", '<input type="text" data-etab="adresse" value="' + esc(p.adresse || "") + '" maxlength="120">', true) +
      "</div>" +
      '<div class="hstack" style="margin-top:14px"><button class="btn primary" data-etab-act="save">Enregistrer les réglages</button>' +
      '<span class="dim" style="align-self:center">Enregistré le ' + esc(dateFr((p.maj || p.cree || "").slice(0, 10))) + "</span></div></div>";

    /* filières */
    h += '<div class="card"><div class="card-head"><h3>Filières</h3><span class="hint">' + E.filieres().length + "</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Le code court (SES, EE…) est celui qui apparaît dans les groupes et les listes. ' +
      "Il sert aussi à classer les élèves importés.</p>";
    if (E.filieres().length) {
      h += '<table class="mini"><thead><tr><th>Code</th><th>Libellé</th><th></th></tr></thead><tbody>' +
        E.filieres().map(function (f) {
          return "<tr><td><b>" + esc(f.code) + "</b></td><td>" + esc(f.libelle) + "</td>" +
            '<td style="text-align:right"><button class="btn" data-etab-act="fil-del" data-code="' + esc(f.code) + '">Retirer</button></td></tr>';
        }).join("") + "</tbody></table>";
    } else {
      h += '<div class="empty"><b>Aucune filière</b>Ajoutez au moins une filière pour classer les groupes.</div>';
    }
    h += '<div class="et-inline"><input type="text" id="etFilCode" placeholder="Code (ex. SM)" maxlength="8">' +
      '<input type="text" id="etFilLib" placeholder="Libellé (ex. Sciences Mathématiques)" maxlength="70">' +
      '<button class="btn" data-etab-act="fil-add">Ajouter la filière</button></div></div>';

    /* groupes */
    var eff = {};
    ((window.DB && window.DB.personnes) || []).forEach(function (x) { if (x.groupe) eff[x.groupe] = (eff[x.groupe] || 0) + 1; });
    (E.personnesImportees() || []).forEach(function (x) { if (x.groupe) eff[x.groupe] = (eff[x.groupe] || 0) + 1; });
    var filOpts = E.filieres().map(function (f) { return { v: f.code, l: f.code + " — " + f.libelle }; });
    h += '<div class="card"><div class="card-head"><h3>Groupes</h3><span class="hint">' + E.groupes().length + "</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Un groupe se rattache à une filière et à une année. L\'effectif affiché est ' +
      "calculé à partir des personnes présentes dans l'application (démonstration et imports).</p>";
    if (E.groupes().length) {
      h += '<table class="mini"><thead><tr><th>Groupe</th><th>Filière</th><th>Année</th><th>Effectif</th><th></th></tr></thead><tbody>' +
        E.groupes().map(function (g) {
          return "<tr><td><b>" + esc(g.code) + "</b></td><td>" + esc(g.filiere || "—") + "</td><td>" + esc(g.annee || "—") +
            "</td><td>" + fmt(eff[g.code] || 0) + "</td>" +
            '<td style="text-align:right"><button class="btn" data-etab-act="grp-del" data-code="' + esc(g.code) + '">Retirer</button></td></tr>';
        }).join("") + "</tbody></table>";
    } else {
      h += '<div class="empty"><b>Aucun groupe</b>Ajoutez les groupes de l\'année, ou importez-les depuis un fichier Excel.</div>';
    }
    h += '<div class="et-inline"><input type="text" id="etGrpCode" placeholder="Groupe (ex. SES21)" maxlength="12">' +
      sel('id="etGrpFil"', filOpts, "", "Filière…") +
      sel('id="etGrpAn"', [{ v: "1", l: "1ère année" }, { v: "2", l: "2ème année" }, { v: "3", l: "3ème année" }], "1") +
      '<button class="btn" data-etab-act="grp-add">Ajouter le groupe</button></div></div>';

    /* profils */
    h += '<div class="card"><div class="card-head"><h3>Établissements de ce poste</h3><span class="hint">' + profs.length + "</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Chaque établissement a ses réglages, ses imports et ses documents. ' +
      "Les comptes utilisateurs et le jeu de démonstration sont communs au poste.</p>" +
      '<table class="mini"><thead><tr><th>Établissement</th><th>Année</th><th>Imports</th><th>Documents</th><th></th></tr></thead><tbody>' +
      profs.map(function (x) {
        var actif = x.id === E.profil().id;
        return "<tr><td><b>" + esc(x.nom) + "</b>" + (x.demo ? ' <span class="tag">démonstration</span>' : "") + "</td><td>" + esc(x.annee) +
          "</td><td>" + (x.id === E.profil().id ? fmt(E.imports().length) : "—") + "</td><td>" + (x.id === E.profil().id ? fmt(E.docs().length) : "—") + "</td>" +
          '<td style="text-align:right">' + (actif ? '<span class="tag green">ouvert</span>' :
            '<button class="btn" data-etab-act="switch" data-id="' + esc(x.id) + '">Ouvrir</button>') +
          (!x.demo ? ' <button class="btn" data-etab-act="prof-del" data-id="' + esc(x.id) + '">Supprimer</button>' : "") + "</td></tr>";
      }).join("") + "</tbody></table>" +
      '<div class="et-inline"><input type="text" id="etNewNom" placeholder="Nom du nouvel établissement" maxlength="90">' +
      '<input type="text" id="etNewAnnee" placeholder="Année (2026/2027)" maxlength="14">' +
      '<button class="btn primary" data-etab-act="prof-add">Créer et ouvrir</button></div>' +
      '<p class="dim" style="margin:10px 0 0">Un établissement créé démarre sans import et sans document. Le jeu de démonstration reste ' +
      'disponible dans le profil « démonstration », à tout moment.</p></div>';

    /* remise à zéro */
    h += '<div class="card"><div class="card-head"><h3>Données de cet établissement</h3></div>' +
      '<p class="dim" style="margin:0 0 12px">' + fmt(E.imports().length) + " import(s) · " + fmt(E.docs().length) + " document(s) · " +
      E.mo(E.poidsTotal()) + " de fichiers déposés.</p>" +
      '<div class="hstack"><button class="btn" data-etab-act="wipe-imports">Supprimer tous les imports</button>' +
      '<button class="btn" data-etab-act="wipe-docs">Supprimer tous les documents</button></div>' +
      '<p class="dim" style="margin:10px 0 0">Ces suppressions ne touchent que l\'établissement ouvert. Les données de démonstration ' +
      "intégrées au fichier de l'application ne sont jamais modifiées.</p></div>";

    return h;
  }

  /* ======================================================================
     2. IMPORT EXCEL
     ====================================================================== */
  var CIBLES = {
    "élèves": {
      titre: "Élèves",
      desc: "Une ligne par élève : nom, prénom, CIN, code Massar, groupe, filière… Les personnes importées rejoignent " +
        "les effectifs, la recherche, les groupes et le tableau de bord.",
      champs: [
        { k: "nom", l: "Nom", req: true, test: /(^|\W)nom|name|famille/i },
        { k: "prenom", l: "Prénom", test: /pr[eé]nom|first/i },
        { k: "cin", l: "CIN", test: /cin|c\.i\.n|identit/i },
        { k: "massar", l: "Code Massar", test: /massar|masar/i },
        { k: "groupe", l: "Groupe", test: /groupe|classe|section|grp/i },
        { k: "filiere", l: "Filière", test: /fili[eè]re|sp[eé]cialit|option|filiere/i },
        { k: "annee", l: "Année (1, 2…)", test: /ann[eé]e|niveau|year/i },
        { k: "genre", l: "Genre", test: /genre|sexe/i },
        { k: "tel", l: "Téléphone", test: /t[eé]l|phone|gsm|portable/i },
        { k: "email", l: "E-mail", test: /mail|courriel/i },
        { k: "naissance", l: "Date de naissance", type: "date", test: /naiss|birth/i },
        { k: "internat", l: "Internat", test: /internat/i },
        { k: "chambre", l: "Chambre", test: /chambre|room/i },
        { k: "lycee", l: "Lycée d'origine", test: /lyc[eé]e/i },
        { k: "bourse", l: "Bourse", test: /bourse/i }
      ]
    },
    absences: {
      titre: "Absences",
      desc: "Une ligne par absence : élève, groupe, date, nombre d'heures ou créneaux, motif. Les lignes importées " +
        "alimentent la feuille d'absence et les taux par groupe.",
      champs: [
        { k: "nom", l: "Nom et prénom", req: true, test: /nom|stagiaire|name|él[eè]ve|eleve/i },
        { k: "groupe", l: "Groupe", test: /groupe|classe|section/i },
        { k: "date", l: "Date", type: "date", req: true, test: /date|jour/i },
        { k: "heures", l: "Heures d'absence", type: "nombre", test: /heure|dur[eé]e|nb/i },
        { k: "creneaux", l: "Créneaux (texte)", test: /cr[eé]neau|horaire|s[eé]ance|plage/i },
        { k: "motif", l: "Motif", test: /motif|raison|cause|type/i },
        { k: "just", l: "Justification", test: /justif|certificat|observation|remarque/i }
      ]
    },
    emploi: {
      titre: "Emploi du temps",
      desc: "Une ligne par séance : groupe, date, créneau, module, enseignant, salle. L'emploi du temps importé remplace " +
        "celui de la démonstration et fournit les séances prévues des taux d'absence.",
      champs: [
        { k: "groupe", l: "Groupe", req: true, test: /groupe|classe|section|grp/i },
        { k: "date", l: "Date de la séance", type: "date", test: /date/i },
        { k: "semaine", l: "Semaine (lundi)", type: "date", test: /semaine|week/i },
        { k: "jour", l: "Jour (Lundi…)", test: /^jour|jour\b|day/i },
        { k: "creneau", l: "Créneau (ex. 08:00 – 10:25)", test: /cr[eé]neau|horaire|plage|s[eé]ance/i },
        { k: "debut", l: "Heure de début", test: /d[eé]but|^de\b|start|from/i },
        { k: "fin", l: "Heure de fin", test: /^fin|^à\b|end|^to\b/i },
        { k: "module", l: "Module", test: /module|mati[eè]re|discipline/i },
        { k: "enseignant", l: "Enseignant", test: /formateur|prof|enseignant|intervenant/i },
        { k: "salle", l: "Salle", test: /salle|local|room/i },
        { k: "type", l: "Type (Cours, TP…)", test: /^type|nature|modalit/i }
      ]
    },
    groupes: {
      titre: "Groupes et effectifs",
      desc: "Une ligne par groupe : code, filière, année, effectif. Les groupes importés sont ajoutés aux réglages de " +
        "l'établissement ; l'effectif affiché reste calculé à partir des personnes.",
      champs: [
        { k: "code", l: "Code du groupe", req: true, test: /groupe|classe|section|code|grp/i },
        { k: "filiere", l: "Filière", test: /fili[eè]re|sp[eé]cialit|option/i },
        { k: "annee", l: "Année", test: /ann[eé]e|niveau|year/i },
        { k: "effectif", l: "Effectif (indicatif)", type: "nombre", test: /effectif|nombre|nb|inscrits/i }
      ]
    }
  };

  function cible(k) { return CIBLES[k] || CIBLES["élèves"]; }

  /* ------------------------------------------------- emploi du temps importé */
  var JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  function lundiDe(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    var j = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - (j - 1));
    return d.toISOString().slice(0, 10);
  }
  function ajouterJours(iso, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function jourIndex(v) {
    var n = norm(v);
    for (var i = 0; i < JOURS.length; i++) {
      var j = norm(JOURS[i]);
      if (n.indexOf(j) === 0 || j.indexOf(n) === 0) return i;
    }
    return -1;
  }
  function heure(v) {
    var m = /(\d{1,2})\s*[:hH.]\s*(\d{2})/.exec(String(v || ""));
    if (!m) return "";
    return ("0" + m[1]).slice(-2) + ":" + m[2];
  }
  function heurePlus(h, n) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(h || ""));
    if (!m) return "";
    var t = (+m[1]) * 60 + (+m[2]) + Math.round(n * 60);
    return ("0" + Math.floor(t / 60)).slice(-2) + ":" + ("0" + (t % 60)).slice(-2);
  }

  /* Assemble un objet EDT_DATA à partir des séances retenues. */
  function construireEdt(lignes, fichier) {
    var creneaux = {}, semaines = {}, groupes = {}, formateurs = {};
    lignes.forEach(function (r) {
      var cle = r.de + "–" + r.fin;
      if (!creneaux[cle]) creneaux[cle] = { de: r.de, a: r.fin, label: r.de + " – " + r.fin, n: 0 };
      creneaux[cle].n++;
      var lundi = lundiDe(r.date);
      var s = semaines[lundi];
      if (!s) s = semaines[lundi] = { date: lundi, fichier: fichier || "import", seances: {}, heures: {}, ecarts: 0 };
      if (!s.seances[r.groupe]) s.seances[r.groupe] = [];
      s.seances[r.groupe].push([jourIndex(r.date) < 0 ? 0 : jourIndex(r.date), cle,
        r.formateur || "", r.module || "", r.type || "Cours", r.salle || ""]);
      groupes[r.groupe] = (groupes[r.groupe] || 0) + 1;
      if (r.formateur) {
        formateurs[r.groupe] = formateurs[r.groupe] || {};
        formateurs[r.groupe][r.formateur] = (formateurs[r.groupe][r.formateur] || 0) + 1;
      }
    });

    var listeCr = Object.keys(creneaux).sort(function (a, b) {
      return creneaux[a].de.localeCompare(creneaux[b].de);
    });
    var index = {};
    listeCr.forEach(function (k, i) { index[k] = i; });
    var creneauxFin = listeCr.map(function (k) {
      return { de: creneaux[k].de, a: creneaux[k].a, label: creneaux[k].label };
    });

    var codes = Object.keys(groupes).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
    var groupesEdt = codes.map(function (c) {
      var reg = E.groupes().filter(function (x) { return String(x.code).toUpperCase() === c; })[0];
      var an = reg ? String(reg.annee) : (/1$/.test(c) ? "1" : "2");
      var resp = "";
      var f = formateurs[c] || {};
      Object.keys(f).forEach(function (k) { if (!resp || f[k] > f[resp]) resp = k; });
      return { code: c, annee: an === "1" ? "1ère année" : (an === "3" ? "3ème année" : "2ème année"),
        niveau: "TS", mode: "Présentiel", responsable: resp };
    });

    var semainesFin = Object.keys(semaines).sort().map(function (k) {
      var s = semaines[k], heures = {};
      Object.keys(s.seances).forEach(function (code) {
        s.seances[code] = s.seances[code].map(function (x) {
          var copie = x.slice();
          copie[1] = index[x[1]] != null ? index[x[1]] : 0;
          return copie;
        });
        heures[code] = String(Math.round(s.seances[code].length * 2.5 * 10) / 10);
      });
      return { date: s.date, fichier: s.fichier, octets: 0, seances: s.seances, heures: heures, ecarts: 0 };
    });

    return {
      genereLe: new Date().toISOString(),
      source: fichier || "import",
      importe: true,
      jours: JOURS.slice(),
      creneaux: creneauxFin,
      groupes: groupesEdt,
      semaines: semainesFin,
      manquantes: [],
      ecarts: []
    };
  }

  function autoMap(entetes, champs) {
    var map = {}, pris = {};
    champs.forEach(function (c) {
      for (var i = 0; i < entetes.length; i++) {
        if (pris[i]) continue;
        if (c.test.test(entetes[i])) { map[c.k] = String(i); pris[i] = 1; break; }
      }
    });
    return map;
  }

  function viewImport() {
    var h = flashHTML();
    var imp = UI.imp;

    if (imp.resultat) return h + vueResultat(imp.resultat);

    if (!imp.rows.length) {
      h += '<div class="card"><div class="card-head"><h3>1. Ce que contient le fichier</h3><span class="hint">étape 1 sur 3</span></div>' +
        '<p class="dim" style="margin:0 0 14px">Choisissez la nature des données, puis déposez le fichier de l\'établissement. ' +
        "Le fichier est lu dans le navigateur : il n'est envoyé nulle part.</p>" +
        '<div class="et-cibles">' + Object.keys(CIBLES).map(function (k) {
          return '<button class="et-cible' + (imp.cible === k ? " on" : "") + '" data-etab-act="cible" data-cible="' + k + '">' +
            "<b>" + esc(CIBLES[k].titre) + "</b><span>" + esc(CIBLES[k].desc) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="et-drop" id="etDrop"><b>Déposez un fichier .xlsx, .csv ou .tsv</b>' +
        '<span>ou</span><label class="btn primary">Choisir un fichier<input type="file" id="etFichier" accept=".xlsx,.xlsm,.csv,.tsv,.txt" hidden></label>' +
        '<small>Excel 2007+ (.xlsx), CSV et TSV. Le format .xls ancien n\'est pas pris en charge : enregistrez en .xlsx ou .csv. ' +
        "Word et PDF ne sont pas importés ici : ce sont des documents, ils vont dans « Documents ».</small></div>";
      if (imp.erreur) h += '<div class="note warn" style="margin-top:14px">' + esc(imp.erreur) + "</div>";
      h += "</div>" + listeImports();
      return h;
    }

    var champs = cible(imp.cible).champs;
    h += '<div class="card"><div class="card-head"><h3>2. Correspondance des colonnes</h3><span class="hint">étape 2 sur 3</span></div>' +
      '<p class="dim" style="margin:0 0 12px"><b>' + esc(imp.fichier) + "</b> · " + fmt(imp.rows.length) + " ligne(s) lue(s)" +
      (imp.sheets > 1 ? " · feuille « " + esc(imp.feuille) + " »" : "") + ". Indiquez quelle colonne du fichier correspond à chaque " +
      "champ de l'application. Les champs obligatoires sont marqués d'un point vert.</p>";
    if (imp.sheets > 1) {
      h += '<div class="grid2">' + fld("Feuille du classeur",
        sel('id="etFeuille"', imp.noms.map(function (n) { return { v: n, l: n }; }), imp.feuille)) + "</div>";
    }
    h += '<table class="et-map"><thead><tr><th>Champ de l\'application</th><th>Colonne du fichier</th><th>Exemple</th></tr></thead><tbody>' +
      champs.map(function (c) {
        var idx = imp.mapping[c.k];
        var ex = idx != null && idx !== "" && imp.rows[0] ? (imp.rows[0][+idx] || "") : "";
        return "<tr><td>" + (c.req ? '<span class="et-req"></span>' : "") + esc(c.l) + "</td>" +
          "<td>" + sel('data-map="' + c.k + '"', imp.entetes.map(function (t, i) { return { v: String(i), l: (i + 1) + " · " + (t || "(sans titre)") }; }), idx, "— ignorer —") + "</td>" +
          '<td class="dim" data-ex="' + c.k + '">' + esc(ex) + "</td></tr>";
      }).join("") + "</tbody></table>" +
      '<div class="hstack" style="margin-top:14px"><button class="btn primary" data-etab-act="vers-apercu">Importer ces lignes</button>' +
      '<button class="btn" data-etab-act="recommencer">Changer de fichier</button></div></div>';

    h += '<div class="card"><div class="card-head"><h3>Aperçu</h3><span class="hint">premières lignes</span></div>' +
      '<div id="etApercu">' + apercuHTML() + "</div></div>";
    return h;
  }

  function lignesMappees(limite) {
    var imp = UI.imp, champs = cible(imp.cible).champs;
    var out = [];
    imp.rows.slice(0, limite || imp.rows.length).forEach(function (cells, i) {
      var o = { _n: i + 1 };
      champs.forEach(function (c) {
        var idx = imp.mapping[c.k];
        if (idx == null || idx === "") return;
        var v = cells[+idx];
        if (v == null || String(v).trim() === "") return;
        o[c.k] = normaliserChamp(c, String(v).trim());
      });
      out.push(o);
    });
    return out;
  }

  function normaliserChamp(c, v) {
    if (c.type === "date") {
      var iso = dateISO(v);
      return iso || v;
    }
    if (c.type === "nombre") {
      var n = Number(String(v).replace(",", ".").replace(/\s/g, ""));
      return isFinite(n) ? String(n) : v;
    }
    if (c.k === "genre") {
      var g = norm(v);
      if (/^(m|masculin|h|homme|gar[cç]on|male)/.test(g)) return "M";
      if (/^(f|f[eé]minin|femme|fille|female)/.test(g)) return "F";
    }
    if (c.k === "annee") {
      var a = norm(v);
      if (/^(1|1re|1ere|premi[eè]re|premiere)/.test(a)) return "1";
      if (/^(2|2e|2eme|deuxi[eè]me|deuxieme)/.test(a)) return "2";
      if (/^(3|3e|3eme)/.test(a)) return "3";
    }
    return v;
  }

  function dateISO(v) {
    var s = String(v || "").trim();
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s);
    if (m) {
      var an = +m[3]; if (an < 100) an += an > 40 ? 1900 : 2000;
      return an + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    }
    if (/^\d{5}(\.\d+)?$/.test(s) && X) {
      var iso = X.dateSerie(s);
      if (iso) return iso;
    }
    return "";
  }

  function apercuHTML() {
    var champs = cible(UI.imp.cible).champs.filter(function (c) { return UI.imp.mapping[c.k] != null && UI.imp.mapping[c.k] !== ""; });
    if (!champs.length) return '<div class="empty"><b>Aucune colonne choisie</b>Sélectionnez au moins la colonne du nom pour voir l\'aperçu.</div>';
    var rows = lignesMappees(8);
    return '<div class="table-wrap"><table class="mini"><thead><tr>' + champs.map(function (c) { return "<th>" + esc(c.l) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) {
        return "<tr>" + champs.map(function (c) { return "<td>" + esc(r[c.k] || "") + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="dim" style="margin:10px 0 0">Aperçu des 8 premières lignes sur ' + fmt(UI.imp.rows.length) + ".</p>";
  }

  function vueResultat(r) {
    var h = '<div class="card"><div class="card-head"><h3>3. Import terminé</h3><span class="hint">étape 3 sur 3</span></div>' +
      '<div class="et-res"><div class="et-res-n"><b>' + fmt(r.importes) + "</b><span>ligne(s) importée(s)</span></div>" +
      '<div class="et-res-n"><b>' + fmt(r.ignores) + "</b><span>ligne(s) ignorée(s)</span></div>" +
      '<div class="et-res-n"><b>' + fmt(r.total) + "</b><span>ligne(s) lues</span></div></div>" +
      "<p>" + esc(r.message) + "</p>";
    if (r.motifs && Object.keys(r.motifs).length) {
      h += '<table class="mini"><thead><tr><th>Lignes ignorées</th><th>Nombre</th></tr></thead><tbody>' +
        Object.keys(r.motifs).map(function (k) { return "<tr><td>" + esc(k) + "</td><td>" + fmt(r.motifs[k]) + "</td></tr>"; }).join("") +
        "</tbody></table>";
    }
    h += '<div class="hstack" style="margin-top:14px">' +
      (r.cible === "élèves" ? '<a class="btn primary" href="#recherche">Voir dans la recherche</a><a class="btn" href="#effectifs">Effectifs</a>' : "") +
      (r.cible === "absences" ? '<a class="btn primary" href="#absences">Feuille d\'absence</a><a class="btn" href="#tauxabs">Taux par groupe</a>' : "") +
      (r.cible === "groupes" ? '<a class="btn primary" href="#etablissement">Réglages des groupes</a>' : "") +
      '<button class="btn" data-etab-act="nouvel-import">Importer un autre fichier</button>' +
      '<button class="btn" data-etab-act="annuler-import" data-id="' + esc(r.id) + '">Annuler cet import</button></div>' +
      '<p class="dim" style="margin:10px 0 0">« Annuler cet import » retire exactement les lignes apportées par ce fichier ; ' +
      "les données de démonstration et les autres imports ne bougent pas.</p></div>" + listeImports();
    return h;
  }

  function listeImports() {
    var l = E.imports();
    if (!l.length) {
      return '<div class="card"><div class="card-head"><h3>Imports de cet établissement</h3></div>' +
        '<div class="empty"><b>Aucun import pour le moment</b>Les fichiers importés apparaîtront ici, avec leur nombre de lignes.</div></div>';
    }
    return '<div class="card"><div class="card-head"><h3>Imports de cet établissement</h3><span class="hint">' + l.length + "</span></div>" +
      '<table class="mini"><thead><tr><th>Fichier</th><th>Données</th><th>Lignes</th><th>Importées</th><th>Ignorées</th><th>Date</th><th></th></tr></thead><tbody>' +
      l.map(function (d) {
        return "<tr><td><b>" + esc(d.fichier) + "</b>" + (d.feuille && d.sheets > 1 ? ' <span class="dim">· ' + esc(d.feuille) + "</span>" : "") + "</td>" +
          "<td>" + esc(cible(d.cible).titre) + "</td><td>" + fmt(d.total) + "</td><td>" + fmt(d.importes) + "</td><td>" + fmt(d.ignores) + "</td>" +
          "<td>" + esc(dateFr((d.cree || "").slice(0, 10))) + "</td>" +
          '<td style="text-align:right"><button class="btn" data-etab-act="annuler-import" data-id="' + esc(d.id) + '">Retirer</button></td></tr>';
      }).join("") + "</tbody></table></div>";
  }

  function appliquerImport() {
    var imp = UI.imp, ch = cible(imp.cible).champs;
    var manque = ch.filter(function (c) { return c.req && (imp.mapping[c.k] == null || imp.mapping[c.k] === ""); });
    if (manque.length) {
      flash("Colonne obligatoire non choisie : " + manque.map(function (c) { return c.l; }).join(", ") + ".", "err");
      rendre(); return;
    }
    var rows = lignesMappees();
    var motifs = {}, gardes = [], ignores = 0;
    function ignorer(m) { motifs[m] = (motifs[m] || 0) + 1; ignores++; }

    if (imp.cible === "élèves") {
      var cles = {};
      function cle(p) {
        var c = String(p.cin || "").trim().toUpperCase(), m = String(p.massar || "").trim().toUpperCase();
        if (c) return "cin:" + c;
        if (m) return "massar:" + m;
        return "nom:" + norm((p.nom || "") + " " + (p.prenom || ""));
      }
      ((window.DB && window.DB.personnes) || []).forEach(function (p) { cles[cle(p)] = 1; });
      E.personnesImportees().forEach(function (p) { cles[cle(p)] = 1; });
      rows.forEach(function (r) {
        var nom = String(r.nom || "").trim();
        if (!nom) { ignorer("Nom manquant"); return; }
        var p = { nom: nom, prenom: String(r.prenom || "").trim() };
        var k = cle({ cin: r.cin, massar: r.massar, nom: p.nom, prenom: p.prenom });
        if (cles[k]) { ignorer("Déjà présent (même CIN, Massar ou nom)"); return; }
        cles[k] = 1;
        p.cin = r.cin || ""; p.massar = r.massar || ""; p.groupe = (r.groupe || "").toUpperCase();
        p.filiere = (r.filiere || "").toUpperCase(); p.annee = r.annee || "";
        p.genre = r.genre || ""; p.tel = r.tel || ""; p.email = r.email || "";
        p.naissance = r.naissance || ""; p.internat = r.internat || ""; p.chambre = r.chambre || "";
        p.lycee = r.lycee || ""; p.bourse = r.bourse || "";
        if (!p.filiere && p.groupe) {
          var f = E.filieres().filter(function (x) { return p.groupe.toUpperCase().indexOf(x.code) === 0; })[0];
          if (f) p.filiere = f.code;
        }
        gardes.push(p);
      });
    } else if (imp.cible === "absences") {
      rows.forEach(function (r) {
        var nom = String(r.nom || "").trim(), d = r.date || "";
        if (!nom) { ignorer("Nom manquant"); return; }
        if (!d) { ignorer("Date manquante ou illisible"); return; }
        gardes.push({ nom: nom, groupe: (r.groupe || "").toUpperCase(), date: d,
          heures: r.heures || "", creneaux: r.creneaux || "", motif: r.motif || "Absence", just: r.just || "" });
      });
    } else if (imp.cible === "emploi") {
      rows.forEach(function (r) {
        var code = String(r.groupe || "").trim().toUpperCase();
        if (!code) { ignorer("Groupe manquant"); return; }
        var d = r.date || "";
        if (!d && r.semaine && r.jour) {
          var ji = jourIndex(r.jour);
          if (ji >= 0) d = ajouterJours(r.semaine, ji);
        }
        if (!d) { ignorer("Date manquante ou illisible"); return; }
        var de = heure(r.debut), fin = heure(r.fin), lab = String(r.creneau || "").trim();
        if (!de && lab) {
          var mh = /(\d{1,2})\s*[:hH.]\s*(\d{2})\s*[-–—à]+\s*(\d{1,2})\s*[:hH.]\s*(\d{2})/.exec(lab);
          if (mh) { de = ("0" + mh[1]).slice(-2) + ":" + mh[2]; fin = ("0" + mh[3]).slice(-2) + ":" + mh[4]; }
        }
        if (!de) { ignorer("Créneau manquant ou illisible"); return; }
        if (!fin) fin = heurePlus(de, 2.5);
        gardes.push({ groupe: code, date: d, de: de, fin: fin, module: r.module || "",
          formateur: r.formateur || "", salle: r.salle || "", type: r.type || "Cours" });
      });
    } else {
      rows.forEach(function (r) {
        var c = String(r.code || "").trim().toUpperCase();
        if (!c) { ignorer("Code de groupe manquant"); return; }
        gardes.push({ code: c, filiere: (r.filiere || "").toUpperCase(), annee: r.annee || "1", effectif: r.effectif || "" });
      });
    }

    if (!gardes.length) {
      flash("Aucune ligne exploitable : rien n'a été importé. Vérifiez la correspondance des colonnes.", "err");
      rendre(); return;
    }

    var ds = {
      id: "imp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      cible: imp.cible,
      nom: cible(imp.cible).titre,
      fichier: imp.fichier,
      feuille: imp.feuille,
      sheets: imp.sheets || 1,
      entetes: imp.entetes,
      mapping: imp.mapping,
      lignes: gardes,
      total: imp.rows.length,
      importes: gardes.length,
      ignores: ignores,
      motifs: motifs,
      cree: new Date().toISOString()
    };
    if (imp.cible === "emploi") ds.edt = construireEdt(gardes, imp.fichier);
    var ok = E.ajouterImport(ds);
    if (!ok) { flash("Enregistrement impossible : l'espace du navigateur est plein. Supprimez un import avant de réessayer.", "err"); rendre(); return; }

    var message = "";
    if (imp.cible === "groupes") {
      var ajoutes = 0, maj = 0;
      gardes.forEach(function (g) {
        var exist = E.groupes().filter(function (x) { return x.code === g.code; })[0];
        if (exist) { exist.filiere = g.filiere || exist.filiere; exist.annee = g.annee || exist.annee; maj++; }
        else if (E.ajouterGroupe(g.code, g.filiere, g.annee)) ajoutes++;
      });
      message = ajoutes + " groupe(s) ajouté(s), " + maj + " mis à jour dans les réglages de l'établissement.";
    } else if (imp.cible === "emploi") {
      message = gardes.length + " séance(s) importée(s) sur " + ds.edt.semaines.length + " semaine(s) et " +
        ds.edt.groupes.length + " groupe(s). L'emploi du temps remplace celui de la démonstration et alimente " +
        "les séances prévues des taux d'absence.";
    } else if (imp.cible === "élèves") {
      var nouveaux = 0, vusG = {};
      gardes.forEach(function (x) {
        if (!x.groupe || vusG[x.groupe]) return;
        vusG[x.groupe] = 1;
        if (!E.groupes().some(function (y) { return y.code === x.groupe; })) {
          if (E.ajouterGroupe(x.groupe, x.filiere || "", x.annee || "1")) nouveaux++;
        }
      });
      message = gardes.length + " élève(s) ajouté(s) aux effectifs. Ils apparaissent dans la recherche, les groupes et le tableau de bord." +
        (nouveaux ? " " + nouveaux + " nouveau(x) groupe(s) ajouté(s) aux réglages." : "");
    } else {
      message = gardes.length + " absence(s) ajoutée(s) à la feuille d'absence et aux taux par groupe.";
    }

    ds.message = message;
    flash("");
    UI.imp = { cible: imp.cible, fichier: "", feuille: "", entetes: [], rows: [], mapping: {}, resultat: ds, enCours: false, erreur: "" };
    if (imp.cible === "emploi") {
      /* l'emploi du temps est lu au démarrage par les modules : on recharge en
         gardant le rapport d'import à l'écran */
      try { sessionStorage.setItem("sgs.imp.resultat", JSON.stringify(ds)); } catch (e) { }
      window.location.reload();
      return;
    }
    if (window.SGS && window.SGS.recharger) window.SGS.recharger();
    else if (window.SGS && window.SGS.render) window.SGS.render();
  }

  /* ======================================================================
     3. DOCUMENTS — Word, PDF, images déposés
     ====================================================================== */
  function viewDocuments() {
    var h = flashHTML();
    var d = E.docs(), total = E.poidsTotal();
    var pc = Math.min(100, Math.round(total / E.LIMITE_TOTAL * 100));
    h += '<div class="card"><div class="card-head"><h3>Déposer un document</h3><span class="hint">' +
      E.mo(total) + " / " + E.mo(E.LIMITE_TOTAL) + "</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Emplois du temps, listes imprimées, maquettes, circulaires : les fichiers Word, PDF et images ' +
      "sont conservés tels quels, pour être consultés et téléchargés. Ils ne sont jamais lus ni transformés par l'application : " +
      "les chiffres viennent de l'import Excel, pas d'un PDF.</p>" +
      '<div class="et-jauge"><span style="width:' + pc + '%"></span></div>' +
      '<div class="et-drop" id="etDropDoc"><b>Déposez vos fichiers ici</b><span>ou</span>' +
      '<label class="btn primary">Choisir des fichiers<input type="file" id="etDocFichiers" multiple ' +
      'accept=".pdf,.docx,.doc,.odt,.rtf,.png,.jpg,.jpeg,.webp,.svg" hidden></label>' +
      '<small>PDF, Word (.docx, .doc), OpenDocument, RTF, images. ' + E.mo(E.LIMITE_FICHIER) + " maximum par fichier, " +
      E.mo(E.LIMITE_TOTAL) + " au total par établissement. Tout reste dans ce navigateur.</small></div></div>";

    if (!d.length) {
      h += '<div class="card"><div class="card-head"><h3>Documents de l\'établissement</h3></div>' +
        '<div class="empty"><b>Aucun document</b>Les fichiers déposés apparaissent ici, avec leur type et leur taille.</div></div>';
      return h;
    }
    h += '<div class="card"><div class="card-head"><h3>Documents de l\'établissement</h3><span class="hint">' + d.length + "</span></div>" +
      '<table class="mini"><thead><tr><th>Fichier</th><th>Type</th><th>Taille</th><th>Déposé le</th><th></th></tr></thead><tbody>' +
      d.map(function (x) {
        var apercu = x.ext === "pdf" || E.TYPES_DOC[x.ext] === "Image";
        return "<tr><td><b>" + esc(x.nom) + "</b></td><td><span class=\"tag\">" + esc(x.type) + "</span></td>" +
          "<td>" + E.mo(x.taille) + "</td><td>" + esc(dateFr((x.date || "").slice(0, 10))) + "</td>" +
          '<td style="text-align:right;white-space:nowrap">' +
          (apercu ? '<button class="btn" data-etab-act="doc-open" data-id="' + esc(x.id) + '">Ouvrir</button> ' : "") +
          '<button class="btn" data-etab-act="doc-dl" data-id="' + esc(x.id) + '">Télécharger</button> ' +
          '<button class="btn" data-etab-act="doc-del" data-id="' + esc(x.id) + '">Supprimer</button></td></tr>';
      }).join("") + "</tbody></table>" +
      '<p class="dim" style="margin:10px 0 0">Un document Word s\'ouvre dans Word ou LibreOffice après téléchargement : ' +
      "le navigateur ne sait pas l'afficher directement hors ligne.</p></div>";
    return h;
  }

  function telecharger(meta, ouvrir) {
    E.lireDocument(meta.id).then(function (blob) {
      if (!blob) { flash("Fichier introuvable : il a peut-être été supprimé.", "err"); rendre(); return; }
      var url = URL.createObjectURL(blob);
      if (ouvrir) {
        var w = window.open(url, "_blank");
        if (!w) { flash("Le navigateur a bloqué l'ouverture d'un nouvel onglet. Utilisez « Télécharger ».", "err"); rendre(); return; }
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        return;
      }
      var a = document.createElement("a");
      a.href = url; a.download = meta.nom;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      flash("Téléchargement de « " + meta.nom + " » lancé.");
      rendre();
    }).catch(function (e) { flash("Lecture impossible : " + ((e && e.message) || e), "err"); rendre(); });
  }

  /* ======================================================================
     branchement des écouteurs (une seule fois, sur #view)
     ====================================================================== */
  function rendre() { if (window.SGS && window.SGS.render) window.SGS.render(); }

  function brancher() {
    var v = document.getElementById("view");
    if (!v || v.getAttribute("data-etab-branche")) return;
    v.setAttribute("data-etab-branche", "1");

    v.addEventListener("change", function (e) {
      var t = e.target;
      if (t.id === "etFichier" && t.files && t.files[0]) { lireFichier(t.files[0]); return; }
      if (t.id === "etFeuille") { choisirFeuille(t.value); return; }
      if (t.id === "etDocFichiers" && t.files && t.files.length) { deposer(t.files); return; }
      var m = t.getAttribute && t.getAttribute("data-map");
      if (m) {
        UI.imp.mapping[m] = t.value;
        var ex = v.querySelector('[data-ex="' + m + '"]');
        if (ex) {
          var idx = t.value, r = UI.imp.rows[0] || [];
          ex.textContent = idx === "" ? "" : (r[+idx] || "");
        }
        var ap = document.getElementById("etApercu");
        if (ap) ap.innerHTML = apercuHTML();
      }
    });

    v.addEventListener("click", function (e) {
      var b = e.target.closest("[data-etab-act]");
      if (!b) return;
      var act = b.getAttribute("data-etab-act");
      var id = b.getAttribute("data-id") || "";

      if (act === "save") { sauverReglages(); return; }
      if (act === "fil-add") {
        var c = (document.getElementById("etFilCode") || {}).value, l = (document.getElementById("etFilLib") || {}).value;
        if (!c || !c.trim()) { flash("Indiquez le code de la filière.", "err"); rendre(); return; }
        if (!E.ajouterFiliere(c, l || c)) { flash("Cette filière existe déjà.", "err"); rendre(); return; }
        flash("Filière « " + c.trim().toUpperCase() + " » ajoutée."); rendre(); return;
      }
      if (act === "fil-del") { E.retirerFiliere(b.getAttribute("data-code")); flash("Filière retirée."); rendre(); return; }
      if (act === "grp-add") {
        var gc = (document.getElementById("etGrpCode") || {}).value;
        var gf = (document.getElementById("etGrpFil") || {}).value;
        var ga = (document.getElementById("etGrpAn") || {}).value;
        if (!gc || !gc.trim()) { flash("Indiquez le code du groupe.", "err"); rendre(); return; }
        if (!E.ajouterGroupe(gc, gf, ga)) { flash("Ce groupe existe déjà.", "err"); rendre(); return; }
        flash("Groupe « " + gc.trim().toUpperCase() + " » ajouté."); rendre(); return;
      }
      if (act === "grp-del") { E.retirerGroupe(b.getAttribute("data-code")); flash("Groupe retiré."); rendre(); return; }
      if (act === "switch") {
        /* l'emploi du temps et les modules de l'établissement sont lus au
           démarrage : on recharge pour que tout suive le changement */
        if (E.activer(id)) {
          try { sessionStorage.setItem("sgs.etab.flash", "Établissement ouvert."); } catch (e) { }
          window.location.reload();
          return;
        }
        rendre();
        return;
      }
      if (act === "prof-add") {
        var nom = (document.getElementById("etNewNom") || {}).value, an = (document.getElementById("etNewAnnee") || {}).value;
        if (!nom || !nom.trim()) { flash("Indiquez le nom du nouvel établissement.", "err"); rendre(); return; }
        E.creer({ nom: nom, annee: an || "2026/2027" });
        UI.imp = { cible: "élèves", fichier: "", feuille: "", entetes: [], rows: [], mapping: {}, resultat: null, enCours: false, erreur: "" };
        flash("Établissement créé et ouvert : « " + nom.trim() + " ».");
        if (window.SGS && window.SGS.recharger) window.SGS.recharger(); else rendre();
        return;
      }
      if (act === "prof-del") {
        if (!window.confirm("Supprimer cet établissement et tout ce qu'il contient (imports, documents) ?")) return;
        if (!E.supprimer(id)) { flash("Suppression impossible : la démonstration ne peut pas être supprimée.", "err"); rendre(); return; }
        flash("Établissement supprimé.");
        if (window.SGS && window.SGS.recharger) window.SGS.recharger(); else rendre();
        return;
      }
      if (act === "wipe-imports") {
        if (!window.confirm("Supprimer les " + E.imports().length + " import(s) de cet établissement ?")) return;
        E.imports().slice().forEach(function (d) { E.supprimerImport(d.id); });
        flash("Imports supprimés.");
        if (window.SGS && window.SGS.recharger) window.SGS.recharger(); else rendre();
        return;
      }
      if (act === "wipe-docs") {
        if (!window.confirm("Supprimer les " + E.docs().length + " document(s) de cet établissement ?")) return;
        E.docs().slice().forEach(function (d) { E.supprimerDocument(d.id); });
        flash("Documents supprimés."); rendre(); return;
      }

      if (act === "cible") { UI.imp.cible = b.getAttribute("data-cible"); UI.imp.erreur = ""; rendre(); return; }
      if (act === "vers-apercu") { appliquerImport(); return; }
      if (act === "recommencer" || act === "nouvel-import") {
        UI.imp = { cible: UI.imp.cible, fichier: "", feuille: "", entetes: [], rows: [], mapping: {}, resultat: null, enCours: false, erreur: "" };
        flash(""); rendre(); return;
      }
      if (act === "annuler-import") {
        if (!window.confirm("Retirer les lignes apportées par cet import ?")) return;
        var supprime = E.imports().filter(function (x) { return x.id === id; })[0];
        E.supprimerImport(id);
        if (supprime && supprime.cible === "emploi") { try { sessionStorage.removeItem("sgs.imp.resultat"); } catch (e) { } window.location.reload(); return; }
        UI.imp = { cible: UI.imp.cible, fichier: "", feuille: "", entetes: [], rows: [], mapping: {}, resultat: null, enCours: false, erreur: "" };
        flash("Import retiré.");
        if (window.SGS && window.SGS.recharger) window.SGS.recharger(); else rendre();
        return;
      }

      if (act === "doc-dl" || act === "doc-open") {
        var meta = E.docs().filter(function (x) { return x.id === id; })[0];
        if (meta) telecharger(meta, act === "doc-open");
        return;
      }
      if (act === "doc-del") {
        var m2 = E.docs().filter(function (x) { return x.id === id; })[0];
        if (!m2) return;
        if (!window.confirm("Supprimer « " + m2.nom + " » ?")) return;
        E.supprimerDocument(id).then(function () {
          flash("Document supprimé.");
          if (window.SGS && window.SGS.majChrome) window.SGS.majChrome();
          rendre();
        });
        return;
      }
    });

    v.addEventListener("dragover", function (e) {
      var z = e.target.closest("#etDrop, #etDropDoc");
      if (!z) return;
      e.preventDefault(); z.classList.add("over");
    });
    v.addEventListener("dragleave", function (e) {
      var z = e.target.closest("#etDrop, #etDropDoc");
      if (z) z.classList.remove("over");
    });
    v.addEventListener("drop", function (e) {
      var z = e.target.closest("#etDrop, #etDropDoc");
      if (!z) return;
      e.preventDefault(); z.classList.remove("over");
      var files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      if (z.id === "etDropDoc") deposer(files);
      else if (files[0]) lireFichier(files[0]);
    });
  }

  function sauverReglages() {
    var v = document.getElementById("view");
    var ch = {};
    ["nom", "nomCourt", "annee", "ville", "adresse"].forEach(function (k) {
      var i = v.querySelector('[data-etab="' + k + '"]');
      if (i) ch[k] = i.value;
    });
    if (!String(ch.nom || "").trim()) { flash("Le nom de l'établissement ne peut pas être vide.", "err"); rendre(); return; }
    var p = E.enregistrer(ch);
    flash("Réglages enregistrés : " + p.nom + " · année " + p.annee + ".");
    if (window.SGS && window.SGS.majChrome) window.SGS.majChrome();
    rendre();
  }

  function lireFichier(file) {
    UI.imp.erreur = "";
    X.lireFichier(file).then(function (res) {
      UI.imp.fichier = res.nom;
      UI.imp.sheets = res.sheets.length;
      UI.imp.noms = res.sheets.map(function (s) { return s.nom; });
      UI.imp.liste = res.sheets;
      chargerFeuille(res.sheets[0]);
    }).catch(function (err) {
      UI.imp.erreur = "Fichier non lisible : " + ((err && err.message) || err) + ".";
      rendre();
    });
  }

  function choisirFeuille(nom) {
    var s = (UI.imp.liste || []).filter(function (x) { return x.nom === nom; })[0];
    if (s) chargerFeuille(s);
  }

  function chargerFeuille(feuille) {
    var rows = (feuille.rows || []).slice();
    var entetes = (rows.shift() || []).map(function (h, i) { return String(h || "").trim() || ("Colonne " + (i + 1)); });
    UI.imp.feuille = feuille.nom;
    UI.imp.entetes = entetes;
    UI.imp.rows = rows;
    UI.imp.mapping = autoMap(entetes, cible(UI.imp.cible).champs);
    UI.imp.resultat = null;
    if (!rows.length) {
      UI.imp.erreur = "La feuille « " + feuille.nom + " » ne contient qu'une ligne d'en-tête : aucune donnée à importer.";
      UI.imp.rows = []; UI.imp.entetes = [];
    } else {
      flash(rows.length + " ligne(s) lue(s) dans « " + feuille.nom + " ». Vérifiez les colonnes proposées.");
    }
    rendre();
  }

  function deposer(files) {
    var liste = Array.prototype.slice.call(files);
    var ok = 0, erreurs = [];
    (function suivant(i) {
      if (i >= liste.length) {
        if (ok) flash(ok + " document(s) déposé(s)." + (erreurs.length ? " " + erreurs.join(" ") : ""), erreurs.length ? "err" : "ok");
        else flash(erreurs.join(" ") || "Aucun fichier déposé.", "err");
        if (window.SGS && window.SGS.majChrome) window.SGS.majChrome();
        rendre();
        return;
      }
      E.ajouterDocument(liste[i]).then(function () { ok++; suivant(i + 1); },
        function (err) { erreurs.push("« " + liste[i].name + " » : " + ((err && err.message) || err) + "."); suivant(i + 1); });
    })(0);
  }

  window.ETABUI = {
    viewEtablissement: viewEtablissement,
    viewImport: viewImport,
    viewDocuments: viewDocuments,
    brancher: brancher
  };

  if (document.readyState !== "loading") brancher();
  else document.addEventListener("DOMContentLoaded", brancher);
})();
