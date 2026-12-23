/* ===========================================================================
   SGS ASRI — gestion de la scolarité Établissement de formation professionnelle 2026/2027 — interface
   Application autonome : aucune requête réseau, aucune bibliothèque externe.
   Aucune donnée n'est livrée avec l'application : l'établissement se crée au
   premier lancement, puis se remplit par les fichiers importés.
   =========================================================================== */
(function () {
  "use strict";

  /* Aucun jeu de données n'est fourni : sans fichier, l'application démarre
     vide et attend les imports de l'établissement. */
  var DB = window.DB || { personnes: [], candidatures: [], abandons: [], laureats: [],
    internat: [], internatMensuel: [], doublons: [], controle: [], meta: {} };

  var P = DB.personnes || [];        // personnes de l'année (stagiaires admis + Bac Pro)
  var C = DB.candidatures || [];     // candidatures non admises (DONNEES)
  var S = DB.abandons || [];         // sortants / abandons
  var L = DB.laureats || [];         // lauréats 2021-2025 (nominatif)
  var META = DB.meta || {};
  var EFF = META.effectifs || {};

  /* ---- établissement ouvert et données importées (etab.js) ---- */
  function majEffectifs() {
    if (!window.ETAB) return;
    var base = META.effectifs || {};
    var demo = ETAB.profil().demo;
    if (demo && P.length === (DB.personnes || []).length) {
      /* aucun import dans la démonstration : on garde les chiffres du classeur */
      EFF = { stagiaires: base.stagiaires || 0, bacpro: base.bacpro || 0, internes: base.internes || 0 };
      return;
    }
    EFF = {
      stagiaires: P.filter(function (p) { return p.type !== "Bac Pro"; }).length,
      bacpro: P.filter(function (p) { return p.type === "Bac Pro"; }).length,
      internes: P.filter(function (p) { return p.internat && norm(p.internat) !== "non"; }).length
    };
  }
  /* Le profil de démonstration garde le jeu de données fourni avec
     l'application ; un établissement créé par l'utilisateur démarre vide et ne
     contient que ce qui a été importé chez lui. */
  function chargerDonnees() {
    var demo = !window.ETAB || ETAB.profil().demo;
    P = demo ? (DB.personnes || []) : [];
    C = demo ? (DB.candidatures || []) : [];
    S = demo ? (DB.abandons || []) : [];
    L = demo ? (DB.laureats || []) : [];
    if (window.ETAB) {
      try { P = P.concat(ETAB.personnesImportees()); } catch (e) { }
    }
    majEffectifs();
  }
  if (window.ETAB) { try { ETAB.init(DB); } catch (e) { } }
  chargerDonnees();

  /* ---- accès local : comptes, thème, photos et corrections (auth.js) ---- */
  var AUTH = window.Auth || null;
  var MOI = AUTH ? AUTH.session() : null;
  if (AUTH) {
    try { AUTH.appliquerSurcharges(P); } catch (e) { }
    P.forEach(function (p) { p._cle = AUTH.cle(p); });
  }
  function admin() { return !!(MOI && MOI.role === "admin"); }

  /* ---------------------------------------------------------------- outils */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return Number(n || 0).toLocaleString("fr-FR"); }
  function pct(v, t) { return t ? (v / t * 100).toFixed(1).replace(".", ",") + " %" : "0 %"; }
  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\s+/g, " ").trim();
  }
  function compact(s) { return norm(s).replace(/[^\p{L}\p{N}]/gu, ""); }
  function hasArabic(s) { return /[\u0600-\u06FF]/.test(String(s || "")); }
  function nameHtml(s) { return hasArabic(s) ? '<span class="ar">' + esc(s) + "</span>" : esc(s); }
  function num(v) { var f = parseFloat(String(v == null ? "" : v).replace(",", ".").replace(/\s/g, "")); return isNaN(f) ? null : f; }
  function get(row) {
    for (var i = 1; i < arguments.length; i++) {
      var k = arguments[i];
      if (row[k] != null && String(row[k]).trim() !== "") return row[k];
    }
    return "";
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments, x = this; clearTimeout(t); t = setTimeout(function () { fn.apply(x, a); }, ms || 140); }; }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; }

  /* ------------------------------------------------------------- les fiches */
  var uid = 0;
  function rec(o) { o.uid = "r" + (uid++); return o; }

  var REC = [], TOTAL_REC = 0;
  function construireREC() {
  REC = [];
  P.forEach(function (p, pi) {
    REC.push(rec({
      pidx: pi, scope: "Stagiaire", nom: p.nom, prenom: p.prenom, nomAr: p.nomAr, prenomAr: p.prenomAr,
      cin: p.cin, massar: p.massar, email: p.email, tel: p.tel, telTuteur: p.telTuteur,
      genre: p.genre, filiere: p.filiere, groupe: p.groupe, annee: p.annee, promo: "",
      type: p.type, cursus: p.cursus, internat: p.internat, chambre: p.chambre,
      naissance: p.naissance, villeNaissance: p.villeNaissance, villeResidence: p.villeResidence,
      adresse: p.adresse, nationalite: p.nationalite, moyenne: p.moyenne, noteEntretien: p.noteEntretien,
      serie: p.serie, lycee: p.lycee, province: p.province, academie: p.academie,
      statutSource: p.statutSource, paiement2A: p.paiement2A, bourse: p.bourse, langues: p.langues,
      doublon: p.doublon, conflit: p.conflit, source: p.source, ligne: p.ligneSource
    }));
  });
  C.forEach(function (c) {
    REC.push(rec({
      scope: "Candidat", nom: c.nom, prenom: c.prenom, nomAr: c.nomAr, prenomAr: c.prenomAr,
      cin: c.cin, massar: c.massar, email: c.email, tel: c.tel, telTuteur: c.telTuteur,
      genre: c.genre, filiere: c.filiere, groupe: c.groupe, annee: "", promo: "",
      type: c.type, cursus: "", internat: "", chambre: "",
      naissance: c.naissance, villeNaissance: c.villeNaissance, villeResidence: c.villeResidence,
      adresse: c.adresse, nationalite: c.nationalite, moyenne: c.moyenne, noteEntretien: c.noteEntretien,
      serie: c.serie, lycee: c.lycee, province: c.province, academie: c.academie,
      statutSource: c.statutSource, statut: c.statut, observation: c.observation,
      decision: c.decision, doublon: c.doublon, conflit: c.conflit, source: c.source, ligne: c.ligneSource
    }));
  });
  S.forEach(function (s) {
    REC.push(rec({
      scope: "Sortant", nom: get(s, "Nom"), prenom: get(s, "Prénom"),
      nomAr: get(s, "لإسم العائلي"), prenomAr: get(s, "الإسم الشخصي"),
      cin: get(s, "CIN"), massar: get(s, "Code Massar"), email: get(s, "E-Mail"),
      tel: get(s, "Numéro de téléphone"), telTuteur: get(s, "Téléphone du tuteur légal"),
      genre: get(s, "Genre"), filiere: get(s, "Choix de filière 1"),
      groupe: get(s, "2A - Groupe 2A 26/27"), annee: "", promo: "",
      type: get(s, "TYPE"), cursus: "", internat: "", chambre: "",
      naissance: get(s, "Date de naissance"), villeNaissance: get(s, "Ville Naissance"),
      villeResidence: get(s, "Ville de Résidence"), adresse: get(s, "Adresse"),
      nationalite: get(s, "Nationalité"), moyenne: get(s, "Moyenne"),
      statut: get(s, "STATUT"), motif: get(s, "MOTIF"), statutSource: get(s, "Statut"),
      source: get(s, "SOURCE"), ligne: get(s, "LIGNE_SOURCE")
    }));
  });
  L.forEach(function (l) {
    REC.push(rec({
      scope: "Lauréat", nom: l.nom, prenom: l.prenom, nomAr: "", prenomAr: "",
      cin: l.cin, massar: l.massar, email: l.email, tel: l.tel, telTuteur: "",
      genre: l.genre, filiere: l.filiere, groupe: "", annee: "", promo: l.promo,
      type: l.type, cursus: "", internat: "", chambre: "",
      naissance: "", villeNaissance: l.villeNaissance, villeResidence: "",
      adresse: "", nationalite: "", cycle: l.cycle,
      source: "LAUREATS", ligne: ""
    }));
  });

  TOTAL_REC = REC.length;

  REC.forEach(function (r) {
    var all = [r.nom, r.prenom, r.nomAr, r.prenomAr, r.cin, r.massar, r.tel, r.telTuteur,
      r.email, r.groupe, r.filiere, r.villeNaissance, r.promo].join(" ");
    r._h = {
      all: norm(all),
      nom: norm(r.nom), prenom: norm(r.prenom), nomar: norm((r.nomAr || "") + " " + (r.prenomAr || "")),
      cin: norm(r.cin), massar: norm(r.massar),
      tel: norm((r.tel || "") + " " + (r.telTuteur || "")),
      email: norm(r.email), groupe: norm(r.groupe), filiere: norm(r.filiere)
    };
    r._c = compact(all);
    r._nomComplet = [r.nom, r.prenom].filter(Boolean).join(" ").trim();
  });
  }
  construireREC();

  /* ---------------------------------------------------------------- thème */
  /* Couleurs et libellés courts : aucune filière n'est connue d'avance,
     la palette suit l'ordre des filières de l'établissement. */
  var PALETTE = ["#35d9a4", "#45b8f5", "#a78bfa", "#f2b544", "#f2716f", "#6fd6c8", "#c9a227"];
  function filColor(f) {
    var list = (window.ETAB ? ETAB.filieresEffectives() : []).map(function (x) { return x.libelle; });
    var i = list.indexOf(f);
    if (i < 0) {
      var c = String(f || "");
      var m = c.match(/\(([^)]+)\)/);
      if (m) {
        var code = m[1].toUpperCase();
        var j = (window.ETAB ? ETAB.filieresEffectives() : []).map(function (x) { return x.code; }).indexOf(code);
        if (j >= 0) i = j;
      }
    }
    if (i < 0) return "#7c8ea3";
    return PALETTE[i % PALETTE.length];
  }
  function shortFil(f) {
    if (!f) return "—";
    var m = String(f).match(/\(([^)]+)\)/);
    if (m) return m[1];
    var t = String(f).trim();
    if (t.length <= 8) return t;
    return t.split(/[\s\-']+/).filter(Boolean).map(function (w) { return w.charAt(0); })
      .join("").toUpperCase().slice(0, 5);
  }
  function scopeTag(s) {
    var c = { Stagiaire: "green", Candidat: "blue", Sortant: "red", Lauréat: "violet" }[s] || "";
    return '<span class="tag ' + c + '">' + esc(s) + "</span>";
  }

  /* ------------------------------------------------------------- navigation */
  var ICONS = {
    grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5S14.7 16.4 15.5 20"/><path d="M17 5.5a3 3 0 0 1 0 5.6"/><path d="M18.5 20c-.3-1.7-.8-3.2-1.7-4.4 2.6.2 4.3 1.9 4.7 4.4"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    cap: '<path d="M2 8l10-4 10 4-10 4z"/><path d="M6 10v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>',
    medal: '<circle cx="12" cy="14" r="5"/><path d="M9 9L7 3h10l-2 6"/>',
    door: '<path d="M14 3H6v18h8"/><path d="M14 12h7"/><path d="M18 9l3 3-3 3"/>',
    bed: '<path d="M3 18V8"/><path d="M3 12h13a4 4 0 0 1 4 4v2"/><path d="M7 12V9h5v3"/><path d="M3 18h18"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 7.8-8 9-4.5-1.2-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[k] || "") + "</svg>"; }

  var NAV = [
    { group: "Pilotage", items: [
      { id: "dashboard", label: "Tableau de bord", icon: "grid" },
      { id: "recherche", label: "Recherche", icon: "search", count: fmt(TOTAL_REC) }
    ] },
    { group: "Personnes", items: [
      { id: "effectifs", label: "Effectifs 2026/2027", icon: "users", count: fmt(P.length) },
      { id: "groupes", label: "Groupes", icon: "grid", count: String(Object.keys(P.reduce(function (a, p) { if (p.groupe) a[p.groupe] = 1; return a; }, {})).length) },
      { id: "admis", label: "Stagiaires admis", icon: "list", count: fmt(EFF.stagiaires || 0) },
      { id: "bacpro", label: "Bac Pro", icon: "cap", count: fmt(EFF.bacpro || 0) },
      { id: "sortants", label: "Sortants", icon: "door", count: fmt(S.length) },
      { id: "laureats", label: "Lauréats", icon: "medal", count: fmt(L.length) }
    ] },
    { group: "Vie scolaire", items: [
      { id: "internat", label: "Internat", icon: "bed", count: fmt(EFF.internes || 0) },
      { id: "internes", label: "Liste des internes", icon: "list" },
      { id: "absences", label: "Feuille d'absence", icon: "calendar" },
      { id: "tauxabs", label: "Absences — taux", icon: "shield", count: ((window.ABSENCES_DATA || {}).groupes ? Object.keys(window.ABSENCES_DATA.groupes).length : 0) || "" },
      { id: "sante", label: "Santé scolaire", icon: "shield" },
      { id: "stage", label: "Stage", icon: "door" },
      { id: "emploi", label: "Emploi du temps", icon: "calendar", count: String(((window.EDT_DATA || {}).semaines || []).length) },
      { id: "programme", label: "Programme de formation", icon: "cap" },
      { id: "certificats", label: "Certificats & attestations", icon: "cap" },
      { id: "actualites", label: "Actualités & vie scolaire", icon: "grid" }
    ] },
    { group: "Qualité de la base", items: [
      { id: "doublons", label: "Doublons", icon: "copy", count: fmt((DB.doublons || []).length / 2) },
      { id: "controle", label: "Contrôle", icon: "shield", count: fmt((DB.controle || []).length) }
    ] },
    { group: "Administration", items: [
      { id: "etablissement", label: "Réglages & établissements", icon: "shield" },
      { id: "import", label: "Import Excel", icon: "list" },
      { id: "documents", label: "Documents", icon: "copy" }
    ] },
    { group: "Compte", items: [
      { id: "plan2030", label: "Plan 2030", icon: "leaf" },
      { id: "utilisateurs", label: "Utilisateurs & accès", icon: "shield" }
    ] }
  ];

  /* compteurs de la barre latérale : recalculés à chaque rendu, les imports
     et les réglages pouvant changer le nombre de fiches et de groupes. */
  function navCount(id, defaut) {
    switch (id) {
      case "recherche": return fmt(TOTAL_REC);
      case "effectifs": return fmt(P.length);
      case "groupes": return String(Object.keys(P.reduce(function (a, p) { if (p.groupe) a[p.groupe] = 1; return a; }, {})).length);
      case "admis": return fmt(EFF.stagiaires || 0);
      case "bacpro": return fmt(EFF.bacpro || 0);
      case "internat": return fmt(EFF.internes || 0);
      case "tauxabs": return (window.ABSENCES && ABSENCES.source) ? String(Object.keys(ABSENCES.source().groupes || {}).length || "") : (defaut || "");
      case "sortants": return fmt(S.length);
      case "laureats": return fmt(L.length);
      default: return defaut || "";
    }
  }
  function anneeScolaire() { return (window.ETAB && ETAB.annee()) || "2026/2027"; }

  function renderNav() {
    $("#nav").innerHTML = NAV.filter(function (g) { return g.group !== "Compte" || admin(); }).map(function (g) {
      return '<div class="nav-group"><p>' + esc(g.group) + "</p>" + g.items.map(function (it) {
        var c = navCount(it.id, it.count);
        return '<a href="#' + it.id + '" data-view="' + it.id + '">' + icon(it.icon) +
          "<span>" + esc(String(it.label).replace(/2026\/2027/g, anneeScolaire())) + "</span>" +
          (c ? '<span class="count">' + c + "</span>" : "") + "</a>";
      }).join("") + "</div>";
    }).join("");
  }

  /* ------------------------------------------------------------------ état */
  var state = {
    view: "dashboard",
    q: "", field: "all",
    f: { scope: "", filiere: "", annee: "", groupe: "", sexe: "", internat: "" },
    page: 1, pageSize: 40,
    tq: "", tf: { filiere: "", annee: "", groupe: "", sexe: "", internat: "", promo: "" },
    sort: { key: "", dir: 1 },
    lpage: 1
  };

  var TITLES = {
    dashboard: ["Tableau de bord", "Effectifs 2026/2027 de l'établissement, calculés à partir des données de l'application."],
    recherche: ["Recherche d'un stagiaire", "Nom, nom en arabe, CIN, code Massar, téléphone, e-mail, groupe ou filière."],
    groupes: ["Groupes", "Les groupes de l'année, avec export Word et PDF de chaque liste."],
    groupe: ["Groupe", "Liste du groupe, export Word et PDF."],
    effectifs: ["Effectifs 2026/2027", "Les " + fmt(P.length) + " personnes de l'année : stagiaires admis et élèves de Bac Pro."],
    admis: ["Stagiaires admis", "Stagiaires inscrits en 2026/2027, hors élèves de Bac Pro et hors sortants."],
    bacpro: ["Bac Pro — Lycée Al Manar", "Élèves qui suivent uniquement les matières professionnelles dans l'établissement."],
    sortants: ["Sortants", "Abandons et départs signalés, exclus des effectifs."],
    laureats: ["Lauréats 2021-2025", "Base nominative des diplômés."],
    internat: ["Internat", "Internes reconnus dans la base et présence mois par mois."],
    absences: ["Feuille d'absence hebdomadaire", "Une page A4 par groupe et par semaine, export Word et PDF."],
    tauxabs: ["Absences — taux par groupe", "Heures d'absence non justifiée, taux par groupe, par filière et par année, et détail par stagiaire."],
    internes: ["Liste des internes", "Internes par groupe, export Word et PDF."],
    sante: ["Santé scolaire", "Registre des visites tenu à la main, export Word et PDF."],
    stage: ["Stage — avancement et registre", "Jauges par groupe, entreprises et villes, registre détaillé, export Word et PDF."],
    emploi: ["Emploi du temps", "Vue générale de la semaine, tableau par groupe, recherche par module, groupe ou formateur."],
    programme: ["Programme de formation", "Modules et durées par filière et par année, croisés avec les groupes de l'emploi du temps, export Word et PDF."],
    certificats: ["Certificats & attestations", "Attestation de scolarité d'après le modèle de l'établissement, Word et PDF."],
    actualites: ["Actualités et vie scolaire", "Publications internes saisies à la main."],
    doublons: ["Doublons", "Personnes présentes dans deux fichiers sources."],
    plan2030: ["Plan 2030", "Bilan carbone et objectifs de réduction : les champs restent vides tant que les chiffres réels ne sont pas saisis."],
    utilisateurs: ["Utilisateurs & accès", "Comptes de ce poste, photo de profil, thème clair ou sombre. Tout reste en local."],
    controle: ["Contrôle de la fusion", "Ce que la fusion garantit, et ce qu'elle ne garantit pas."],
    etablissement: ["Établissement & réglages", "Nom, année scolaire, filières et groupes de l'établissement ouvert. Chaque établissement a ses propres données."],
    import: ["Import Excel", "Importer les fichiers de l'établissement (absences, stagiaires, groupes), avec correspondance des colonnes et aperçu."],
    documents: ["Documents", "Emplois du temps, listes imprimées et maquettes déposés en Word, PDF ou image : conservés, consultables, téléchargeables."]
  };

  function setHeader() {
    var t = TITLES[state.view] || ["", ""];
    if (state.view === "groupe" && state.group) {
      var rows = groupRows(state.group);
      t = ["Groupe " + state.group, (rows[0] ? rows[0].filiere + " · " + rows[0].annee + " année · " : "") + rows.length + " personnes"];
    }
    $("#pageTitle").textContent = String(t[0]).replace(/2026\/2027/g, anneeScolaire());
    $("#pageSub").textContent = String(t[1]).replace(/2026\/2027/g, anneeScolaire());
    $$("#nav a").forEach(function (a) { a.classList.toggle("active", a.dataset.view === state.view); });
    $("#topRight").innerHTML = META.dateClasseur
      ? '<span class="badge"><span class="dot"></span>Données du <b>' + esc(dateCourte(META.dateClasseur)) + "</b></span>" +
        '<span class="badge">Extraction du <b>' + esc(dateCourte(META.genereLe)) + "</b></span>" +
        '<span class="badge">' + fmt(TOTAL_REC) + " fiches</span>"
      : '<span class="badge"><span class="dot"></span>Données locales</span>' +
        '<span class="badge">' + fmt(TOTAL_REC) + " fiche" + (TOTAL_REC > 1 ? "s" : "") + "</span>";
  }

  /* ------------------------------------------------------------ graphiques */
  function donut(items, total, centerLabel) {
    var R = 68, Cx = 84, Cy = 84, CIRC = 2 * Math.PI * R, off = 0;
    var segs = items.map(function (it) {
      var frac = total ? it.value / total : 0, len = frac * CIRC;
      var s = '<circle class="seg" cx="' + Cx + '" cy="' + Cy + '" r="' + R + '" stroke="' + it.color +
        '" stroke-dasharray="' + len.toFixed(2) + " " + (CIRC - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"/>';
      off += len;
      return s;
    }).join("");
    return '<svg class="donut" viewBox="0 0 168 168" role="img">' +
      '<circle cx="' + Cx + '" cy="' + Cy + '" r="' + R + '" stroke="rgba(255,255,255,.055)"/>' + segs +
      '<text x="' + Cx + '" y="80" text-anchor="middle" fill="#e8eff7" font-family="Quicksand" font-weight="700" font-size="27">' + fmt(total) + "</text>" +
      '<text x="' + Cx + '" y="99" text-anchor="middle" fill="#7f92a8" font-size="9.5" letter-spacing="1.6">' + esc(centerLabel || "TOTAL") + "</text></svg>";
  }

  function legend(items, total) {
    return '<div class="legend">' + items.map(function (it) {
      return '<div class="li"><span class="sw" style="background:' + it.color + '"></span>' + esc(it.label) +
        " <b>" + fmt(it.value) + '</b><span class="pct">' + pct(it.value, total) + "</span></div>";
    }).join("") + "</div>";
  }

  function bars(items, total, cls) {
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    return '<div class="bars">' + items.map(function (it) {
      var w = Math.max(1.5, it.value / max * 100);
      return '<div class="bar-row"><div><div class="bar-label">' + esc(it.label) + '</div>' +
        '<div class="bar-track"><div class="bar-fill ' + (it.cls || cls || "") + '" style="width:' + w.toFixed(1) + '%"></div></div></div>' +
        '<div class="bar-value">' + fmt(it.value) + (total ? "<small>" + pct(it.value, total) + "</small>" : "") + "</div></div>";
    }).join("") + "</div>";
  }

  function lineChart(points, labels, opts) {
    opts = opts || {};
    var W = 640, H = 190, padL = 38, padR = 26, padT = 16, padB = 26;
    var max = Math.max.apply(null, points.filter(function (p) { return p != null; }));
    max = Math.ceil(max / 50) * 50;
    var iw = W - padL - padR, ih = H - padT - padB;
    var step = iw / Math.max(1, points.length - 1);
    function X(i) { return padL + i * step; }
    function Y(v) { return padT + ih - (v / max) * ih; }
    var grid = "", k;
    for (k = 0; k <= 4; k++) {
      var gv = max * k / 4, gy = Y(gv);
      grid += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="rgba(255,255,255,.05)"/>' +
        '<text x="' + (padL - 8) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" fill="#5f7288" font-size="9.5">' + fmt(Math.round(gv)) + "</text>";
    }
    var pts = [], area = "";
    points.forEach(function (v, i) { if (v != null) pts.push([X(i), Y(v)]); });
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    if (pts.length) area = d + " L" + pts[pts.length - 1][0].toFixed(1) + " " + (padT + ih) + " L" + pts[0][0].toFixed(1) + " " + (padT + ih) + " Z";
    var dots = pts.map(function (p, i) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" fill="#0b1119" stroke="' + (opts.color || "#35d9a4") + '" stroke-width="2"/>' +
        '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 10).toFixed(1) + '" text-anchor="middle" fill="#93a5b9" font-size="9.5">' + fmt(points[i]) + "</text>";
    }).join("");
    var xl = labels.map(function (lb, i) {
      var anchor = i === 0 ? "start" : (i === labels.length - 1 ? "end" : "middle");
      return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '" fill="#5f7288" font-size="9.5">' + esc(lb) + "</text>";
    }).join("");
    return '<svg viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img">' +
      '<defs><linearGradient id="lg' + (opts.id || "") + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + (opts.color || "#35d9a4") + '" stop-opacity=".22"/>' +
      '<stop offset="100%" stop-color="' + (opts.color || "#35d9a4") + '" stop-opacity="0"/></linearGradient></defs>' +
      grid + (area ? '<path d="' + area + '" fill="url(#lg' + (opts.id || "") + ')"/>' : "") +
      '<path d="' + d + '" fill="none" stroke="' + (opts.color || "#35d9a4") + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + xl + "</svg>";
  }

  /* -------------------------------------------------------------- dashboard */
  function countBy(rows, fn) {
    var m = {}, order = [];
    rows.forEach(function (r) {
      var k = fn(r) || "—";
      if (!(k in m)) { m[k] = 0; order.push(k); }
      m[k]++;
    });
    return order.map(function (k) { return { label: k, value: m[k] }; });
  }
  function sortDesc(a) { return a.slice().sort(function (x, y) { return y.value - x.value; }); }

  function viewDashboard() {
    var n = P.length;
    var filles = P.filter(function (p) { return /^f/i.test(p.genre); }).length;
    var garcons = n - filles;
    var internes = P.filter(function (p) { return /^i/i.test(p.internat); }).length;

    var fil = sortDesc(countBy(P, function (p) { return p.filiere; }));
    var grp = sortDesc(countBy(P, function (p) { return p.groupe; }));
    var annees = ["1re", "2e"].map(function (a) {
      var rows = P.filter(function (p) { return (p.annee || "").indexOf(a) === 0; });
      return {
        label: a + " année", value: rows.length,
        filles: rows.filter(function (p) { return /^f/i.test(p.genre); }).length
      };
    });

    var evo = (DB.evolution || []).filter(function (e) { return /^\d{4}\//.test(e.annee); });
    var evoPts = evo.map(function (e) { return num(e.total); });
    var evoLab = evo.map(function (e) { var p = e.annee.split("/"); return p.length === 2 ? p[0].slice(2) + "/" + p[1].slice(2) : e.annee; });

    var promo = countBy(L, function (l) { return l.promo; }).sort(function (a, b) { return a.label.localeCompare(b.label); });
    var promo2026 = null;
    (DB.evolution || []).forEach(function (e) { if (e.annee === "2025/2026") promo2026 = num(e.laureats); });

    var reg = (DB.regions || []).map(function (r) { return { label: r.region, value: num(r.effectif) || 0 }; })
      .filter(function (r) { return r.value > 0; });
    var regTotal = reg.reduce(function (s, r) { return s + r.value; }, 0);

    var demo = !window.ETAB || ETAB.profil().demo;
    var kpis = [
      { label: "Effectif 2026/2027", value: fmt(n), sub: (EFF.stagiaires || 0) + " stagiaires + " + (EFF.bacpro || 0) + " Bac Pro", cls: "green" },
      { label: "Stagiaires admis", value: fmt(EFF.stagiaires || 0), sub: "inscrits cette année", cls: "" },
      { label: "Élèves de Bac Pro", value: fmt(EFF.bacpro || 0), sub: demo ? "Lycée Al Manar" : "matières professionnelles", cls: "warn" },
      { label: "Filles", value: fmt(filles), sub: pct(filles, n) + " de l'effectif", cls: "" },
      { label: "Internes", value: fmt(internes), sub: pct(internes, n) + " de l'effectif", cls: "violet" },
      { label: "Lauréats" + (PROMOS.length ? " " + String(PROMOS[0]) + "-2026" : ""), value: fmt(L.length + (L.length ? (promo2026 || 0) : 0)), sub: fmt(L.length) + " fiches nominatives", cls: "green" }
    ];

    var html = '<div class="grid kpis">' + kpis.map(function (k) {
      return '<div class="card kpi ' + k.cls + '"><div class="label">' + esc(k.label) + '</div>' +
        '<div class="value">' + k.value + '</div><div class="sub">' + esc(k.sub) + "</div></div>";
    }).join("") + "</div>";

    html += '<div class="dash">';

    /* genre */
    html += '<div class="card span-4"><div class="card-head"><h3>Répartition par genre</h3><span class="hint">' + fmt(n) + " personnes</span></div>" +
      '<div class="donut-wrap">' + donut([{ label: "Filles", value: filles, color: "#a78bfa" }, { label: "Garçons", value: garcons, color: "#45b8f5" }], n, "EFFECTIF") +
      legend([{ label: "Filles", value: filles, color: "#a78bfa" }, { label: "Garçons", value: garcons, color: "#45b8f5" }], n) + "</div></div>";

    /* filières */
    html += '<div class="card span-4"><div class="card-head"><h3>Effectif par filière</h3><span class="hint">' + fmt(n) + " personnes</span></div>" +
      bars(fil.map(function (f) {
        return { label: shortFil(f.label) + " · " + f.label.replace(/\s*\(.*\)/, "").replace("Bac Pro", "Lycée Al Manar"), value: f.value };
      }), n) + "</div>";

    /* années */
    var annRows = annees.map(function (a) {
      return '<div class="bar-row"><div><div class="bar-label">' + esc(a.label) + '</div>' +
        '<div class="bar-track"><div class="bar-fill alt" style="width:' + (a.value / n * 100).toFixed(1) + '%"></div></div></div>' +
        '<div class="bar-value">' + fmt(a.value) + "<small>" + pct(a.value, n) + "</small></div></div>";
    }).join("");
    html += '<div class="card span-4"><div class="card-head"><h3>Par année d\'études</h3><span class="hint">Bac Pro inclus</span></div>' +
      '<div class="bars">' + annRows + "</div>" +
      '<div class="stat-row" style="margin-top:16px;grid-template-columns:repeat(3,1fr)">' +
      '<div class="stat"><div class="l">Filles 1re</div><div class="v">' + fmt(annees[0].filles) + "</div></div>" +
      '<div class="stat"><div class="l">Filles 2e</div><div class="v">' + fmt(annees[1].filles) + "</div></div>" +
      '<div class="stat"><div class="l">Groupes</div><div class="v">' + grp.length + "</div></div></div></div>";

    /* groupes */
    var half = Math.ceil(grp.length / 2);
    html += '<div class="card span-7"><div class="card-head"><h3>Effectif par groupe</h3><span class="hint">' + grp.length + " groupes · " + fmt(n) + " personnes</span></div>" +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">' +
      bars(grp.slice(0, half)) + bars(grp.slice(half), 0, "alt") + "</div></div>";

    /* internat */
    var chambres = sortDesc(countBy(DB.internat || [], function (r) { return get(r, "Chambre"); })).slice(0, 6);
    if (!demo) {
      html += '<div class="card span-5"><div class="card-head"><h3>Internat et externat</h3><span class="hint">import</span></div>' +
        '<div class="donut-wrap">' + donut([{ label: "Internes", value: internes, color: "#35d9a4" }, { label: "Externes", value: n - internes, color: "#2b3b4b" }], n, "EFFECTIF") +
        legend([{ label: "Internes", value: internes, color: "#35d9a4" }, { label: "Externes", value: n - internes, color: "#2b3b4b" }], n) + "</div>" +
        '<p class="dim" style="font-size:11.5px;margin:12px 0 8px">Aucune liste d\'internat importée pour cet établissement : ' +
        "les internes sont comptés d'après la colonne « Internat » du fichier des stagiaires.</p></div>";
    } else {
    html += '<div class="card span-5"><div class="card-head"><h3>Internat et externat</h3><span class="hint">jeu de démonstration</span></div>' +
      '<div class="donut-wrap">' + donut([{ label: "Internes", value: internes, color: "#35d9a4" }, { label: "Externes", value: n - internes, color: "#2b3b4b" }], n, "EFFECTIF") +
      legend([{ label: "Internes", value: internes, color: "#35d9a4" }, { label: "Externes", value: n - internes, color: "#2b3b4b" }], n) + "</div>" +
      '<div class="stat-row" style="margin-top:14px">' +
      '<div class="stat"><div class="l">Internes filles</div><div class="v">' + fmt(P.filter(function (p) { return /^i/i.test(p.internat) && /^f/i.test(p.genre); }).length) + '</div></div>' +
      '<div class="stat"><div class="l">Internes garçons</div><div class="v">' + fmt(P.filter(function (p) { return /^i/i.test(p.internat) && /^m/i.test(p.genre); }).length) + '</div></div></div>' +
      '<p class="dim" style="font-size:11.5px;margin:12px 0 8px">' + fmt((DB.internat || []).length) + " lignes dans la base internat, " + fmt(internes) + " internes reconnus.</p>" +
      bars(chambres, 0) + "</div>";
    }

    /* évolution */
    if (demo) {
      html += '<div class="card span-7"><div class="card-head"><h3>Évolution des effectifs 2019-2026</h3><span class="hint">autre périmètre, ne se cumule pas avec 2026/2027</span></div>' +
        lineChart(evoPts, evoLab, { color: "#45b8f5", id: "evo" }) + "</div>";
    }

    /* lauréats */
    var promItems = promo.map(function (p) { return { label: p.label, value: p.value }; });
    if (demo) html += '<div class="card span-5"><div class="card-head"><h3>Lauréats par promotion</h3><span class="hint">2021-2025 nominatifs</span></div>' +
      bars(promItems, 0, "alt") +
      (promo2026 ? '<p class="dim" style="font-size:11.5px;margin:12px 0 0">2026 : <b style="color:var(--muted)">' + fmt(promo2026) + "</b> diplômés, sans détail nominatif dans le classeur.</p>" : "") +
      "</div>";

    /* régions */
    if (demo) html += '<div class="card span-12"><div class="card-head"><h3>Lieu de naissance par région</h3><span class="hint">' +
      fmt(regTotal) + " personnes nées au Maroc sur " + fmt(n) + "</span></div>" +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 34px">' + bars(reg.slice(0, 6)) + bars(reg.slice(6), 0, "alt") + "</div>" +
      '<p class="dim" style="font-size:11.5px;margin:14px 0 0">Découpage par région administrative à partir de la colonne « Ville Naissance ». Cas particuliers (naissances hors Maroc, Bac Pro non renseigné) détaillés dans l\'onglet Contrôle.</p></div>';

    html += "</div>";

    /* note de périmètre */
    html += '<div class="note" style="margin-top:16px">' + icon("shield") +
      "<div><b>Périmètre des chiffres.</b> Les " + fmt(n) + " personnes de 2026/2027 sont les " + fmt(EFF.stagiaires || 0) + " stagiaires admis et les " + fmt(EFF.bacpro || 0) + " élèves de Bac Pro. Les " + fmt(S.length) + " sortants et les " + fmt(C.length) + " candidats non admis ne sont pas comptés dans les effectifs. Les " + fmt(L.length) + " lauréats des promotions précédentes et l'historique 2019-2026 sont un autre périmètre : ils ne s'additionnent pas aux " + fmt(n) + ".</div></div>";

    return html;
  }

  /* ---------------------------------------------------------------- filtres */
  function options(values) {
    return values.map(function (v) { return '<option value="' + esc(v) + '">' + esc(v) + "</option>"; }).join("");
  }
  function uniq(rows, fn) {
    var s = {};
    rows.forEach(function (r) { var v = fn(r); if (v) s[v] = 1; });
    return Object.keys(s).sort(function (a, b) { return a.localeCompare(b, "fr"); });
  }

  var FILIERES = uniq(REC, function (r) { return r.filiere; });
  var GROUPES = uniq(P, function (p) { return p.groupe; });
  var ANNEES = ["1re", "2e"];
  var PROMOS = uniq(L, function (l) { return l.promo; });

  function match(r, q, field) {
    if (!q) return true;
    var nq = norm(q), cq = compact(q);
    if (field === "all") {
      if (r._h.all.indexOf(nq) >= 0) return true;
      return cq.length >= 2 && r._c.indexOf(cq) >= 0;
    }
    var h = r._h[field] || "";
    if (h.indexOf(nq) >= 0) return true;
    return cq.length >= 2 && compact(h).indexOf(cq) >= 0;
  }

  function passFilters(r, f) {
    if (f.scope && r.scope !== f.scope) return false;
    if (f.filiere && r.filiere !== f.filiere) return false;
    if (f.annee) {
      if (/^\d{4}$/.test(f.annee)) { if (String(r.promo) !== f.annee) return false; }
      else if ((r.annee || "") !== f.annee) return false;
    }
    if (f.groupe && r.groupe !== f.groupe) return false;
    if (f.sexe && (r.genre || "").charAt(0).toLowerCase() !== f.sexe.charAt(0).toLowerCase()) return false;
    if (f.internat && (r.internat || "").charAt(0).toLowerCase() !== f.internat.charAt(0).toLowerCase()) return false;
    return true;
  }

  function filterBar(f, opts) {
    opts = opts || {};
    var h = '<div class="toolbar">';
    if (!opts.noScope) {
      h += '<select data-f="scope"><option value="">Tous les périmètres</option>' +
        optSel(["Stagiaire", "Candidat", "Sortant", "Lauréat"], f.scope) + "</select>";
    }
    h += '<select data-f="filiere"><option value="">Toutes les filières</option>' + optSel(FILIERES, f.filiere) + "</select>";
    h += '<select data-f="annee"><option value="">Toutes les années</option>' +
      ANNEES.map(function (a) { return '<option value="' + a + '"' + (f.annee === a ? " selected" : "") + ">" + a + " année</option>"; }).join("") +
      PROMOS.map(function (p) { return '<option value="' + esc(p) + '"' + (f.annee === p ? " selected" : "") + ">Promo " + esc(p) + "</option>"; }).join("") + "</select>";
    h += '<select data-f="groupe"><option value="">Tous les groupes</option>' + optSel(GROUPES, f.groupe) + "</select>";
    h += '<select data-f="sexe"><option value="">Les deux sexes</option>' + optSel(["Féminin", "Masculin"], f.sexe) + "</select>";
    h += '<select data-f="internat"><option value="">Internat et externat</option>' + optSel(["Interne", "Externe"], f.internat) + "</select>";
    h += '<span class="spacer"></span><button class="btn" data-reset="1">Réinitialiser</button></div>';
    return h;
  }

  /* --------------------------------------------------------------- tableau */
  function tableHead(cols, sort) {
    return "<thead><tr>" + cols.map(function (c) {
      var cls = (c.cls || "") + (sort && sort.key === c.key ? " sorted" : "");
      return '<th class="' + cls.trim() + '" data-sort="' + esc(c.key) + '">' + esc(c.label) +
        (sort && sort.key === c.key ? (sort.dir > 0 ? " ↑" : " ↓") : "") + "</th>";
    }).join("") + "</tr></thead>";
  }

  function sortRows(rows, sort, cols) {
    if (!sort || !sort.key) return rows;
    var col = cols.filter(function (c) { return c.key === sort.key; })[0] || {};
    return rows.slice().sort(function (a, b) {
      var va = col.val ? col.val(a) : a[sort.key], vb = col.val ? col.val(b) : b[sort.key];
      var ea = (va == null || va === ""), eb = (vb == null || vb === "");
      if (ea && !eb) return 1;
      if (eb && !ea) return -1;
      if (ea && eb) return 0;
      if (typeof va === "number" || typeof vb === "number") return ((va || 0) - (vb || 0)) * sort.dir;
      return String(va == null ? "" : va).localeCompare(String(vb == null ? "" : vb), "fr") * sort.dir;
    });
  }

  function pager(total, page, size, key) {
    var pages = Math.max(1, Math.ceil(total / size));
    if (pages <= 1) return "";
    return '<div class="pager"><span>' + fmt((page - 1) * size + 1) + "–" + fmt(Math.min(total, page * size)) + " sur " + fmt(total) + "</span>" +
      '<span class="pages"><button class="btn" data-page="' + key + '" data-to="' + (page - 1) + '"' + (page <= 1 ? " disabled" : "") + ">‹</button>" +
      "<span>page " + page + " / " + pages + "</span>" +
      '<button class="btn" data-page="' + key + '" data-to="' + (page + 1) + '"' + (page >= pages ? " disabled" : "") + ">›</button></span></div>";
  }

  /* ---------------------------------------------------------------- fiche */
  var DRAWER = $("#drawer"), OVERLAY = $("#overlay");

  function kv(rows) {
    return '<dl class="kv">' + rows.map(function (r) {
      var v = r[1];
      var empty = v == null || String(v).trim() === "";
      return "<dt>" + esc(r[0]) + "</dt><dd" + (r[2] === "ar" ? ' class="ar"' : "") + (empty ? ' class="na"' : "") + ">" +
        (empty ? "non renseigné" : esc(v)) + "</dd>";
    }).join("") + "</dl>";
  }
  function sec(title, rows) {
    if (!rows.length) return "";
    return '<div class="sec"><h4>' + esc(title) + "</h4>" + kv(rows) + "</div>";
  }

  function openFiche(r, mode) {
    var tags = scopeTag(r.scope) +
      (r.filiere ? '<span class="tag">' + esc(shortFil(r.filiere)) + "</span>" : "") +
      (r.groupe ? '<span class="tag">' + esc(r.groupe) + "</span>" : "") +
      (r.annee ? '<span class="tag">' + esc(r.annee) + " année</span>" : "") +
      (r.promo ? '<span class="tag">Promo ' + esc(r.promo) + "</span>" : "") +
      (r.internat ? '<span class="tag ' + (/^i/i.test(r.internat) ? "green" : "") + '">' + esc(r.internat) + "</span>" : "") +
      (r.motif ? '<span class="tag red">' + esc(r.motif) + "</span>" : "");

    var identite = [
      ["Nom", r.nom], ["Prénom", r.prenom],
      ["CIN", r.cin], ["Code Massar", r.massar],
      ["Nom (arabe)", r.nomAr, "ar"], ["Prénom (arabe)", r.prenomAr, "ar"],
      ["Date de naissance", r.naissance], ["Genre", r.genre],
      ["Nationalité", r.nationalite],
      ["Ville de naissance", r.villeNaissance], ["Ville de résidence", r.villeResidence]
    ];
    var coord = [
      ["Téléphone", r.tel], ["Téléphone du tuteur", r.telTuteur], ["E-mail", r.email], ["Adresse", r.adresse]
    ];
    var scolarite = [
      ["Filière", r.filiere], ["Groupe", r.groupe], ["Année", r.annee], ["Type", r.type], ["Cursus", r.cursus],
      ["Série ou diplôme", r.serie], ["Lycée d'origine", r.lycee], ["Province", r.province], ["Académie", r.academie],
      ["Moyenne", r.moyenne], ["Note d'entretien", r.noteEntretien], ["Statut (source)", r.statutSource],
      ["Paiement 2A", r.paiement2A], ["Décision", r.decision], ["Observation", r.observation],
      ["Promotion", r.promo], ["Cycle", r.cycle], ["Motif de sortie", r.motif], ["Statut", r.statut]
    ];
    var vie = [
      ["Internat", r.internat], ["Chambre", r.chambre], ["Bourse", r.bourse], ["Langues et clubs", r.langues]
    ];
    var src = [
      ["Fichier source", r.source], ["Ligne source", r.ligne],
      ["Doublon signalé", r.doublon], ["Conflit signalé", r.conflit]
    ];
    function clean(rows) { return rows.filter(function (x) { return x[1] != null && String(x[1]).trim() !== ""; }); }

    var pi = (r.pidx != null ? r.pidx : -1);
    var p = pi >= 0 ? P[pi] : null;
    var photo = (p && AUTH) ? AUTH.photoDe(p) : "";
    var haut = "";
    if (p) {
      haut = '<div class="fiche-top"><span class="fiche-photo">' +
        (photo ? '<img src="' + photo + '" alt="">' : (AUTH ? AUTH.ic("user") : "")) + "</span>" +
        '<div class="fiche-photo-act"><label class="btn">' + (photo ? "Changer la photo" : "Ajouter une photo") +
        '<input type="file" accept="image/*" id="fpPhoto" hidden></label>' +
        (photo ? '<button class="btn" data-fiche="photodel">Retirer la photo</button>' : "") +
        "<span>" + (photo ? "Photo enregistrée sur ce poste." : "Aucune photo enregistrée.") + "</span></div></div>" +
        '<div class="fiche-actions"><button class="btn primary" data-fiche="edit">Modifier les informations</button>' +
        (p._modifie ? '<span class="tag warn">modifié dans l\'application</span>' : "") + "</div>";
    }
    var corps = (mode === "edit" && p) ? ficheForm(p) :
      sec("Identité", identite) + sec("Coordonnées", coord) + sec("Scolarité", clean(scolarite)) +
      sec("Vie dans l'établissement", clean(vie)) + sec("Traçabilité", clean(src));
    DRAWER.innerHTML = '<div class="drawer-head">' +
      '<button class="close" data-close="1" aria-label="Fermer">×</button>' +
      "<h2>" + esc([r.nom, r.prenom].filter(Boolean).join(" ") || "Sans nom") + "</h2>" +
      (r.nomAr || r.prenomAr ? '<div class="ar">' + esc([r.nomAr, r.prenomAr].filter(Boolean).join(" ")) + "</div>" : "") +
      '<div class="tags">' + tags + "</div></div>" +
      '<div class="drawer-body">' + haut + corps + "</div>";
    DRAWER.setAttribute("data-pi", String(pi));
    DRAWER.hidden = false;
    OVERLAY.hidden = false;
    wireFiche();
  }
  function closeFiche() { DRAWER.hidden = true; OVERLAY.hidden = true; }

  /* -------------------------------------------------------------- recherche */
  var SEARCH_COLS = [
    { key: "nom", label: "Nom", val: function (r) { return r.nom || r.nomAr || ""; }, render: function (r) { return '<span class="strong">' + nameHtml(r.nom || r.nomAr || "—") + "</span><span class=\"sub\">" + esc(r.prenom || r.prenomAr || "") + "</span>"; } },
    { key: "nomAr", label: "Nom (arabe)", render: function (r) { return r.nomAr ? '<span class="ar">' + esc(r.nomAr + " " + (r.prenomAr || "")) + "</span>" : '<span class="dim">—</span>'; } },
    { key: "cin", label: "CIN", cls: "mono", render: function (r) { return esc(r.cin || "—"); } },
    { key: "massar", label: "Code Massar", cls: "mono", render: function (r) { return esc(r.massar || "—"); } },
    { key: "tel", label: "Téléphone", render: function (r) { return esc(r.tel || "—") + (r.telTuteur ? '<span class="sub">tuteur ' + esc(r.telTuteur) + "</span>" : ""); } },
    { key: "email", label: "E-mail", render: function (r) { return r.email ? esc(r.email) : '<span class="dim">—</span>'; } },
    { key: "filiere", label: "Filière", render: function (r) { return r.filiere ? esc(shortFil(r.filiere)) : '<span class="dim">—</span>'; } },
    { key: "groupe", label: "Groupe", render: function (r) { return r.groupe ? esc(r.groupe) : '<span class="dim">—</span>'; } },
    { key: "annee", label: "Année / promo", render: function (r) { return esc(r.annee || (r.promo ? "Promo " + r.promo : "—")); } },
    { key: "scope", label: "Périmètre", render: function (r) { return scopeTag(r.scope); } }
  ];

  var FIELDS = [
    ["all", "Tous les champs"], ["nom", "Nom"], ["prenom", "Prénom"], ["nomar", "Nom (arabe)"],
    ["cin", "CIN"], ["massar", "Code Massar"], ["tel", "Téléphone"], ["email", "E-mail"],
    ["groupe", "Groupe"], ["filiere", "Filière"]
  ];

  function searchResults() {
    return REC.filter(function (r) { return match(r, state.q, state.field) && passFilters(r, state.f); });
  }

  function viewRecherche() {
    var rows = searchResults();
    var size = state.pageSize;
    var pages = Math.max(1, Math.ceil(rows.length / size));
    if (state.page > pages) state.page = pages;
    var slice = rows.slice((state.page - 1) * size, state.page * size);
    var sorted = sortRows(slice, state.sort, SEARCH_COLS);

    var html = '<div class="toolbar">' +
      '<div class="field"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input type="search" id="q" placeholder="Nom, nom en arabe, CIN, code Massar, téléphone, e-mail…" value="' + esc(state.q) + '" autocomplete="off" spellcheck="false"></div>' +
      '<select id="field">' + FIELDS.map(function (f) {
        return '<option value="' + f[0] + '"' + (state.field === f[0] ? " selected" : "") + ">" + f[1] + "</option>";
      }).join("") + "</select>" +
      '<span class="spacer"></span><button class="btn" id="clear">Effacer</button></div>';

    html += filterBar(state.f);

    html += '<p class="count-line">' + (state.q || Object.keys(state.f).some(function (k) { return state.f[k]; })
      ? "<b>" + fmt(rows.length) + "</b> résultat" + (rows.length > 1 ? "s" : "")
      : "Saisissez un nom, un CIN, un code Massar, un téléphone ou un e-mail pour chercher parmi <b>" + fmt(TOTAL_REC) + "</b> fiches") +
      (rows.length ? '<span class="sep">·</span>' + fmt(P.length) + " stagiaires et élèves · " + fmt(C.length) + " candidats non admis · " + fmt(S.length) + " sortants · " + fmt(L.length) + " lauréats" : "") + "</p>";

    if (!rows.length) {
      html += '<div class="table-wrap"><div class="empty"><b>Aucun résultat</b>Vérifiez l\'orthographe, ou essayez « Tous les champs » : la recherche ignore les accents et la casse.</div></div>';
      return html;
    }

    html += '<div class="table-wrap"><div class="table-scroll"><table>' + tableHead(SEARCH_COLS, state.sort) + "<tbody>" +
      sorted.map(function (r) {
        return '<tr data-uid="' + r.uid + '">' + SEARCH_COLS.map(function (c) {
          return '<td class="' + (c.cls || "") + '">' + c.render(r) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" + pager(rows.length, state.page, size, "search") + "</div>";

    return html;
  }

  /* --------------------------------------------------------------- effectifs */
  var EFF_COLS = [
    { key: "nom", label: "Nom", val: function (r) { return r.nom || r.nomAr || ""; }, render: function (r) { return '<span class="strong">' + nameHtml(r.nom || r.nomAr || "—") + "</span>"; } },
    { key: "prenom", label: "Prénom", render: function (r) { return nameHtml(r.prenom || r.prenomAr || "—"); } },
    { key: "cin", label: "CIN", cls: "mono", render: function (r) { return esc(r.cin || "—"); } },
    { key: "massar", label: "Code Massar", cls: "mono", render: function (r) { return esc(r.massar || "—"); } },
    { key: "filiere", label: "Filière", render: function (r) { return esc(shortFil(r.filiere)); } },
    { key: "groupe", label: "Groupe", render: function (r) { return esc(r.groupe || "—"); } },
    { key: "annee", label: "Année", render: function (r) { return esc(r.annee || "—"); } },
    { key: "genre", label: "Sexe", render: function (r) { return esc((r.genre || "—").charAt(0)); } },
    { key: "internat", label: "Internat", render: function (r) { return '<span class="tag ' + (/^i/i.test(r.internat) ? "green" : "") + '">' + esc(r.internat || "—") + "</span>"; } },
    { key: "tel", label: "Téléphone", render: function (r) { return esc(r.tel || "—"); } },
    { key: "email", label: "E-mail", render: function (r) { return r.email ? esc(r.email) : '<span class="dim">—</span>'; } }
  ];

  function viewEffectifs(kind) {
    var base = P;
    if (kind === "admis") base = P.filter(function (p) { return p.cursus !== "Bac Pro"; });
    var rows = base.map(function (p) {
      return REC.filter(function (r) { return r.scope === "Stagiaire" && r.cin === p.cin && r.massar === p.massar; })[0];
    }).filter(Boolean);
    if (!rows.length) rows = REC.filter(function (r) { return r.scope === "Stagiaire"; });

    var f = state.f;
    var filtered = rows.filter(function (r) {
      if (f.filiere && r.filiere !== f.filiere) return false;
      if (f.annee && r.annee !== f.annee) return false;
      if (f.groupe && r.groupe !== f.groupe) return false;
      if (f.sexe && (r.genre || "").charAt(0).toLowerCase() !== f.sexe.charAt(0).toLowerCase()) return false;
      if (f.internat && (r.internat || "").charAt(0).toLowerCase() !== f.internat.charAt(0).toLowerCase()) return false;
      return true;
    });
    var size = 50, page = state.lpage;
    var pages = Math.max(1, Math.ceil(filtered.length / size));
    if (page > pages) page = pages;
    var slice = sortRows(filtered.slice((page - 1) * size, page * size), state.sort, EFF_COLS);

    var html = '<div class="toolbar">' +
      '<div class="field"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input type="search" id="tq" placeholder="Filtrer cette liste…" value="' + esc(state.tq) + '"></div>' +
      '<select data-f="filiere"><option value="">Toutes les filières</option>' + optSel(FILIERES, f.filiere) + "</select>" +
      '<select data-f="annee"><option value="">Toutes les années</option>' + optSel(ANNEES, f.annee) + "</select>" +
      '<select data-f="groupe"><option value="">Tous les groupes</option>' + optSel(GROUPES, f.groupe) + "</select>" +
      '<select data-f="sexe"><option value="">Les deux sexes</option>' + optSel(["Féminin", "Masculin"], f.sexe) + "</select>" +
      '<select data-f="internat"><option value="">Internes et externes</option>' + optSel(["Interne", "Externe"], f.internat) + "</select>" +
      '<span class="spacer"></span><button class="btn" data-reset="1">Réinitialiser</button></div>';

    html += '<p class="count-line"><b>' + fmt(filtered.length) + "</b> personne" + (filtered.length > 1 ? "s" : "") +
      (filtered.length !== rows.length ? " sur " + fmt(rows.length) : "") + '<span class="sep">·</span>cliquez une ligne pour ouvrir la fiche</p>';

    html += '<div class="table-wrap"><div class="table-scroll"><table>' + tableHead(EFF_COLS, state.sort) + "<tbody>" +
      slice.map(function (r) {
        return '<tr data-uid="' + r.uid + '">' + EFF_COLS.map(function (c) {
          return '<td class="' + (c.cls || "") + '">' + c.render(r) + "</td>";
        }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" + pager(filtered.length, page, size, "eff") + "</div>";
    return html;
  }

  function optSel(values, sel) {
    return values.map(function (v) {
      return '<option value="' + esc(v) + '"' + (sel === v ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("");
  }

  /* ----------------------------------------------------------------- bac pro */
  function viewBacPro() {
    var rows = DB.bacpro || [];
    var html = '<div class="note" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>Périmètre.</b> Ces " + rows.length + " élèves suivent uniquement les matières professionnelles à l'établissement. Ils ne sont pas des stagiaires : ils figurent dans l'effectif 2026/2027 et dans l'onglet Recherche, mais pas dans les listes d'admis. Leurs fichiers ne contiennent ni e-mail ni CIN ; les fiches tuteur sont jointes par code Massar.</div></div>";
    html += '<div class="table-wrap"><div class="table-scroll"><table><thead><tr>' +
      "<th>Section</th><th>Élève (arabe)</th><th>Code Massar</th><th>Naissance</th><th>Sexe</th><th>Tuteur</th><th>Téléphone tuteur</th><th>Profession</th>" +
      "</tr></thead><tbody>" + rows.map(function (r) {
        return "<tr>" +
          "<td>" + esc(get(r, "Section")) + "</td>" +
          '<td class="ar">' + esc(get(r, "Nom complet (arabe)")) + "</td>" +
          '<td class="mono">' + esc(get(r, "Code Massar")) + "</td>" +
          "<td>" + esc(get(r, "Date de naissance")) + "</td>" +
          "<td>" + esc(get(r, "Genre").charAt(0)) + "</td>" +
          "<td>" + esc([get(r, "Nom tuteur (français)"), get(r, "Prénom tuteur (français)")].filter(Boolean).join(" ") || "—") + "</td>" +
          '<td class="mono">' + esc(get(r, "Téléphone tuteur") || "—") + "</td>" +
          "<td>" + esc(get(r, "Profession tuteur") || "—") + "</td>" +
          "</tr>";
      }).join("") + "</tbody></table></div></div>";
    return html;
  }

  /* ---------------------------------------------------------------- sortants */
  function viewSortants() {
    var rows = DB.abandons || [];
    var nbAb = rows.filter(function (r) { return /abandon/i.test(get(r, "MOTIF") + get(r, "STATUT")); }).length;
    var html = '<div class="note warn" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>Hors effectifs.</b> Ces " + rows.length + " personnes sont sorties des effectifs (" + fmt(nbAb) + " abandons, " + fmt(rows.length - nbAb) + " départs signalés). Elles restent consultables dans la recherche, avec leur motif.</div></div>";
    html += '<div class="table-wrap"><div class="table-scroll"><table><thead><tr>' +
      "<th>Nom</th><th>Prénom</th><th>Motif</th><th>Groupe</th><th>Type</th><th>CIN</th><th>Code Massar</th><th>Source</th>" +
      "</tr></thead><tbody>" + rows.map(function (r) {
        var nom = get(r, "Nom"), prenom = get(r, "Prénom");
        return '<tr data-name="' + esc(nom + "|" + prenom) + '">' +
          '<td><span class="strong">' + esc(nom) + "</span></td>" +
          "<td>" + esc(prenom) + "</td>" +
          '<td><span class="tag red">' + esc(get(r, "MOTIF")) + "</span></td>" +
          "<td>" + esc(get(r, "2A - Groupe 2A 26/27") || "—") + "</td>" +
          "<td>" + esc(get(r, "TYPE")) + "</td>" +
          '<td class="mono">' + esc(get(r, "CIN")) + "</td>" +
          '<td class="mono">' + esc(get(r, "Code Massar")) + "</td>" +
          '<td class="dim">' + esc(get(r, "SOURCE") + " ligne " + get(r, "LIGNE_SOURCE")) + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    return html;
  }

  /* ---------------------------------------------------------------- lauréats */
  function viewLaureats() {
    var rows = L.filter(function (l) {
      if (state.tf.promo && String(l.promo) !== state.tf.promo) return false;
      if (state.tf.filiere && l.filiere !== state.tf.filiere) return false;
      if (state.tf.sexe && (l.genre || "").charAt(0).toLowerCase() !== state.tf.sexe.charAt(0).toLowerCase()) return false;
      if (state.tq) {
        var q = norm(state.tq);
        var hay = norm([l.nom, l.prenom, l.cin, l.massar, l.email, l.villeNaissance].join(" "));
        if (hay.indexOf(q) < 0 && compact(hay).indexOf(compact(state.tq)) < 0) return false;
      }
      return true;
    });
    var size = 50, page = state.lpage;
    var pages = Math.max(1, Math.ceil(rows.length / size));
    if (page > pages) page = pages;
    var slice = rows.slice((page - 1) * size, page * size);

    var html = '<div class="toolbar">' +
      '<div class="field"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input type="search" id="tq" placeholder="Nom, CIN, Massar, e-mail…" value="' + esc(state.tq) + '"></div>' +
      '<select data-f="promo"><option value="">Toutes les promotions</option>' + optSel(PROMOS, state.tf.promo) + "</select>" +
      '<select data-f="filiere"><option value="">Toutes les filières</option>' + optSel(uniq(L, function (l) { return l.filiere; }), state.tf.filiere) + "</select>" +
      '<select data-f="sexe"><option value="">Les deux sexes</option>' + optSel(["Féminin", "Masculin"], state.tf.sexe) + "</select>" +
      '<span class="spacer"></span><button class="btn" data-reset="1">Réinitialiser</button></div>';

    html += '<p class="count-line"><b>' + fmt(rows.length) + "</b> lauréat" + (rows.length > 1 ? "s" : "") +
      '<span class="sep">·</span>base nominative des promotions ' + (PROMOS.length ? String(PROMOS[0]) + " à " + String(PROMOS[PROMOS.length - 1]) : "précédentes") + "</p>";

    html += '<div class="table-wrap"><div class="table-scroll"><table><thead><tr>' +
      "<th>Nom</th><th>Prénom</th><th>Promo</th><th>CIN</th><th>Code Massar</th><th>Filière</th><th>Sexe</th><th>Ville de naissance</th><th>E-mail</th><th>Téléphone</th>" +
      "</tr></thead><tbody>" + slice.map(function (l, i) {
        return '<tr data-l="' + esc(l.cin + "|" + l.massar + "|" + l.nom) + '">' +
          '<td><span class="strong">' + esc(l.nom) + "</span></td>" +
          "<td>" + esc(l.prenom) + "</td>" +
          "<td>" + esc(l.promo) + "</td>" +
          '<td class="mono">' + esc(l.cin) + "</td>" +
          '<td class="mono">' + esc(l.massar) + "</td>" +
          "<td>" + esc(shortFil(l.filiere)) + "</td>" +
          "<td>" + esc((l.genre || "").charAt(0)) + "</td>" +
          "<td>" + esc(l.villeNaissance || "—") + "</td>" +
          "<td>" + (l.email ? esc(l.email) : '<span class="dim">—</span>') + "</td>" +
          '<td class="mono">' + esc(l.tel || "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>" + pager(rows.length, page, size, "laur") + "</div>";
    return html;
  }

  /* ---------------------------------------------------------------- groupes */
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function dateFr(s) {
    var m = /^(\d{2})-(\d{2})-(\d{4})/.exec(String(s || ""));
    if (!m) return String(s || "");
    return parseInt(m[1], 10) + " " + MOIS[parseInt(m[2], 10) - 1] + " " + m[3];
  }
  /* "18-12-2026" -> "18/12/2026" ; "20-12-2026 14:36" -> "20/12/2026" */
  function dateCourte(s) {
    var m = /^(\d{2})-(\d{2})-(\d{4})/.exec(String(s || ""));
    return m ? m[1] + "/" + m[2] + "/" + m[3] : String(s || "—");
  }
  function dateHeureCourte(s) {
    var m = /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}:\d{2}))?/.exec(String(s || ""));
    if (!m) return String(s || "—");
    return m[1] + "/" + m[2] + "/" + m[3] + (m[4] ? " à " + m[4] : "");
  }
  /* Les deux dates, toujours nommées : la date du classeur n'est pas celle de l'extraction. */
  function ligneDates() {
    return "Données du " + dateCourte(META.dateClasseur) +
      " · Extraction du " + dateCourte(META.genereLe);
  }
  function groupRows(code) {
    return P.filter(function (p) { return p.groupe === code; });
  }

  function viewGroupes() {
    var groups = {};
    P.forEach(function (p) { if (p.groupe) (groups[p.groupe] = groups[p.groupe] || []).push(p); });
    var codes = Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });

    var html = '<div class="note" style="margin-bottom:16px">' + icon("users") +
      "<div><b>" + codes.length + " groupes.</b> Cliquez un groupe pour voir sa liste et télécharger la feuille de présence en Word ou en PDF.</div></div>";
    html += '<div class="group-grid">' + codes.map(function (c) {
      var rows = groups[c];
      var fil = rows[0].filiere || "";
      var annee = rows[0].annee || "";
      var f = rows.filter(function (p) { return /^f/i.test(p.genre); }).length;
      return '<a class="card group-card" href="#groupe/' + esc(c) + '">' +
        '<div class="gc-top"><span class="gc-code">' + esc(c) + '</span><span class="tag">' + esc(annee) + "</span></div>" +
        '<div class="gc-fil">' + esc(shortFil(fil)) + " · " + esc(fil.replace(/\s*\(.*\)/, "")) + "</div>" +
        '<div class="gc-num"><b>' + fmt(rows.length) + "</b> " + (/Bac Pro/i.test(fil) ? "élèves" : "stagiaires") +
        '<span class="dim"> · ' + f + " F · " + (rows.length - f) + " G</span></div></a>";
    }).join("") + "</div>";
    return html;
  }

  function viewGroupe(code) {
    var rows = groupRows(code);
    if (!rows.length) return '<div class="empty"><b>Groupe inconnu</b>Aucun stagiaire ne porte ce groupe.</div>';
    var fil = rows[0].filiere || "", annee = rows[0].annee || "";
    var isBac = /Bac Pro/i.test(fil);
    var f = rows.filter(function (p) { return /^f/i.test(p.genre); }).length;
    var hasId = rows.some(function (p) { return p.cin || p.massar; });

    var html = '<div class="hstack" style="margin-bottom:16px">' +
      '<a class="btn" href="#groupes">‹ Tous les groupes</a>' +
      '<span class="spacer" style="flex:1"></span>' +
      '<button class="btn primary" data-export="docx" data-group="' + esc(code) + '">Télécharger en Word (.docx)</button>' +
      '<button class="btn primary" data-export="pdf" data-group="' + esc(code) + '">Télécharger en PDF</button></div>';

    html += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Groupe ' + esc(code) + '</h3>' +
      '<span class="hint">' + esc(fil) + " · " + esc(annee) + " année</span></div>" +
      '<div class="stat-row">' +
      '<div class="stat"><div class="l">Effectif</div><div class="v">' + fmt(rows.length) + "</div></div>" +
      '<div class="stat"><div class="l">Filles</div><div class="v">' + fmt(f) + "</div></div>" +
      '<div class="stat"><div class="l">Garçons</div><div class="v">' + fmt(rows.length - f) + "</div></div>" +
      '<div class="stat"><div class="l">Internes</div><div class="v">' + fmt(rows.filter(function (p) { return /^i/i.test(p.internat); }).length) + "</div></div>" +
      "</div>" + (!hasId ? '<p class="dim" style="font-size:12px;margin:14px 0 0">Ces élèves n\'ont ni CIN ni code Massar dans les fichiers sources : les colonnes correspondantes ne seront pas imprimées.</p>' : "") +
      "</div>";

    html += '<div class="table-wrap"><div class="table-scroll"><table><thead><tr>' +
      "<th>N°</th><th>Nom</th><th>Prénom</th><th>Nom (arabe)</th><th>CIN</th><th>Code Massar</th><th>Sexe</th><th>Internat</th>" +
      "</tr></thead><tbody>" + rows.map(function (p, i) {
        return "<tr>" + '<td class="num dim">' + (i + 1) + "</td>" +
          '<td><span class="strong">' + nameHtml(p.nom || p.nomAr || "—") + "</span></td>" +
          "<td>" + nameHtml(p.prenom || p.prenomAr || "—") + "</td>" +
          '<td class="ar">' + esc([p.nomAr, p.prenomAr].filter(Boolean).join(" ") || "—") + "</td>" +
          '<td class="mono">' + esc(p.cin || "—") + "</td>" +
          '<td class="mono">' + esc(p.massar || "—") + "</td>" +
          "<td>" + esc((p.genre || "").charAt(0)) + "</td>" +
          "<td>" + esc(p.internat || "—") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    return html;
  }

  /* ------------------------------------------------------- document à exporter */
  function buildGroupDoc(code) {
    var rows = groupRows(code);
    var fil = rows[0].filiere || "", annee = rows[0].annee || "";
    var isBac = /Bac Pro/i.test(fil);
    var hasCin = rows.some(function (p) { return p.cin; });
    var hasMassar = rows.some(function (p) { return p.massar; });
    var hasLatin = rows.some(function (p) { return /[A-Za-z]/.test(p.nom || ""); });
    var date = dateFr(META.genereLe);

    /* Colonnes : N° | Nom et prénom | CIN | Code Massar | Observation (vide, remplie à la main).
       Pas de colonne « Nom en arabe » : quand le nom latin manque (Bac Pro), le nom arabe
       prend la place dans « Nom et prénom », aligné à droite — jamais de ligne sans nom. */
    var cols = [
      { label: "N°", weight: 1.0, num: true, get: function (r, i) { return String(i + 1); } }
    ];
    if (hasLatin) {
      cols.push({ label: "Nom et prénom", weight: 6.0, get: function (r) { return [r.nom, r.prenom].filter(Boolean).join(" ") || "—"; } });
    } else {
      cols.push({ label: "Nom et prénom", weight: 8.0, rtl: true, get: function (r) { return [r.nom, r.prenom].filter(Boolean).join(" ") || [r.nomAr, r.prenomAr].filter(Boolean).join(" ") || "—"; } });
    }
    if (hasCin) cols.push({ label: "CIN", weight: 3.1, get: function (r) { return r.cin || "—"; } });
    if (hasMassar) cols.push({ label: "Code Massar", weight: 3.6, get: function (r) { return r.massar || "—"; } });
    if (!hasCin && !hasMassar) {
      cols.push({ label: "Date de naissance", weight: 3.4, get: function (r) { return r.naissance || "—"; } });
      cols.push({ label: "Sexe", weight: 1.6, num: true, get: function (r) { return (r.genre || "").charAt(0) || "—"; } });
    }
    /* Observation en dernière colonne, vide : elle se remplit à la main après impression. */
    cols.push({ label: "Observation", weight: 3.2, blank: true, get: function () { return ""; } });
    var sum = cols.reduce(function (a, c) { return a + c.weight; }, 0);
    cols.forEach(function (c) { c.w = c.weight / sum; });

    var manques = [];
    if (!hasCin) manques.push("le CIN");
    if (!hasMassar) manques.push("le code Massar");
    var note = "";
    if (manques.length) {
      note = "Les fichiers sources de ce groupe ne renseignent pas " + manques.join(" ni ") +
        " : la colonne correspondante n'est pas imprimée, plutôt que de laisser une colonne vide.";
    }
    if (!hasLatin) {
      note += (note ? " " : "") + "Les noms de ce groupe ne sont disponibles qu'en arabe dans les fichiers sources : " +
        "ils sont portés dans la colonne « Nom et prénom », alignés à droite.";
    }

    var doc = {
      title: (isBac ? "Liste des élèves" : "Liste des stagiaires") + " — Groupe " + code,
      subtitle: "Filière : " + (fil || "—") + " · " + (annee ? annee + " année" : "—") + " · " +
        rows.length + (isBac ? " élèves" : " stagiaires"),
      meta: "Établi par Abdelilah Asri, Surveillant général · Cadre chargé de la scolarité · Orientation — le " + date,
      dates: ligneDates(),
      footer: "Établissement de formation professionnelle · Groupe " + code + " · Année scolaire 2026/2027",
      columns: cols,
      rows: rows,
      note: note
    };
    doc.logoBytes = logoBytes();
    doc.logoSize = logoSize(doc.logoBytes);
    doc.logoData = window.LOGO_DATA;
    return doc;
  }

  function logoBytes() {
    var b64 = String(window.LOGO_DATA || "").split(",")[1] || "";
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  /* Dimensions reelles du logo, lues dans l'en-tete PNG (IHDR) :
     le Word s'en sert pour garder le ratio, sinon le logo est etire. */
  function logoSize(bytes) {
    if (!bytes || bytes.length < 24) return null;
    if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4E || bytes[3] !== 0x47) return null;
    var w = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    var h = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    return (w > 0 && h > 0) ? { w: w, h: h } : null;
  }

  function doExport(code, kind) {
    var doc = buildGroupDoc(code);
    var base = "Liste_groupe_" + code + "_2026-2027";
    if (kind === "docx") {
      ExportDoc.download(ExportDoc.docx(doc), base + ".docx");
    } else {
      ExportDoc.pdf(doc).then(function (blob) {
        ExportDoc.download(blob, base + ".pdf");
      }).catch(function (e) {
        alert("Le PDF n'a pas pu être généré : " + e.message);
      });
    }
  }
  /* ===========================================================================
     Modules locaux : certificats & attestations, emploi du temps,
     actualités & vie scolaire, feuille d'absence par groupe.

     Tout est saisi à la main et conservé dans le navigateur (localStorage).
     Aucune requête réseau, aucune bibliothèque. Aucune donnée n'est inventée :
     chaque module démarre vide et affiche « aucune donnée pour le moment ».
     =========================================================================== */

  var MOD_KEY = (window.ETAB ? ETAB.ns("modules.v1") : "sgs.modules.v1");
  var MOD = { certificats: [], emploi: [], actualites: [], absences: [], sante: [], stage: [], stageMeta: null, stagePrev: null };
  var MOD_OK = true, MOD_ERR = "", MOD_FLASH = "";
  var MODSEL = { edtGroupe: "", edtSemaine: "", absGroupe: "", absSemaine: "", absNum: "", absNumEdit: false, certQ: "", certDate: "", intGroupe: "", santeQ: "", santeGroupe: "", santeEdit: "", santeForm: {}, stageQ: "", stageGroupe: "", stageEdit: "", stageForm: {}, imp: null, impMap: {} };

  var TYPES_CERT = ["Attestation de scolarité", "Certificat de scolarité", "Attestation de présence",
    "Attestation de réussite", "Certificat de réussite", "Attestation de stage",
    "Attestation de paiement", "Autre"];
  var CATS_ACTU = ["Information", "Événement", "Réunion", "Activité", "Vie scolaire", "Autre"];
  var JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  var MOTIFS = ["Absence", "Retard", "Maladie", "Convocation", "Autre"];

  /* ------------------------------------------------------------- stockage */
  function modLoad() {
    try {
      var raw = localStorage.getItem(MOD_KEY);
      if (!raw) { if (!window.ETAB || ETAB.profil().demo) modSeed(); modSave(); }
      if (raw) {
        var o = JSON.parse(raw) || {};
        ["certificats", "emploi", "actualites", "absences", "sante", "stage"].forEach(function (k) {
          if (Object.prototype.toString.call(o[k]) === "[object Array]") MOD[k] = o[k];
        });
        if (o.stageMeta) MOD.stageMeta = o.stageMeta;
        if (o.stagePrev) MOD.stagePrev = o.stagePrev;
      }
    } catch (e) { MOD_OK = false; MOD_ERR = String((e && e.message) || e); }
  }
  /* Jeu de démonstration : quelques lignes d'exemple au premier lancement,
     pour que les registres ne s'ouvrent pas vides. Elles se suppriment une à une. */
  function modSeed() {
    function qui(i) {
      var p = P[(i * 31 + 5) % Math.max(1, P.length)] || {};
      return { nom: [p.nom, p.prenom].filter(Boolean).join(" "), cin: p.cin || "", massar: p.massar || "", groupe: p.groupe || "" };
    }
    var a = [qui(1), qui(7), qui(13), qui(19), qui(25), qui(33), qui(41)];
    MOD.actualites = [
      { id: modId("a"), date: "2026-09-21", titre: "Journée d'accueil des stagiaires", cat: "Événement",
        texte: "Présentation des ateliers, des clubs et du règlement intérieur aux nouveaux groupes.", cree: new Date().toISOString() },
      { id: modId("a"), date: "2026-10-12", titre: "Réunion des délégués de groupe", cat: "Réunion",
        texte: "Point sur les absences, les rattrapages et le calendrier des évaluations.", cree: new Date().toISOString() },
      { id: modId("a"), date: "2026-11-16", titre: "Forum des stages", cat: "Activité",
        texte: "Six entreprises du secteur ont rencontré les groupes de deuxième année.", cree: new Date().toISOString() },
      { id: modId("a"), date: "2026-12-01", titre: "Campagne de bourses", cat: "Information",
        texte: "Dépôt des dossiers avant le 18 décembre au bureau de la scolarité.", cree: new Date().toISOString() }
    ];
    MOD.sante = [
      { id: modId("sa"), nom: a[0].nom, cin: a[0].cin, massar: a[0].massar, groupe: a[0].groupe, date: "2026-09-29", motif: "Consultation", suite: "Repos 24 h." },
      { id: modId("sa"), nom: a[1].nom, cin: a[1].cin, massar: a[1].massar, groupe: a[1].groupe, date: "2026-10-08", motif: "Certificat médical", suite: "Absence justifiée 3 jours." },
      { id: modId("sa"), nom: a[2].nom, cin: a[2].cin, massar: a[2].massar, groupe: a[2].groupe, date: "2026-10-27", motif: "Urgence", suite: "Orienté vers le centre de santé." },
      { id: modId("sa"), nom: a[3].nom, cin: a[3].cin, massar: a[3].massar, groupe: a[3].groupe, date: "2026-11-10", motif: "Visite systématique", suite: "Apte." },
      { id: modId("sa"), nom: a[4].nom, cin: a[4].cin, massar: a[4].massar, groupe: a[4].groupe, date: "2026-11-24", motif: "Rendez-vous médical", suite: "Sortie autorisée." }
    ];
    MOD.stage = [
      { id: modId("st"), nom: a[0].nom, cin: a[0].cin, massar: a[0].massar, groupe: a[0].groupe, entreprise: "Solaris Maroc", ville: "Casablanca", du: "2026-11-02", au: "2026-12-19", encadrant: "M. BENZAKOUR", obs: "" },
      { id: modId("st"), nom: a[1].nom, cin: a[1].cin, massar: a[1].massar, groupe: a[1].groupe, entreprise: "Atlas Énergie", ville: "Marrakech", du: "2026-11-02", au: "2026-12-19", encadrant: "Mme LOUZANI", obs: "" },
      { id: modId("st"), nom: a[2].nom, cin: a[2].cin, massar: a[2].massar, groupe: a[2].groupe, entreprise: "Vent d'Est", ville: "Tétouan", du: "2026-11-09", au: "2026-12-19", encadrant: "M. SAADOUNI", obs: "" },
      { id: modId("st"), nom: a[3].nom, cin: a[3].cin, massar: a[3].massar, groupe: a[3].groupe, entreprise: "Thermis Ingénierie", ville: "Rabat", du: "2026-11-02", au: "2026-12-12", encadrant: "M. EL KADIRI", obs: "" },
      { id: modId("st"), nom: a[4].nom, cin: a[4].cin, massar: a[4].massar, groupe: a[4].groupe, entreprise: "Green Watt Services", ville: "Agadir", du: "2026-11-16", au: "2026-12-19", encadrant: "Mme RAHMANI", obs: "" },
      { id: modId("st"), nom: a[5].nom, cin: a[5].cin, massar: a[5].massar, groupe: a[5].groupe, entreprise: "Sunfield Industries", ville: "Casablanca", du: "2026-11-02", au: "2026-12-19", encadrant: "M. SKALLI", obs: "" }
    ];
    MOD.certificats = [
      { id: modId("c"), nom: a[0].nom, type: "Attestation de scolarité", num: "2026-041", date: "2026-10-06", obs: "", cree: new Date().toISOString() },
      { id: modId("c"), nom: a[2].nom, type: "Certificat de scolarité", num: "2026-052", date: "2026-10-14", obs: "", cree: new Date().toISOString() },
      { id: modId("c"), nom: a[4].nom, type: "Attestation de présence", num: "2026-063", date: "2026-11-03", obs: "", cree: new Date().toISOString() }
    ];
    MOD.absences = [
      { id: modId("b"), groupe: a[1].groupe, semaine: "2026-10-05", nom: a[1].nom, date: "2026-10-07", creneaux: "08:00 – 10:25", motif: "Maladie", just: "Certificat médical", cree: new Date().toISOString() },
      { id: modId("b"), groupe: a[3].groupe, semaine: "2026-11-09", nom: a[3].nom, date: "2026-11-11", creneaux: "10:35 – 13:00", motif: "Retard", just: "", cree: new Date().toISOString() },
      { id: modId("b"), groupe: a[5].groupe, semaine: "2026-11-23", nom: a[5].nom, date: "2026-11-25", creneaux: "13:30 – 15:55", motif: "Convocation", just: "Convocation administrative", cree: new Date().toISOString() }
    ];
  }

  function modSave() {
    try {
      var copie = {};
      Object.keys(MOD).forEach(function (k) { copie[k] = MOD[k]; });
      copie.absences = (MOD.absences || []).filter(function (a) { return !a._import; });
      localStorage.setItem(MOD_KEY, JSON.stringify(copie)); MOD_OK = true; return true;
    }
    catch (e) { MOD_OK = false; MOD_ERR = String((e && e.message) || e); return false; }
  }
  function modId(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function modCount(k) { return (MOD[k] || []).length; }
  function modFlash(m) { MOD_FLASH = m; }
  function modFlashHTML() {
    if (!MOD_FLASH) return "";
    var m = MOD_FLASH; MOD_FLASH = "";
    return '<div class="note" style="margin-bottom:14px">' + icon("shield") + "<div>" + esc(m) + "</div></div>";
  }
  function modStoreNote() {
    if (MOD_OK) return "";
    return '<div class="note warn" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>Enregistrement local indisponible dans ce navigateur.</b> Les saisies resteront en mémoire " +
      "jusqu'au rechargement de la page. Utilisez « Exporter en JSON » pour garder une copie du fichier.</div></div>";
  }

  /* --------------------------------------------------------------- outils */
  function modGroupes() {
    var m = {};
    P.forEach(function (p) { if (p.groupe) m[p.groupe] = 1; });
    return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, "fr", { numeric: true }); });
  }
  function modGroupInfo(code) {
    var r = groupRows(code)[0];
    if (!r) return "";
    return (r.filiere || "") + (r.annee ? " · " + r.annee + " année" : "");
  }
  function fld(label, input, wide) {
    return '<label class="fl' + (wide ? " wide" : "") + '"><span>' + esc(label) + "</span>" + input + "</label>";
  }
  function sel(attrs, options, value, first) {
    var h = '<select ' + attrs + ">";
    if (first) h += '<option value="">' + esc(first) + "</option>";
    options.forEach(function (o) {
      var v = typeof o === "string" ? o : o.v, l = typeof o === "string" ? o : o.l;
      h += '<option value="' + esc(v) + '"' + (String(value) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>";
    });
    return h + "</select>";
  }
  function emptyBlock(title, text) {
    return '<div class="empty"><b>' + esc(title) + "</b>" + esc(text) + "</div>";
  }
  function nomAff(p) {
    var latin = [p.nom, p.prenom].filter(Boolean).join(" ").trim();
    if (latin) return esc(latin);
    var ar = [p.nomAr, p.prenomAr].filter(Boolean).join(" ").trim();
    return ar ? '<span class="ar">' + esc(ar) + "</span>" : "—";
  }
  function dateISO(s) {
    if (!s) return "";
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  }
  function dateAff(s) {
    var iso = dateISO(s);
    if (!iso) return "—";
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function semaineAff(s) {
    var iso = dateISO(s);
    if (!iso) return "—";
    var d = new Date(iso + "T00:00:00");
    var p = iso.split("-");
    return "semaine du " + p[2] + "/" + p[1] + "/" + p[0] + (isNaN(d.getTime()) ? "" : " (" + JOURS[(d.getDay() + 6) % 7] + ")");
  }
  function msgSlot(id) { return '<span class="msg" id="' + id + '"></span>'; }
  function say(id, text) {
    var n = document.getElementById(id);
    if (n) { n.textContent = text; n.className = "msg on"; }
  }

  function modToolbar() {
    return '<div class="toolbar">' +
      '<button class="btn" data-mod="json-export">Exporter en JSON</button>' +
      '<label class="btn" style="cursor:pointer">Importer un JSON' +
      '<input type="file" accept="application/json,.json" data-mod-file="import" hidden></label>' +
      '<span class="spacer"></span>' +
      '<span class="dim" style="font-size:11.5px">Conservé dans ce navigateur, sans Internet</span></div>';
  }

  /* -------------------------------------------------- certificats / attestations */
  function aujFr() {
    var d = new Date();
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear();
  }
  function personneDe(uid) {
    var i = parseInt(uid, 10);
    if (isNaN(i) || i < 0 || i >= P.length) return null;
    return P[i];
  }
  function attDate() { return MODSEL.certDate || aujFr(); }
  function nomFichier(p) {
    return ((p.nom || "") + "_" + (p.prenom || "")).trim().replace(/\s+/g, "_").replace(/[^A-Za-z0-9_-]/g, "") || "stagiaire";
  }
  function estBacPro(p) { return String((p && (p.type || p.cursus)) || "").toLowerCase().indexOf("bac pro") >= 0; }
  function dlAttestations(list, fmt) {
    var ecartes = list.filter(estBacPro).length;
    list = list.filter(function (p) { return !estBacPro(p); });
    if (!list.length) { modFlash("Bac Pro : pas d'attestation de scolarité."); render(); return; }
    try {
      var o = { personnes: list, dateLieu: attDate(), entete: Fiches.enteteBytes() };
      var nm = list.length === 1 ? nomFichier(list[0]) : list.length + "_attestations";
      if (fmt === "pdf") {
        Fiches.pdfAttestations(o).then(function (b) { dlFile(b, "Attestation_scolarite_" + nm + ".pdf"); modFlash("PDF prêt."); render(); })
          .catch(function (err) { modFlash("Erreur PDF : " + ((err && err.message) || err)); render(); });
        modFlash("Préparation du PDF…"); render(); return;
      }
      dlFile(Fiches.docxAttestations(o), "Attestation_scolarite_" + nm + ".docx");
      modFlash((fmt === "pdf" ? "PDF" : "Word") + " de " + list.length + " attestation" + (list.length > 1 ? "s" : "") + " préparé" + (list.length > 1 ? "s" : "") + "." + (ecartes ? " " + ecartes + " élève(s) de Bac Pro exclu(s) : pas d'attestation de scolarité." : ""));
    } catch (err) { modFlash("Erreur : " + ((err && err.message) || err)); }
    render();
  }
  function viewCertificats() {
    var q = String(MODSEL.certQ || "").trim();
    var res = [];
    if (q) {
      var ql = q.toLowerCase();
      for (var i = 0; i < P.length; i++) {
        var p = P[i];
        var t = (p.nom + " " + (p.prenom || "") + " " + (p.cin || "") + " " + (p.massar || "") + " " + (p.groupe || "")).toLowerCase();
        if (t.indexOf(ql) >= 0) { res.push({ p: p, i: i }); if (res.length >= 25) break; }
      }
    }
    var sel = (MODSEL.certSel === 0 || MODSEL.certSel) ? P[parseInt(MODSEL.certSel, 10)] : null;
    var h = '<div class="card"><div class="card-head"><h3>Attestation de scolarité</h3><span class="hint">modèle de l\'établissement · Word et PDF</span></div>' +
      '<p class="dim" style="margin:0 0 12px">Reprise exacte du modèle de l\'établissement (en-tête officiel, corps, pied de page). Les champs viennent de la base ; le niveau suit le type de cycle (TS = cycle Technicien Spécialisé, T = Technicien). La date « Fait le » est saisie à la main.</p>' +
      '<div class="grid2">' +
      fld("Stagiaire (nom, CIN, Massar ou groupe)", '<input type="text" data-mod-sel="certQ" value="' + esc(q) + '" placeholder="ex. EL MOUDDEN ou XX100001">') +
      fld("Fait le", '<input type="text" data-mod-sel="certDate" value="' + esc(attDate()) + '" placeholder="JJ/MM/AAAA">') +
      "</div>";

    if (q && !res.length) h += '<div class="note">Aucun stagiaire ne correspond à « ' + esc(q) + ' ».</div>';

    if (sel) {
      var bp0 = estBacPro(sel);
      h += '<div class="card" style="margin-top:14px;background:rgba(45,212,191,.06)"><div class="card-head"><h3>' + esc(nomAff(sel)) + '</h3><span class="hint">stagiaire sélectionné</span></div>' +
        '<table class="mini"><tbody>' +
        "<tr><th>CIN</th><td>" + esc(sel.cin || "—") + "</td><th>Code Massar</th><td>" + esc(sel.massar || "—") + "</td></tr>" +
        "<tr><th>Groupe</th><td>" + esc(sel.groupe || "—") + "</td><th>Filière</th><td>" + esc(sel.filiere || "—") + "</td></tr>" +
        "<tr><th>Niveau</th><td>" + esc(Fiches.niveauTexte(sel) || "—") + "</td><th>Année</th><td>" + esc(sel.annee || "—") + "</td></tr>" +
        "</tbody></table>" +
        (bp0
          ? '<p class="note" style="margin-top:12px">Bac Pro : pas d\'attestation de scolarité.</p>'
          : '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="att-docx" data-id="' + parseInt(MODSEL.certSel, 10) + '">Télécharger Word</button>' +
            '<button class="btn primary" data-mod="att-pdf" data-id="' + parseInt(MODSEL.certSel, 10) + '">Télécharger PDF</button></div>') +
        "</div>";
    }

    if (res.length) {
      h += '<table class="mini" style="margin-top:12px"><thead><tr><th>Nom et prénom</th><th>CIN</th><th>Code Massar</th><th>Groupe</th><th class="right">Attestation</th></tr></thead><tbody>' +
        res.map(function (r) {
          var p = r.p, bp = estBacPro(p);
          return '<tr data-sel="' + r.i + '"><td>' + esc(nomAff(p)) + "</td><td>" + esc(p.cin || "—") + "</td><td>" + esc(p.massar || "—") + "</td><td>" + esc(p.groupe || "—") +
            '</td><td class="right">' + (bp
              ? '<span class="dim">Bac Pro : pas d\'attestation de scolarité</span>'
              : '<button class="mini-act" data-mod="att-docx" data-id="' + r.i + '">Word</button> ' +
                '<button class="mini-act" data-mod="att-pdf" data-id="' + r.i + '">PDF</button>') + "</td></tr>";
        }).join("") + "</tbody></table>" +
        '<div class="hstack" style="margin-top:12px"><button class="btn" data-mod="att-all-docx">Tout en Word (' + res.filter(function (r) { return !estBacPro(r.p); }).length + ')</button>' +
        '<button class="btn" data-mod="att-all-pdf">Tout en PDF (' + res.filter(function (r) { return !estBacPro(r.p); }).length + ')</button></div>' +
        (res.some(function (r) { return estBacPro(r.p); }) ? '<p class="dim" style="margin-top:8px">Les élèves de Bac Pro sont exclus : pas d\'attestation de scolarité pour ces sections.</p>' : '');
    } else if (!q) {
      h += '<p class="dim" style="margin-top:12px">Saisissez un nom pour afficher les stagiaires, puis choisissez Word ou PDF.</p>';
    }
    return modFlashHTML() + h + "</div>" + modStoreNote();
  }
  function santeFiltre() {
    var q = String(MODSEL.santeQ || "").trim().toLowerCase();
    var g = MODSEL.santeGroupe || "";
    return (MOD.sante || []).filter(function (r) {
      if (g && r.groupe !== g) return false;
      if (!q) return true;
      var t = ((r.nom || "") + " " + (r.cin || "") + " " + (r.massar || "") + " " + (r.motif || "") + " " + (r.suite || "") + " " + (r.date || "")).toLowerCase();
      return t.indexOf(q) >= 0;
    });
  }
  function santeFormHtml() {
    var f = MODSEL.santeForm || {};
    return '<div class="grid2" style="margin-top:6px">' +
      fld("Nom et prénom", '<input type="text" data-mod-fld="nom" value="' + esc(f.nom || "") + '" placeholder="Nom et prénom">') +
      fld("CIN", '<input type="text" data-mod-fld="cin" value="' + esc(f.cin || "") + '">') +
      fld("Code Massar", '<input type="text" data-mod-fld="massar" value="' + esc(f.massar || "") + '">') +
      fld("Groupe", sel('data-mod-fld-sel="groupe"', modGroupes(), f.groupe || "", "— choisir —")) +
      fld("Date de la visite", '<input type="date" data-mod-fld="date" value="' + esc(f.date || "") + '">') +
      fld("Motif", '<input type="text" data-mod-fld="motif" value="' + esc(f.motif || "") + '" placeholder="ex. consultation, urgence…">') +
      fld("Suite / Remarque", '<input type="text" data-mod-fld="suite" value="' + esc(f.suite || "") + '">') +
      "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="sante-add">' +
      (MODSEL.santeEdit ? "Enregistrer la modification" : "Ajouter la visite") + "</button>" +
      (MODSEL.santeEdit ? '<button class="btn" data-mod="sante-cancel">Annuler</button>' : "") +
      "</div>";
  }
  function viewSante() {
    var rows = santeFiltre();
    var tous = MOD.sante || [];
    var h = '<div class="card"><div class="card-head"><h3>Santé scolaire</h3><span class="hint">' + fmt(tous.length) + " visite(s) enregistrée(s)</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Registre tenu à la main : aucune donnée médicale n\'est reprise de la base, et rien n\'est inventé. Les lignes ajoutées restent dans ce navigateur (aucun envoi sur le réseau).</p>' +
      santeFormHtml() +
      '<div class="grid2" style="margin-top:16px">' +
      fld("Rechercher", '<input type="text" data-mod-fld="q" value="' + esc(MODSEL.santeQ || "") + '" placeholder="nom, CIN, Massar, motif…">') +
      fld("Filtrer par groupe", sel('data-mod-fld-sel="g"', modGroupes(), MODSEL.santeGroupe || "", "Tous les groupes")) +
      "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="sante-docx">Word</button>' +
      '<button class="btn primary" data-mod="sante-pdf">PDF</button>' +
      '<button class="btn" disabled title="Le modèle d\'ordonnance n\'a pas encore été fourni">Télécharger ordonnance — en attente du modèle</button></div>';

    if (!tous.length) {
      h += '<div class="note" style="margin-top:14px"><div><b>Aucune donnée pour le moment.</b> Le registre est vide : ajoutez une visite avec le formulaire ci-dessus. Les colonnes sont N° · Nom et prénom · CIN · Code Massar · Date de la visite · Motif · Suite / Remarque.</div></div>';
    } else {
      h += '<table class="mini" style="margin-top:14px"><thead><tr><th>N°</th><th>Nom et prénom</th><th>CIN</th><th>Code Massar</th><th>Date de la visite</th><th>Motif</th><th>Suite / Remarque</th><th class="right"></th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          return "<tr><td>" + (i + 1) + "</td><td>" + esc(r.nom || "—") + "</td><td>" + esc(r.cin || "—") + "</td><td>" + esc(r.massar || "—") +
            "</td><td>" + esc(dateAff(r.date) || "—") + "</td><td>" + esc(r.motif || "—") + "</td><td>" + esc(r.suite || "—") +
            '</td><td class="right"><button class="mini-act" data-mod="sante-edit" data-id="' + esc(r.id) + '">Modifier</button> ' +
            '<button class="mini-act" data-mod="sante-del" data-id="' + esc(r.id) + '">Supprimer</button></td></tr>';
        }).join("") + "</tbody></table>" +
        (rows.length !== tous.length ? '<p class="dim" style="margin-top:8px">' + rows.length + " ligne(s) affichée(s) sur " + tous.length + " (filtre actif).</p>" : "");
    }
    return modFlashHTML() + h + "</div>" + modStoreNote();
  }
  /* --------------------------------------------------------------- stage */
  function normLabel(v) {
    var t = String(v || "").toUpperCase();
    t = t.replace(/[ÀÁÂÃÄÅ]/g, "A").replace(/[ÈÉÊË]/g, "E").replace(/[ÌÍÎÏ]/g, "I")
      .replace(/[ÒÓÔÕÖ]/g, "O").replace(/[ÙÚÛÜ]/g, "U").replace(/Ç/g, "C");
    t = t.replace(/[.,;:!?'"()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
    t = t.replace(/\b(SARL|SA|SAS|STE|SOCIETE)\b/g, "").replace(/\s+/g, " ").trim();
    return t;
  }
  function stageTotalGroupe(code) {
    var n = 0, ppl = (window.DB && window.DB.personnes) || [];
    for (var i = 0; i < ppl.length; i++) if (ppl[i].groupe === code) n++;
    return n;
  }
  function stageResume() {
    var out = [], groupes = modGroupes();
    groupes.forEach(function (g) {
      var total = stageTotalGroupe(g);
      var faits = {};
      (MOD.stage || []).forEach(function (r) {
        if (r.groupe !== g) return;
        if (!String(r.entreprise || "").trim()) return;
        faits[normLabel(r.nom) + "|" + (r.cin || "")] = 1;
      });
      var n = Object.keys(faits).length;
      out.push({ groupe: g, total: total, faits: n, reste: Math.max(0, total - n), pct: total ? Math.round(n * 100 / total) : 0 });
    });
    return out;
  }
  function stageCouleur(pct) { return pct >= 66 ? "#35d9a4" : (pct >= 33 ? "#e8a33d" : "#e0554f"); }
  function stageTop(champ) {
    var m = {};
    (MOD.stage || []).forEach(function (r) {
      var raw = String(r[champ] || "").trim();
      if (!raw) return;
      var k = normLabel(raw);
      if (!k) return;
      if (!m[k]) m[k] = { label: raw, n: 0 };
      m[k].n++;
      if (raw.length > m[k].label.length) m[k].label = raw;
    });
    /* fusion des libelles proches : « SOLAIRE NORD » absorbe par « ENERGIE SOLAIRE NORD » */
    var keys = Object.keys(m);
    keys.forEach(function (a) {
      keys.forEach(function (b) {
        if (a === b || !m[a] || !m[b]) return;
        var ta = a.split(" ").filter(Boolean), tb = b.split(" ").filter(Boolean);
        var sub = ta.every(function (t) { return tb.indexOf(t) >= 0; });
        if (sub && ta.length < tb.length) { m[b].n += m[a].n; delete m[a]; }
      });
    });
    return Object.keys(m).map(function (k) { return m[k]; })
      .sort(function (a, b) { return b.n - a.n || a.label.localeCompare(b.label, "fr"); }).slice(0, 10);
  }
  function stageFiltre() {
    var q = String(MODSEL.stageQ || "").trim().toLowerCase();
    var g = MODSEL.stageGroupe || "";
    return (MOD.stage || []).filter(function (r) {
      if (g && r.groupe !== g) return false;
      if (!q) return true;
      var t = ((r.nom || "") + " " + (r.cin || "") + " " + (r.massar || "") + " " + (r.entreprise || "") + " " + (r.ville || "") + " " + (r.encadrant || "")).toLowerCase();
      return t.indexOf(q) >= 0;
    });
  }
  function stagePeriodeAff(r) {
    var a = dateAff(r.du), b = dateAff(r.au);
    if (!a && !b) return "";
    if (a && b) return a + " → " + b;
    return a || b;
  }
  function stageFormHtml() {
    var f = MODSEL.stageForm || {};
    return '<div class="grid2" style="margin-top:6px">' +
      fld("Nom et prénom", '<input type="text" data-mod-fld2="nom" value="' + esc(f.nom || "") + '">') +
      fld("CIN", '<input type="text" data-mod-fld2="cin" value="' + esc(f.cin || "") + '">') +
      fld("Code Massar", '<input type="text" data-mod-fld2="massar" value="' + esc(f.massar || "") + '">') +
      fld("Groupe", sel('data-mod-fld2-sel="groupe"', modGroupes(), f.groupe || "", "— choisir —")) +
      fld("Entreprise", '<input type="text" data-mod-fld2="entreprise" value="' + esc(f.entreprise || "") + '">') +
      fld("Ville", '<input type="text" data-mod-fld2="ville" value="' + esc(f.ville || "") + '">') +
      fld("Du", '<input type="date" data-mod-fld2="du" value="' + esc(f.du || "") + '">') +
      fld("Au", '<input type="date" data-mod-fld2="au" value="' + esc(f.au || "") + '">') +
      fld("Encadrant", '<input type="text" data-mod-fld2="encadrant" value="' + esc(f.encadrant || "") + '">') +
      fld("Observation", '<input type="text" data-mod-fld2="obs" value="' + esc(f.obs || "") + '">') +
      "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="stage-add">' +
      (MODSEL.stageEdit ? "Enregistrer la modification" : "Ajouter le stage") + "</button>" +
      (MODSEL.stageEdit ? '<button class="btn" data-mod="stage-cancel">Annuler</button>' : "") + "</div>";
  }
  function stageImportHtml() {
    var meta = MOD.stageMeta, prev = MOD.stagePrev, imp = MODSEL.imp, map = MODSEL.impMap || {};
    var h = "";
    if (meta && meta.at) {
      h += '<div class="note" style="margin-top:12px"><div><b>Données importées le ' + esc(meta.at) + '</b>' +
        (meta.fichier ? " — fichier « " + esc(meta.fichier) + " »" : "") +
        (meta.n ? " · " + fmt(meta.n) + " ligne(s)" : "") +
        (prev && prev.rows && prev.rows.length ? ' <button class="mini-act" data-mod="stage-restore">Restaurer la version précédente (' + fmt(prev.rows.length) + ")</button>" : "") +
        "</div></div>";
    }
    h += '<div class="hstack" style="margin-top:14px"><label class="btn" style="cursor:pointer">Importer le fichier de la formation (Excel)' +
      '<input type="file" accept=".xlsx,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/json" data-mod-file="stage" hidden></label>' +
      '<span class="dim" style="font-size:12px">Export Google Forms (.xlsx) accepté directement ; CSV et JSON aussi. Tout reste dans ce navigateur.</span></div>';
    if (!imp) {
      if (map && Object.keys(map).length) {
        h += '<p class="dim" style="margin-top:8px">Correspondance des colonnes déjà enregistrée : le prochain fichier du même modèle sera importé en un clic. <button class="mini-act" data-mod="stage-map-reset">réinitialiser</button></p>';
      }
      return h;
    }
    var cibles = [["nom", "Nom et prénom"], ["cin", "CIN"], ["massar", "Code Massar"], ["groupe", "Groupe"],
      ["entreprise", "Entreprise"], ["ville", "Ville"], ["du", "Du"], ["au", "Au"], ["encadrant", "Encadrant"], ["obs", "Observation"]];
    var savedM = stageMapLoad();
    var memes = savedM && savedM.headers && savedM.headers.join("|") === imp.headers.join("|") && Object.keys(savedM.map || {}).length;
    if (memes && !MODSEL.impEdit) {
      h += '<div class="card" style="margin-top:14px"><div class="card-head"><h3>Fichier reconnu</h3><span class="hint">' +
        imp.rows.length + " ligne(s) · mêmes colonnes que la dernière fois</span></div>" +
        '<p class="dim" style="margin:0 0 10px">La correspondance des colonnes enregistrée est réutilisée : import en un clic.</p>' +
        '<div class="hstack"><button class="btn primary" data-mod="stage-import-ok">Importer ' + imp.rows.length + " ligne(s)</button>" +
        '<button class="btn" data-mod="stage-import-edit">modifier les colonnes</button>' +
        '<button class="btn" data-mod="stage-import-cancel">Annuler</button></div></div>';
      return h;
    }
    h += '<div class="card" style="margin-top:14px"><div class="card-head"><h3>Correspondance des colonnes</h3><span class="hint">' +
      imp.rows.length + " ligne(s) · " + imp.headers.length + " colonne(s)</span></div>" +
      '<div class="grid2">' + cibles.map(function (c) {
        var cur = map[c[0]] == null ? "" : String(map[c[0]]);
        var opts = '<option value="">— ignorer —</option>' + imp.headers.map(function (t, i) {
          return '<option value="' + i + '"' + (cur === String(i) ? " selected" : "") + ">" + esc(t) + "</option>";
        }).join("");
        return fld(c[1], '<select data-mod-map="' + c[0] + '">' + opts + "</select>");
      }).join("") + "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="stage-import-ok">Remplacer les données par ces ' + imp.rows.length + " ligne(s)</button>" +
      '<button class="btn" data-mod="stage-import-cancel">Annuler</button></div>' +
      '<p class="dim" style="margin-top:8px">Les données actuelles sont remplacées ; une copie de la version précédente est gardée pour revenir en arrière. Une colonne laissée sur « — ignorer — » reste vide : rien n\'est inventé.</p></div>';
    return h;
  }
  function viewStage() {
    var rows = stageFiltre();
    var tous = MOD.stage || [];
    var res = stageResume();
    var totG = res.reduce(function (a, r) { return a + r.total; }, 0);
    var totF = res.reduce(function (a, r) { return a + r.faits; }, 0);
    var pctG = totG ? Math.round(totF * 100 / totG) : 0;
    var topE = stageTop("entreprise"), topV = stageTop("ville");

    var h = '<div class="card"><div class="card-head"><h3>Stage — avancement</h3><span class="hint">' +
      fmt(totF) + " / " + fmt(totG) + " · " + pctG + " %</span></div>" +
      '<p class="dim" style="margin:0 0 6px">Un stagiaire « a trouvé son stage » dès qu\'une entreprise est enregistrée pour lui. Les effectifs par groupe viennent de la base ; les stages saisis ou importés restent dans ce navigateur.</p>' +
      '<div class="stat-row" style="margin-top:10px"><div class="stat"><div class="l">Placés</div><div class="v">' + fmt(totF) + '</div></div>' +
      '<div class="stat"><div class="l">Restants</div><div class="v">' + fmt(Math.max(0, totG - totF)) + '</div></div>' +
      '<div class="stat"><div class="l">Avancement</div><div class="v">' + pctG + ' %</div></div></div>' +
      '<div class="flask-grid">' + res.map(function (r) {
        return '<div class="flask-cell"><div class="flask"><i style="height:' + r.pct + '%;background:' + stageCouleur(r.pct) + '"></i>' +
          '<b>' + r.pct + '%</b></div><div class="flask-lbl">' + esc(r.groupe) + '</div>' +
          '<div class="flask-sub">' + r.faits + "/" + r.total + '</div></div>';
      }).join("") + "</div></div>";

    h += '<div class="grid2" style="margin-top:16px">' +
      '<div class="card"><div class="card-head"><h3>Entreprises</h3><span class="hint">top 10</span></div>' +
      (topE.length ? '<table class="mini"><tbody>' + topE.map(function (e) {
        return "<tr><td>" + esc(e.label) + '</td><td class="right">' + e.n + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="dim">Aucune entreprise enregistrée.</p>') + "</div>" +
      '<div class="card"><div class="card-head"><h3>Villes</h3><span class="hint">top 10</span></div>' +
      (topV.length ? '<table class="mini"><tbody>' + topV.map(function (e) {
        return "<tr><td>" + esc(e.label) + '</td><td class="right">' + e.n + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="dim">Aucune ville enregistrée.</p>') + "</div></div>";

    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h3>Registre des stages</h3><span class="hint">' + fmt(tous.length) + " ligne(s)</span></div>" +
      stageFormHtml() +
      '<div class="grid2" style="margin-top:16px">' +
      fld("Rechercher", '<input type="text" data-mod-fld2="q" value="' + esc(MODSEL.stageQ || "") + '" placeholder="nom, entreprise, ville…">') +
      fld("Filtrer par groupe", sel('data-mod-fld2-sel="g"', modGroupes(), MODSEL.stageGroupe || "", "Tous les groupes")) +
      "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="stage-docx">Word</button>' +
      '<button class="btn primary" data-mod="stage-pdf">PDF</button></div>' +
      stageImportHtml();

    if (!tous.length) {
      h += '<div class="note" style="margin-top:14px"><div><b>Aucune donnée pour le moment.</b> Le registre est vide : ajoutez un stage à la main, ou importez le fichier CSV des réponses Google Forms (la correspondance des colonnes se règle à l\'import).</div></div>';
    } else {
      h += '<table class="mini" style="margin-top:14px"><thead><tr><th>N°</th><th>Nom et prénom</th><th>CIN</th><th>Code Massar</th><th>Entreprise</th><th>Ville</th><th>Période (du / au)</th><th>Encadrant</th><th>Observation</th><th class="right"></th></tr></thead><tbody>' +
        rows.map(function (r, i) {
          return "<tr><td>" + (i + 1) + "</td><td>" + esc(r.nom || "—") + "</td><td>" + esc(r.cin || "—") + "</td><td>" + esc(r.massar || "—") +
            "</td><td>" + esc(r.entreprise || "—") + "</td><td>" + esc(r.ville || "—") + "</td><td>" + esc(stagePeriodeAff(r)) + "</td><td>" + esc(r.encadrant || "—") + "</td><td>" + esc(r.obs || "") +
            '</td><td class="right"><button class="mini-act" data-mod="stage-edit" data-id="' + esc(r.id) + '">Modifier</button> ' +
            '<button class="mini-act" data-mod="stage-del" data-id="' + esc(r.id) + '">Supprimer</button></td></tr>';
        }).join("") + "</tbody></table>" +
        (rows.length !== tous.length ? '<p class="dim" style="margin-top:8px">' + rows.length + " ligne(s) affichée(s) sur " + tous.length + ".</p>" : "");
    }
    return modFlashHTML() + h + "</div>" + modStoreNote();
  }
  function semaineLundi(v) {
    if (v) return v;
    if (typeof Fiches !== "undefined" && Fiches.lundiProchain) return Fiches.lundiProchain();
    var d = new Date(); d.setHours(12, 0, 0, 0);
    var j = d.getDay(); var add = (j === 1) ? 7 : (8 - j) % 7 || 7;
    d.setDate(d.getDate() + add);
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function dlFile(bytes, name) {
    if (!window.ExportDoc || !ExportDoc.download) throw new Error("ExportDoc indisponible");
    ExportDoc.download(bytes, name);
  }
  function anneeGroupe(code) {
    var c1 = 0, c2 = 0, ppl = (window.DB && window.DB.personnes) || [];
    for (var i = 0; i < ppl.length; i++) {
      if (ppl[i].groupe !== code) continue;
      var a = ppl[i].annee || "";
      if (/^1/.test(a)) c1++; else if (/^2/.test(a)) c2++;
    }
    if (!c1 && !c2) return "";
    return c1 >= c2 ? "1" : "2";
  }
  function groupesAnnee(n) {
    return modGroupes().filter(function (g) { return anneeGroupe(g) === n; });
  }
  function numSemaine(s) {
    return MODSEL.absNumEdit ? parseInt(MODSEL.absNum, 10) : Fiches.semaineNum(s);
  }
  function dlAbsence(groupes, fmt, suffixe) {
    var s = semaineLundi(MODSEL.absSemaine), n = numSemaine(s);
    groupes = (groupes || []).filter(Boolean);
    if (!groupes.length) { modFlash("Choisissez au moins un groupe."); render(); return; }
    var tag = suffixe || (groupes.length === 1 ? groupes[0] : groupes.length + "_groupes");
    var base = "Feuille_absence_" + String(tag).replace(/[^A-Za-z0-9_-]/g, "") + "_" + s;
    try {
      if (fmt === "pdf") {
        modFlash("Préparation du PDF (" + groupes.length + " page(s))…");
        render();
        Fiches.pdfAbsence({ groupes: groupes, semaine: s, num: n }).then(function (b) {
          dlFile(b, base + ".pdf");
          modFlash("PDF prêt : " + groupes.length + " page(s), semaine " + semaineAff(s) + " · S" + n + ".");
          render();
        }).catch(function (err) {
          modFlash("Erreur PDF : " + ((err && err.message) || err));
          render();
        });
      } else {
        dlFile(Fiches.docxAbsence({ groupes: groupes, semaine: s, num: n }), base + ".docx");
        modFlash("Word prêt : " + groupes.length + " page(s), semaine " + semaineAff(s) + " · S" + n + ".");
        render();
      }
    } catch (err) { modFlash("Erreur : " + ((err && err.message) || err)); render(); }
  }
  function viewAbsences() {
    var groupes = modGroupes();
    var g = MODSEL.absGroupe || "";
    var s = semaineLundi(MODSEL.absSemaine);
    var h = '<div class="card"><div class="card-head"><h3>Feuille d\'absence hebdomadaire</h3><span class="hint">une page A4 paysage par groupe</span></div>' +
      '<p class="dim" style="margin:0 0 12px">Le document reprend le modèle de l\'établissement : 24 lignes, colonnes du lundi au samedi, lignes CODE MODULE, FORMATEUR et EMARGEMENT, article 16. Les noms viennent de la base, les internes sont marqués (Interne). Aucune ligne n\'est inventée.</p>' +
      '<div class="grid2">' +
      fld("Groupe", sel('data-mod-sel="absGroupe"', groupes, g, "— choisir —")) +
      fld("Semaine du (lundi)", '<input type="date" data-mod-sel="absSemaine" value="' + esc(s) + '">') +
      fld("Numéro de semaine (calculé)", (MODSEL.absNumEdit
        ? '<input type="text" data-mod-sel="absNum" value="' + esc(MODSEL.absNum || Fiches.semaineNum(s)) + '"> <button class="mini-act" data-mod="abs-num-auto">recalculer</button>'
        : '<input type="text" value="S' + esc(Fiches.semaineNum(s)) + '" readonly> <button class="mini-act" data-mod="abs-num-edit">modifier</button>')) +
      "</div>";
    if (g) {
      var rows = Fiches.personnesDe(g);
      h += '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="abs-docx">Word — ' + esc(g) + "</button>" +
        '<button class="btn primary" data-mod="abs-pdf">PDF — ' + esc(g) + "</button></div>" +
        '<p class="dim" style="margin-top:10px">' + rows.length + " stagiaire" + (rows.length > 1 ? "s" : "") + " dans " + esc(g) + ", sur 24 lignes. Niveau : " + esc(Fiches.niveauTexte(g)) + ".</p>";
    }
    /* registre des absences importées (etab.js) : les lignes du fichier de
       l'établissement, filtrées sur le groupe choisi ci-dessus. */
    var impA = (window.ETAB ? ETAB.absencesImportees() : []);
    if (impA.length) {
      var lstA = impA.filter(function (a) { return !g || a.groupe === g; }).sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      });
      var heures = lstA.reduce(function (t, a) { return t + (parseFloat(String(a.creneaux || "").replace(",", ".")) || 0); }, 0);
      h += '<div class="card" style="margin-top:16px"><div class="card-head"><h3>Absences importées</h3>' +
        '<span class="hint">' + fmt(lstA.length) + " ligne(s)" + (g ? " · groupe " + esc(g) : "") + "</span></div>" +
        '<p class="dim" style="margin:0 0 12px">Lignes apportées par les fichiers importés dans « Import Excel ». ' +
        "Elles ne modifient pas la feuille imprimée : elles servent de registre et de justificatif.</p>" +
        (lstA.length
          ? '<div class="table-wrap"><table class="mini"><thead><tr><th>Date</th><th>Stagiaire</th><th>Groupe</th>' +
            "<th>Créneaux / heures</th><th>Motif</th><th>Justification</th></tr></thead><tbody>" +
            lstA.slice(0, 60).map(function (a) {
              return "<tr><td>" + esc(dateCourte(a.date)) + "</td><td>" + esc(a.nom) + "</td><td>" + esc(a.groupe || "—") +
                "</td><td>" + esc(a.creneaux || "—") + "</td><td>" + esc(a.motif || "") + "</td><td>" + esc(a.just || "—") + "</td></tr>";
            }).join("") + "</tbody></table></div>" +
            (lstA.length > 60 ? '<p class="dim">Aperçu limité à 60 lignes sur ' + fmt(lstA.length) + ".</p>" : "") +
            '<p class="dim" style="margin:10px 0 0">Total saisi : ' + fmt(Math.round(heures * 10) / 10) + " heure(s) sur " +
            fmt(lstA.length) + " absence(s).</p>"
          : '<div class="empty"><b>Aucune absence importée pour ce groupe</b>Choisissez un autre groupe, ou importez un fichier d\'absences.</div>') +
        "</div>";
    }
    var g1 = groupesAnnee("1"), g2 = groupesAnnee("2");
    h += '<div class="hstack" style="margin-top:16px"><button class="btn" data-mod="abs-all-docx">Tous les groupes — Word</button>' +
      '<button class="btn" data-mod="abs-all-pdf">Tous les groupes — PDF</button></div>' +
      '<div class="hstack" style="margin-top:10px"><button class="btn" data-mod="abs-an1-docx">1ère année — Word (' + g1.length + ')</button>' +
      '<button class="btn" data-mod="abs-an1-pdf">1ère année — PDF (' + g1.length + ')</button>' +
      '<button class="btn" data-mod="abs-an2-docx">2ème année — Word (' + g2.length + ')</button>' +
      '<button class="btn" data-mod="abs-an2-pdf">2ème année — PDF (' + g2.length + ')</button></div>' +
      '<p class="dim" style="margin-top:8px">1ère année : ' + esc(g1.join(", ")) + '<br>2ème année : ' + esc(g2.join(", ")) + '</p></div>';
    return modFlashHTML() + h + modStoreNote();
  }
  function viewInternes() {
    var groupes = modGroupes();
    var g = MODSEL.intGroupe || "";
    var list = g ? (g === "*" ? null : [g]) : null;
    var n = Fiches.internesRows(g && g !== "*" ? g : null).length;
    var h = '<div class="card"><div class="card-head"><h3>Liste des internes</h3><span class="hint">' + fmt(n) + " internes</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Colonnes : N° · Nom et prénom · CIN · Code Massar · Chambre · Observation. La chambre vient du fichier INTERNAT ; le CIN du fichier ADMIS (rapproché par le code Massar, sinon par le nom). Une ligne sans CIN reste vide et porte la mention « à vérifier » dans l\'observation.</p>' +
      '<div class="grid2">' + fld("Groupe", sel('data-mod-sel="intGroupe"', groupes, g, "Tous les groupes")) + "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="int-docx">Word</button>' +
      '<button class="btn primary" data-mod="int-pdf">PDF</button></div>';
    var rows = Fiches.internesRows(g && g !== "*" ? g : null);
    h += '<table class="mini" style="margin-top:14px"><thead><tr><th>N°</th><th>Nom et prénom</th><th>Groupe</th><th>CIN</th><th>Code Massar</th><th>Chambre</th><th>Observation</th></tr></thead><tbody>' +
      rows.slice(0, 40).map(function (r, i) {
        var nm = ((r.Nom || "") + " " + (r.Prénom || "")).trim();
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(nm) + "</td><td>" + esc(r.Groupe || "—") +
          "</td><td>" + (r.CIN ? esc(r.CIN) : '<span class="dim">à vérifier</span>') +
          "</td><td>" + esc(r["Code Massar"] || "—") + "</td><td>" + esc(r.Chambre || "—") + "</td><td>" + esc(Fiches.interneObs(r) || "") + "</td></tr>";
      }).join("") + "</tbody></table>" + (rows.length > 40 ? '<p class="dim">Aperçu limité à 40 lignes ; l\'export contient les ' + rows.length + " lignes.</p>" : "");
    return modFlashHTML() + h + "</div>" + modStoreNote();
  }
  /* -------------------------------------------------------------- données */
  /* ------------------------------------------------- lecture des fichiers */
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function bytesToStr(b) { return new TextDecoder("utf-8").decode(b); }

  function zipEntries(buf) {
    var b = new Uint8Array(buf), i, eocd = -1;
    for (i = b.length - 22; i >= 0 && i > b.length - 70000; i--) { if (u32(b, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error("archive ZIP illisible");
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), out = {};
    for (i = 0; i < n; i++) {
      if (u32(b, off) !== 0x02014b50) break;
      var method = u16(b, off + 10), csize = u32(b, off + 20), usize = u32(b, off + 24);
      var nlen = u16(b, off + 28), elen = u16(b, off + 30), clen = u16(b, off + 32);
      var lho = u32(b, off + 42);
      var name = bytesToStr(b.subarray(off + 46, off + 46 + nlen));
      var lnameLen = u16(b, lho + 26), lextraLen = u16(b, lho + 28);
      var dstart = lho + 30 + lnameLen + lextraLen;
      out[name] = { method: method, data: b.subarray(dstart, dstart + csize), size: usize };
      off += 46 + nlen + elen + clen;
    }
    return out;
  }

  function inflateRaw(bytes) {
    if (typeof DecompressionStream === "undefined") {
      return Promise.reject(new Error("ce navigateur ne sait pas lire le format Excel (.xlsx) ; exportez en CSV"));
    }
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }

  function zipRead(entries, name) {
    var e = entries[name];
    if (!e) return Promise.resolve(null);
    if (e.method === 0) return Promise.resolve(e.data);
    return inflateRaw(e.data);
  }

  function xmlText(bytes) { return new DOMParser().parseFromString(bytesToStr(bytes), "application/xml"); }

  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(String(ref || "").toUpperCase());
    if (!m) return -1;
    var s = m[1], n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
  }

  function xlsxRows(buf) {
    var entries = zipEntries(buf);
    return Promise.all([
      zipRead(entries, "xl/sharedStrings.xml"),
      zipRead(entries, "xl/worksheets/sheet1.xml")
    ]).then(function (res) {
      var shared = [];
      if (res[0]) {
        var ds = xmlText(res[0]);
        var sis = ds.getElementsByTagName("si");
        for (var i = 0; i < sis.length; i++) {
          var ts = sis[i].getElementsByTagName("t"), t = "";
          for (var j = 0; j < ts.length; j++) t += ts[j].textContent || "";
          shared.push(t);
        }
      }
      if (!res[1]) throw new Error("feuille de calcul introuvable dans le fichier Excel");
      var dx = xmlText(res[1]);
      var rowsEl = dx.getElementsByTagName("row"), out = [];
      for (var r = 0; r < rowsEl.length; r++) {
        var cells = rowsEl[r].getElementsByTagName("c"), line = [];
        for (var c = 0; c < cells.length; c++) {
          var cell = cells[c], ci = colIndex(cell.getAttribute("r"));
          if (ci < 0) ci = line.length;
          var type = cell.getAttribute("t"), val = "";
          if (type === "s") {
            var v = cell.getElementsByTagName("v")[0];
            val = v ? (shared[parseInt(v.textContent, 10)] || "") : "";
          } else if (type === "inlineStr") {
            var is = cell.getElementsByTagName("t")[0];
            val = is ? (is.textContent || "") : "";
          } else {
            var v2 = cell.getElementsByTagName("v")[0];
            val = v2 ? (v2.textContent || "") : "";
          }
          while (line.length < ci) line.push("");
          line[ci] = String(val).trim();
        }
        out.push(line);
      }
      return out.filter(function (l) { return l.join("").trim().length > 0; });
    });
  }

  /* ------------------------------------------------ import du fichier stage */
  var STAGE_MAP_KEY = "sgs.stage.map.v1";
  function stageMapLoad() {
    try { return JSON.parse(localStorage.getItem(STAGE_MAP_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function stageMapSave(m) {
    try { localStorage.setItem(STAGE_MAP_KEY, JSON.stringify(m || {})); } catch (e) { }
  }
  function stageImport(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () { stageImportBytes(fr.result, file.name); };
    fr.onerror = function () { modFlash("Lecture du fichier impossible."); render(); };
    fr.readAsArrayBuffer(file);
  }
  function stageImportBytes(buf, name) {
    var nomF = String(name || "").toLowerCase();
    var b = new Uint8Array(buf);
    var isZip = b.length > 3 && b[0] === 0x50 && b[1] === 0x4B;
    var isJson = nomF.indexOf(".json") > 0;
    var done = function (headers, rows) {
      if (!headers.length || !rows.length) {
        modFlash("Fichier non exploitable : aucune ligne de données trouvée. Les données actuelles sont conservées.");
        render(); return;
      }
      MODSEL.imp = { headers: headers, rows: rows, fichier: name };
      var saved = stageMapLoad();
      MODSEL.impMap = (saved && saved.headers && saved.headers.join("|") === headers.join("|")) ? Object.assign({}, saved.map) : {};
      if (!Object.keys(MODSEL.impMap).length) {
        var guess = { nom: /nom|name|stagiaire|pr[eé]nom/i, cin: /cin/i, massar: /massar|masar/i,
          groupe: /groupe|classe|section/i, entreprise: /entreprise|soci[eé]t[eé]|organisme|structure|ste/i,
          ville: /ville|city|localit/i, du: /^du$|d[eé]but|start/i, au: /^au$|fin|end/i,
          encadrant: /encadrant|tuteur|responsable|ma[iî]tre/i, obs: /observation|remarque|note/i };
        headers.forEach(function (hh, i) {
          Object.keys(guess).forEach(function (k) {
            if (MODSEL.impMap[k] == null && guess[k].test(hh)) MODSEL.impMap[k] = String(i);
          });
        });
      }
      modFlash(rows.length + " ligne(s) lues dans « " + name + " ». Vérifiez la correspondance, puis validez.");
      render();
    };
    if (isZip) {
      var pr;
      try { pr = xlsxRows(buf); }
      catch (err0) {
        modFlash("Fichier Excel illisible : " + ((err0 && err0.message) || err0) + ". Les données actuelles sont conservées.");
        render(); return;
      }
      pr.then(function (all) {
        if (!all.length) { done([], []); return; }
        var headers = all[0].map(function (h, i) { return String(h || ("Colonne " + (i + 1))).trim(); });
        done(headers, all.slice(1));
      }).catch(function (err) {
        modFlash("Fichier Excel illisible : " + ((err && err.message) || err) + ". Les données actuelles sont conservées.");
        render();
      });
      return;
    }
    var txt = bytesToStr(b);
    if (isJson) {
      try {
        var arr = JSON.parse(txt);
        if (!(Object.prototype.toString.call(arr) === "[object Array]")) arr = arr.rows || arr.data || [];
        var keys = {};
        arr.forEach(function (o) { Object.keys(o || {}).forEach(function (k) { keys[k] = 1; }); });
        var headers = Object.keys(keys);
        var rows = arr.map(function (o) { return headers.map(function (k) { return o[k] == null ? "" : String(o[k]); }); });
        done(headers, rows);
      } catch (err) {
        modFlash("JSON illisible : " + ((err && err.message) || err) + ". Les données actuelles sont conservées.");
        render();
      }
      return;
    }
    var all = stageSplitCsv(txt);
    if (!all.length) { done([], []); return; }
    done(all[0].map(function (h, i) { return String(h || ("Colonne " + (i + 1))).trim(); }), all.slice(1));
  }
  function stageApplyImport() {
    var imp = MODSEL.imp;
    if (!imp) return;
    var map = MODSEL.impMap || {};
    var rows = [], sansNom = 0;
    imp.rows.forEach(function (cells) {
      var o = { id: modId("st") };
      Object.keys(map).forEach(function (k) {
        var idx = parseInt(map[k], 10);
        if (!isNaN(idx) && cells[idx] != null) o[k] = String(cells[idx]).trim();
      });
      if (!String(o.nom || "").trim()) { sansNom++; return; }
      o.nom = o.nom.replace(/\s+/g, " ");
      if (!o.groupe) {
        var ppl = (window.DB && window.DB.personnes) || [];
        for (var j = 0; j < ppl.length; j++) {
          if (normLabel(ppl[j].nom + " " + (ppl[j].prenom || "")) === normLabel(o.nom)) { o.groupe = ppl[j].groupe; break; }
        }
      }
      rows.push(o);
    });
    if (!rows.length) {
      modFlash("Import annulé : aucune ligne avec un nom. Les données actuelles sont conservées.");
      render(); return;
    }
    MOD.stagePrev = { rows: MOD.stage || [], meta: MOD.stageMeta || null };
    MOD.stage = rows;
    var d = new Date();
    MOD.stageMeta = { at: ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear() +
      " à " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2), fichier: imp.fichier || "", n: rows.length };
    stageMapSave({ headers: imp.headers, map: map });
    MODSEL.imp = null;
    MODSEL.impEdit = false;
    modSave();
    modFlash(rows.length + " ligne(s) importée(s)" + (sansNom ? " · " + sansNom + " ligne(s) sans nom ignorée(s)" : "") + ".");
    render();
  }
  function modDatalist() {
    var opts = P.filter(function (p) { return (p.nom || p.nomAr); }).map(function (p) {
      var l = [p.nom, p.prenom].filter(Boolean).join(" ").trim() || [p.nomAr, p.prenomAr].filter(Boolean).join(" ");
      return '<option value="' + esc(l) + '"></option>';
    });
    return '<datalist id="dl-stagiaires">' + opts.join("") + "</datalist>";
  }

  function modExportJSON() {
    var data = { version: 1, application: "SGS ASRI — gestion de la scolarité Établissement de formation professionnelle 2026/2027", exporte: new Date().toISOString(), modules: MOD };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    var d = new Date();
    var stamp = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    a.href = url; a.download = "modules-sgs-" + stamp + ".json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    modFlash("Copie enregistrée : certificats " + MOD.certificats.length + ", séances " + MOD.emploi.length +
      ", actualités " + MOD.actualites.length + ", absences " + MOD.absences.length + ".");
    render();
  }

  function modImportJSON(file) {
    if (!file) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var o = JSON.parse(String(fr.result || "{}"));
        var m = o.modules || o;
        var n = 0;
        ["certificats", "emploi", "actualites", "absences"].forEach(function (k) {
          if (Object.prototype.toString.call(m[k]) === "[object Array]") { MOD[k] = m[k]; n += m[k].length; }
        });
        modSave();
        modFlash("Import terminé : " + n + " ligne(s) reprises du fichier " + (file.name || "") + ".");
        render();
      } catch (e) {
        modFlash("Fichier illisible : " + ((e && e.message) || e));
        render();
      }
    };
    fr.readAsText(file);
  }

  /* ------------------------------------------------------------- écouteurs */
  function modClick(e) {
    var rowSel = e.target.closest("[data-sel]");
    if (rowSel && !e.target.closest("[data-mod]")) {
      MODSEL.certSel = parseInt(rowSel.getAttribute("data-sel"), 10);
      render(); return;
    }
    var b0 = e.target.closest("[data-mod]");
    if (b0) {
      var a0 = b0.getAttribute("data-mod");
      if (a0 === "att-docx" || a0 === "att-pdf") {
        var pp = personneDe(b0.getAttribute("data-id"));
        if (pp) dlAttestations([pp], a0 === "att-pdf" ? "pdf" : "docx");
        return;
      }
      if (a0 === "att-all-docx" || a0 === "att-all-pdf") {
        var q = String(MODSEL.certQ || "").trim().toLowerCase();
        var lst = q ? P.filter(function (x) {
          var t = (x.nom + " " + (x.prenom || "") + " " + (x.cin || "") + " " + (x.massar || "") + " " + (x.groupe || "")).toLowerCase();
          return t.indexOf(q) >= 0;
        }) : [];
        dlAttestations(lst, a0 === "att-all-pdf" ? "pdf" : "docx");
        return;
      }
      if (a0 === "stage-add") {
        var f2 = MODSEL.stageForm || {};
        if (!String(f2.nom || "").trim()) { modFlash("Le nom et prénom est obligatoire."); render(); return; }
        if (MODSEL.stageEdit) {
          MOD.stage = (MOD.stage || []).map(function (r) { return r.id === MODSEL.stageEdit ? Object.assign({}, r, f2) : r; });
          modFlash("Ligne modifiée."); MODSEL.stageEdit = "";
        } else {
          MOD.stage = (MOD.stage || []).concat([Object.assign({ id: modId("st") }, f2)]);
          modFlash("Stage ajouté au registre.");
        }
        MODSEL.stageForm = {}; modSave(); render(); return;
      }
      if (a0 === "stage-cancel") { MODSEL.stageEdit = ""; MODSEL.stageForm = {}; render(); return; }
      if (a0 === "stage-edit") {
        var sid = b0.getAttribute("data-id");
        var sr = (MOD.stage || []).filter(function (r) { return r.id === sid; })[0];
        if (sr) { MODSEL.stageEdit = sid; MODSEL.stageForm = Object.assign({}, sr); }
        render(); return;
      }
      if (a0 === "stage-del") {
        var did2 = b0.getAttribute("data-id");
        MOD.stage = (MOD.stage || []).filter(function (r) { return r.id !== did2; });
        if (MODSEL.stageEdit === did2) { MODSEL.stageEdit = ""; MODSEL.stageForm = {}; }
        modSave(); modFlash("Ligne supprimée."); render(); return;
      }
      if (a0 === "stage-import-cancel") { MODSEL.imp = null; MODSEL.impMap = {}; MODSEL.impEdit = false; render(); return; }
      if (a0 === "stage-import-ok") { stageApplyImport(); return; }
      if (a0 === "stage-import-edit") { MODSEL.impEdit = true; render(); return; }
      if (a0 === "stage-map-reset") { stageMapSave({}); modFlash("Correspondance effacée."); render(); return; }
      if (a0 === "stage-restore") {
        if (!MOD.stagePrev) { modFlash("Aucune version précédente."); render(); return; }
        var cur = { rows: MOD.stage || [], meta: MOD.stageMeta || null };
        MOD.stage = MOD.stagePrev.rows || [];
        MOD.stageMeta = MOD.stagePrev.meta || null;
        MOD.stagePrev = cur;
        modSave(); modFlash("Version précédente restaurée."); render(); return;
      }
      if (a0 === "stage-docx" || a0 === "stage-pdf") {
        var list2 = stageFiltre().map(function (r) {
          return { nom: r.nom || "", cin: r.cin || "", massar: r.massar || "", entreprise: r.entreprise || "", ville: r.ville || "",
            du: dateAff(r.du) || "", au: dateAff(r.au) || "", encadrant: r.encadrant || "", obs: r.obs || "" };
        });
        var opt2 = { rows: list2, groupe: MODSEL.stageGroupe || "", dateExtraction: aujFr(), resume: stageResume() };
        var tag2 = "Suivi_stages_" + (MODSEL.stageGroupe || "tous_les_groupes") + "_" + new Date().toISOString().slice(0, 10);
        try {
          if (a0 === "stage-pdf") {
            modFlash("Préparation du PDF…"); render();
            Fiches.pdfStage(opt2).then(function (b) { dlFile(b, tag2 + ".pdf"); modFlash("PDF prêt."); render(); })
              .catch(function (err) { modFlash("Erreur PDF : " + ((err && err.message) || err)); render(); });
            return;
          }
          dlFile(Fiches.docxStage(opt2), tag2 + ".docx");
          modFlash("Word prêt : " + list2.length + " ligne(s)."); render();
        } catch (err) { modFlash("Erreur : " + ((err && err.message) || err)); render(); }
        return;
      }
      if (a0 === "sante-add") {
        var f = MODSEL.santeForm || {};
        if (!String(f.nom || "").trim()) { modFlash("Le nom et prénom est obligatoire."); render(); return; }
        if (MODSEL.santeEdit) {
          MOD.sante = (MOD.sante || []).map(function (r) { return r.id === MODSEL.santeEdit ? Object.assign({}, r, f) : r; });
          modFlash("Ligne modifiée."); MODSEL.santeEdit = "";
        } else {
          MOD.sante = (MOD.sante || []).concat([Object.assign({ id: modId("sa") }, f)]);
          modFlash("Visite ajoutée au registre.");
        }
        MODSEL.santeForm = {}; modSave(); render(); return;
      }
      if (a0 === "sante-cancel") { MODSEL.santeEdit = ""; MODSEL.santeForm = {}; render(); return; }
      if (a0 === "sante-edit") {
        var rid = b0.getAttribute("data-id");
        var rr = (MOD.sante || []).filter(function (r) { return r.id === rid; })[0];
        if (rr) { MODSEL.santeEdit = rid; MODSEL.santeForm = Object.assign({}, rr); }
        render(); return;
      }
      if (a0 === "sante-del") {
        var did = b0.getAttribute("data-id");
        MOD.sante = (MOD.sante || []).filter(function (r) { return r.id !== did; });
        if (MODSEL.santeEdit === did) { MODSEL.santeEdit = ""; MODSEL.santeForm = {}; }
        modSave(); modFlash("Ligne supprimée."); render(); return;
      }
      if (a0 === "sante-docx" || a0 === "sante-pdf") {
        var list = santeFiltre().map(function (r) {
          return { nom: r.nom || "", cin: r.cin || "", massar: r.massar || "", date: dateAff(r.date) || "", motif: r.motif || "", suite: r.suite || "" };
        });
        var opt = { rows: list, groupe: MODSEL.santeGroupe || "", dateExtraction: aujFr() };
        var tag = "Sante_scolaire_" + (MODSEL.santeGroupe || "tous_les_groupes") + "_" + new Date().toISOString().slice(0, 10);
        try {
          if (a0 === "sante-pdf") {
            modFlash("Préparation du PDF…"); render();
            Fiches.pdfSante(opt).then(function (b) { dlFile(b, tag + ".pdf"); modFlash("PDF prêt."); render(); })
              .catch(function (err) { modFlash("Erreur PDF : " + ((err && err.message) || err)); render(); });
            return;
          }
          dlFile(Fiches.docxSante(opt), tag + ".docx");
          modFlash("Word prêt : " + list.length + " ligne(s)."); render();
        } catch (err) { modFlash("Erreur : " + ((err && err.message) || err)); render(); }
        return;
      }
      if (a0 === "abs-num-edit") { MODSEL.absNumEdit = true; MODSEL.absNum = Fiches.semaineNum(semaineLundi(MODSEL.absSemaine)); render(); return; }
      if (a0 === "abs-num-auto") { MODSEL.absNumEdit = false; MODSEL.absNum = ""; render(); return; }
      if (a0 === "abs-docx" || a0 === "abs-pdf") {
        dlAbsence([MODSEL.absGroupe || ""], a0 === "abs-pdf" ? "pdf" : "docx"); return;
      }
      if (a0 === "abs-all-docx" || a0 === "abs-all-pdf") {
        dlAbsence(modGroupes(), a0 === "abs-all-pdf" ? "pdf" : "docx", "tous_les_groupes"); return;
      }
      if (a0 === "abs-an1-docx" || a0 === "abs-an1-pdf") {
        dlAbsence(groupesAnnee("1"), a0 === "abs-an1-pdf" ? "pdf" : "docx", "1ere_annee"); return;
      }
      if (a0 === "abs-an2-docx" || a0 === "abs-an2-pdf") {
        dlAbsence(groupesAnnee("2"), a0 === "abs-an2-pdf" ? "pdf" : "docx", "2eme_annee"); return;
      }
      if (a0 === "int-docx" || a0 === "int-pdf") {
        try {
          var o = { groupes: (MODSEL.intGroupe && MODSEL.intGroupe !== "*") ? [MODSEL.intGroupe] : null };
          var tagi = (MODSEL.intGroupe && MODSEL.intGroupe !== "*") ? MODSEL.intGroupe : "tous_les_groupes";
          if (a0 === "int-pdf") {
            Fiches.pdfInternes(o).then(function (b) { dlFile(b, "Liste_internes_" + tagi + ".pdf"); modFlash("PDF prêt."); render(); })
              .catch(function (err) { modFlash("Erreur PDF : " + ((err && err.message) || err)); render(); });
            modFlash("Préparation du PDF…"); render(); return;
          }
          dlFile(Fiches.docxInternes(o), "Liste_internes_" + tagi + ".docx");
          modFlash("Liste des internes préparée.");
        } catch (err) { modFlash("Erreur : " + ((err && err.message) || err)); }
        render(); return;
      }
    }
    var b = e.target.closest("[data-mod]");
    if (!b) return;
    var act = b.getAttribute("data-mod"), id = b.getAttribute("data-id"), i;

    if (act === "json-export") { e.preventDefault(); modExportJSON(); return; }

    if (act === "cert-add") {
      e.preventDefault();
      var nom = ($("#cert-nom") || {}).value || "", type = ($("#cert-type") || {}).value || "";
      var num = ($("#cert-num") || {}).value || "", date = ($("#cert-date") || {}).value || "";
      var obs = ($("#cert-obs") || {}).value || "";
      if (!nom.trim()) return say("cert-msg", "Indiquez le stagiaire concerné.");
      if (!type) return say("cert-msg", "Choisissez le type de document.");
      if (!date) return say("cert-msg", "Indiquez la date d'émission.");
      MOD.certificats.push({ id: modId("c"), nom: nom.trim(), type: type, num: num.trim(), date: date, obs: obs.trim(), cree: new Date().toISOString() });
      modSave(); modFlash("Document ajouté au registre."); render(); return;
    }
    if (act === "cert-del") {
      e.preventDefault();
      MOD.certificats = MOD.certificats.filter(function (r) { return r.id !== id; });
      modSave(); modFlash("Ligne supprimée."); render(); return;
    }
    if (act === "edt-add") {
      e.preventDefault();
      var jour = ($("#edt-jour") || {}).value || "", deb = ($("#edt-debut") || {}).value || "";
      var fin = ($("#edt-fin") || {}).value || "", mat = ($("#edt-matiere") || {}).value || "";
      var form = ($("#edt-formateur") || {}).value || "", salle = ($("#edt-salle") || {}).value || "";
      if (!jour) return say("edt-msg", "Choisissez le jour.");
      if (!mat.trim()) return say("edt-msg", "Indiquez la matière.");
      if (deb && fin && fin < deb) return say("edt-msg", "L'heure de fin est avant l'heure de début.");
      MOD.emploi.push({ id: modId("e"), groupe: MODSEL.edtGroupe, semaine: MODSEL.edtSemaine, jour: jour,
        debut: deb, fin: fin, matiere: mat.trim(), formateur: form.trim(), salle: salle.trim(), cree: new Date().toISOString() });
      modSave(); modFlash("Séance ajoutée."); render(); return;
    }
    if (act === "edt-del") {
      e.preventDefault();
      MOD.emploi = MOD.emploi.filter(function (r) { return r.id !== id; });
      modSave(); modFlash("Séance supprimée."); render(); return;
    }
    if (act === "act-add") {
      e.preventDefault();
      var d2 = ($("#act-date") || {}).value || "", titre = ($("#act-titre") || {}).value || "";
      var cat = ($("#act-cat") || {}).value || "", txt = ($("#act-texte") || {}).value || "";
      if (!titre.trim()) return say("act-msg", "Indiquez un titre.");
      if (!d2) return say("act-msg", "Indiquez la date.");
      MOD.actualites.push({ id: modId("a"), date: d2, titre: titre.trim(), cat: cat || "Information", texte: txt.trim(), cree: new Date().toISOString() });
      modSave(); modFlash("Actualité publiée."); render(); return;
    }
    if (act === "act-del") {
      e.preventDefault();
      MOD.actualites = MOD.actualites.filter(function (r) { return r.id !== id; });
      modSave(); modFlash("Actualité supprimée."); render(); return;
    }
    if (act === "abs-add") {
      e.preventDefault();
      var nomA = ($("#abs-nom") || {}).value || "", dateA = ($("#abs-date") || {}).value || "";
      var cre = ($("#abs-creneaux") || {}).value || "", motif = ($("#abs-motif") || {}).value || "";
      var just = ($("#abs-just") || {}).value || "";
      if (!nomA) return say("abs-msg", "Choisissez le stagiaire.");
      if (!dateA) return say("abs-msg", "Indiquez la date de l'absence.");
      MOD.absences.push({ id: modId("b"), groupe: MODSEL.absGroupe, semaine: MODSEL.absSemaine,
        nom: nomA, date: dateA, creneaux: cre.trim(), motif: motif, just: just.trim(), cree: new Date().toISOString() });
      modSave(); modFlash("Absence enregistrée."); render(); return;
    }
    if (act === "abs-del") {
      e.preventDefault();
      MOD.absences = MOD.absences.filter(function (r) { return r.id !== id; });
      modSave(); modFlash("Ligne supprimée."); render(); return;
    }
  }

  function modInput(e) {
    var t = e.target, k = t.getAttribute("data-mod-sel"), kf = t.getAttribute("data-mod-fld"), k2 = t.getAttribute("data-mod-fld2");
    if (k2) {
      if (k2 === "q") { MODSEL.stageQ = t.value; render2Focus(t); return; }
      MODSEL.stageForm = MODSEL.stageForm || {};
      MODSEL.stageForm[k2] = t.value;
      return;
    }
    if (kf) {
      if (kf === "q") { MODSEL.santeQ = t.value; render2Focus(t); return; }
      MODSEL.santeForm = MODSEL.santeForm || {};
      MODSEL.santeForm[kf] = t.value;
      return;
    }
    if (k !== "certQ") return;
    MODSEL.certQ = t.value;
    MODSEL.certSel = null;
    var pos = t.selectionStart;
    render();
    var el = document.querySelector('[data-mod-sel="certQ"]');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (err) {} }
  }

  function render2Focus(t) {
    var attr = t.getAttribute("data-mod-fld") ? "data-mod-fld" : "data-mod-sel";
    var val = t.getAttribute(attr), pos = t.selectionStart;
    render();
    var el = document.querySelector('[' + attr + '="' + val + '"]');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (err) {} }
  }
  function modChange(e) {
    var t = e.target;
    if (t.getAttribute("data-mod-file") === "import") { modImportJSON(t.files && t.files[0]); return; }
    if (t.getAttribute("data-mod-file") === "stage") { stageImport(t.files && t.files[0]); return; }
    var mp = t.getAttribute("data-mod-map");
    if (mp) { MODSEL.impMap = MODSEL.impMap || {}; MODSEL.impMap[mp] = t.value; return; }
    var f2c = t.getAttribute("data-mod-fld2-sel");
    if (f2c === "groupe") { MODSEL.stageForm = MODSEL.stageForm || {}; MODSEL.stageForm.groupe = t.value; return; }
    if (f2c === "g") { MODSEL.stageGroupe = t.value; render(); return; }
    var kf = t.getAttribute("data-mod-fld") || t.getAttribute("data-mod-fld-sel");
    if (kf === "groupe") { MODSEL.santeForm = MODSEL.santeForm || {}; MODSEL.santeForm.groupe = t.value; return; }
    if (kf === "g") { MODSEL.santeGroupe = t.value; render(); return; }
    var k = t.getAttribute("data-mod-sel");
    if (!k) return;
    MODSEL[k] = t.value;
    render();
  }

  (function () {
    var v = document.getElementById("view");
    if (!v) return;
    v.addEventListener("click", modClick);
    v.addEventListener("change", modChange);
    v.addEventListener("input", modInput);
    var dl = document.createElement("div");
    dl.innerHTML = modDatalist();
    document.body.appendChild(dl);
    modLoad();
    /* absences importées : ajoutées à la feuille d'absence, jamais réenregistrées */
    if (window.ETAB) {
      try { MOD.absences = (MOD.absences || []).concat(ETAB.absencesImportees()); } catch (e) { }
    }
  })();

  /* ---------------------------------------------------------------- internat */
  function viewInternat() {
    var rows = DB.internat || [];
    var mens = DB.internatMensuel || [];
    var suivi = DB.suivi || {};
    var mois = (suivi.mois || ["Oct.", "Nov."]);

    var html = '<div class="note" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>Rapprochement.</b> La base internat compte " + rows.length + " lignes. " +
      fmt(EFF.internes || 0) + " internes sont reconnus dans les effectifs. Un départ signalé, encore présent dans ce fichier, ne fait plus partie des effectifs : la ligne est conservée pour la traçabilité.</div></div>";

    if (suivi.internes) {
      html += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Suivi mensuel</h3><span class="hint">cases renseignées à ce jour</span></div>' +
        '<div class="stat-row">' +
        mois.map(function (m) {
          var i = num(suivi.internes[m]), e = num(suivi.externes[m]);
          if (i == null && e == null) return "";
          return '<div class="stat"><div class="l">' + esc(m) + '</div><div class="v">' + fmt((i || 0) + (e || 0)) +
            '</div><div class="dim" style="font-size:11px">' + fmt(i || 0) + " internes · " + fmt(e || 0) + " externes</div></div>";
        }).join("") + "</div></div>";
    }

    html += '<div class="table-wrap" style="margin-bottom:18px"><div class="table-scroll" style="max-height:420px"><table><thead><tr>' +
      "<th>Nom</th><th>Prénom</th><th>Chambre</th><th>Niveau</th><th>Groupe</th><th>Sexe</th><th>Téléphone</th><th>E-mail</th><th>Élève retrouvé</th><th>Correspondance</th>" +
      "</tr></thead><tbody>" + rows.map(function (r) {
        var taux = num(get(r, "Taux de correspondance"));
        return "<tr>" +
          '<td><span class="strong">' + esc(get(r, "Nom")) + "</span></td>" +
          "<td>" + esc(get(r, "Prénom")) + "</td>" +
          "<td>" + esc(get(r, "Chambre")) + "</td>" +
          "<td>" + esc(get(r, "Niveau")) + "</td>" +
          "<td>" + esc(get(r, "Groupe")) + "</td>" +
          "<td>" + esc((get(r, "Sexe") || "").charAt(0)) + "</td>" +
          '<td class="mono">' + esc(get(r, "Téléphone") || "—") + "</td>" +
          "<td>" + (get(r, "E-mail") ? esc(get(r, "E-mail")) : '<span class="dim">—</span>') + "</td>" +
          "<td>" + (get(r, "Élève trouvé dans TOUS") ? esc(get(r, "Élève trouvé dans TOUS")) : '<span class="dim">non trouvé</span>') + "</td>" +
          '<td><span class="tag ' + (taux === 1 ? "green" : "warn") + '">' + esc(get(r, "Statut") || "—") + "</span></td></tr>";
      }).join("") + "</tbody></table></div></div>";

    if (mens.length) {
      var monthKeys = Object.keys(mens[0]).filter(function (k) { return /^(Sept|Oct|Nov|Déc|Janv|Févr|Mars|Avril|Mai|Juin)/.test(k); });
      html += '<div class="card"><div class="card-head"><h3>Présence mois par mois</h3><span class="hint">1 = présent</span></div>' +
        '<div class="table-scroll" style="max-height:420px"><table class="mini"><thead><tr><th>Nom</th><th>Prénom</th><th>Sexe</th><th>Chambre</th><th>Groupe</th>' +
        monthKeys.map(function (k) { return "<th>" + esc(k.split(" ")[0]) + "</th>"; }).join("") +
        "<th>Présent</th></tr></thead><tbody>" + mens.map(function (r) {
          return "<tr>" + '<td><span class="strong">' + esc(get(r, "Nom")) + "</span></td><td>" + esc(get(r, "Prénom")) + "</td>" +
            "<td>" + esc((get(r, "Sexe") || "").charAt(0)) + "</td><td>" + esc(get(r, "Chambre")) + "</td><td>" + esc(get(r, "Groupe / filière")) + "</td>" +
            monthKeys.map(function (k) {
              var v = get(r, k);
              return "<td>" + (v === "1" ? '<span style="color:var(--accent)">●</span>' : v ? esc(v) : '<span class="dim">·</span>') + "</td>";
            }).join("") +
            "<td>" + esc(get(r, "Présent actuellement")) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>";
    }
    return html;
  }

  /* ---------------------------------------------------------------- doublons */
  function viewDoublons() {
    var rows = DB.doublons || [];
    var groups = {}, order = [];
    rows.forEach(function (r) {
      var k = get(r, "CLE_DOUBLON") || "—";
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(r);
    });

    var html = '<div class="note warn" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>" + fmt(order.length) + " doublons, " + fmt(rows.length) + " lignes.</b> Chaque personne apparaît dans deux fichiers sources avec le même CIN et le même code Massar. Aucun doublon à l'intérieur d'une même source. Les deux lignes sont conservées : rien n'a été fusionné.</div></div>";

    html += '<div class="sections">' + order.map(function (k) {
      var g = groups[k];
      return '<div class="card sec-card"><div class="sec-card" style="border:none;background:none"><summary style="cursor:default;padding:0 0 10px">' +
        '<span class="tag blue">' + esc(k) + "</span>" +
        '<span class="dim" style="font-size:12px;margin-left:8px">' + esc(get(g[0], "F")) + "</span></summary></div>" +
        '<table class="mini"><thead><tr><th>Nom</th><th>Prénom</th><th>Source</th><th>Ligne</th><th>Statut</th><th>Type</th><th>CIN</th><th>Code Massar</th></tr></thead><tbody>' +
        g.map(function (r) {
          return '<tr><td><span class="strong">' + esc(get(r, "Nom")) + "</span></td><td>" + esc(get(r, "Prénom")) + "</td>" +
            '<td><span class="tag">' + esc(get(r, "SOURCE")) + "</span></td><td>" + esc(get(r, "LIGNE_SOURCE")) + "</td>" +
            "<td>" + esc(get(r, "STATUT")) + "</td><td>" + esc(get(r, "TYPE")) + "</td>" +
            '<td class="mono">' + esc(get(r, "CIN")) + '</td><td class="mono">' + esc(get(r, "Code Massar")) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }).join("") + "</div>";
    return html;
  }

  /* ---------------------------------------------------------------- contrôle */
  function viewControle() {
    var secs = DB.controle || [];
    return '<div class="note" style="margin-bottom:14px">' + icon("shield") +
      "<div><b>Ce que cette base garantit.</b> Aucune ligne supprimée, aucune valeur inventée, chaque ligne fusionnée reliée à sa source. Ce qui reste ouvert est écrit ici, section par section.</div></div>" +
      '<div class="sections">' + secs.map(function (s, i) {
        var body = (s.lignes || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
        var table = "";
        if ((s.table || []).length) {
          var head = s.table[0];
          var bodyRows = s.table.slice(1);
          table = '<table class="mini"><thead><tr>' + head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
            bodyRows.map(function (row) {
              return "<tr>" + row.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>";
            }).join("") + "</tbody></table>";
        }
        return '<details class="card sec-card"' + (i < 3 ? " open" : "") + "><summary>" + esc(s.titre) +
          '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></summary>' +
          '<div class="body">' + body + table + "</div></details>";
      }).join("") + "</div>";
  }

  /* ---------------------------------------------------------------- routage */
  /* --------------------------------------------------- comptes et apparence */
  function dateLongue(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear();
  }
  function roleLabel(r) { return r === "admin" ? "Administrateur" : "Lecteur"; }

  function renderChip() {
    var box = $("#userChip");
    if (!box) return;
    if (!AUTH || !MOI) { box.innerHTML = ""; box.hidden = true; return; }
    box.hidden = false;
    var th = AUTH.theme();
    box.innerHTML =
      '<span class="ava">' + (MOI.photo ? '<img src="' + MOI.photo + '" alt="">' : AUTH.ic("user")) + "</span>" +
      '<span class="uc-txt"><b>' + esc(MOI.nom) + "</b><span>" + esc(roleLabel(MOI.role)) + "</span></span>" +
      '<span class="uc-act">' +
      '<button class="icobtn" data-chip="theme" title="' + esc(AUTH.libelleTheme(th)) + ' — cliquer pour changer (clair / sombre / glassy)">' +
      AUTH.ic(th === "light" ? "sun" : (th === "glassy" ? "sparkle" : "moon")) + "</button>" +
      '<button class="icobtn" data-chip="out" title="Se déconnecter">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/></svg>' +
      "</button></span>";
    box.onclick = function (e) {
      var b = e.target.closest("[data-chip]");
      if (!b) return;
      if (b.getAttribute("data-chip") === "theme") {
        var t = AUTH.basculerTheme();
        MOI = AUTH.session();
        renderChip();
        if (state.view === "utilisateurs") render();
        return;
      }
      if (b.getAttribute("data-chip") === "out") {
        AUTH.deconnecter();
        /* navigation neuve : le formulaire de connexion repart de son état initial
           (scène solaire, batterie vide) au lieu d'une page restaurée par le navigateur */
        try { location.replace(location.pathname + location.search); }
        catch (e) { location.reload(); }
      }
    };
  }

  function viewPlan2030() {
    var p = AUTH ? AUTH.plan2030() : { debut: 2026, fin: 2030, reste: 4, prog: 0, empreinte: "", objectif: "", reduction: null, complet: false, notes: "" };
    var brut = AUTH ? AUTH.planBrut() : {};
    var on = AUTH ? AUTH.objectifsNationaux() : [];
    function vide(v, suf) { return (v === "" || v == null) ? '<span class="v vide">À compléter</span>' : '<span class="v">' + esc(v) + (suf || "") + "</span>"; }

    var h = modFlashHTML();

    h += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Objectifs nationaux</h3>' +
      '<span class="hint">' + p.debut + " → " + p.fin + " · " + p.reste + " année" + (p.reste > 1 ? "s" : "") + " restante" + (p.reste > 1 ? "s" : "") + "</span></div>" +
      '<div class="plan-grid">' +
      on.map(function (o) {
        return '<div class="plan-kpi"><div class="l">' + esc(o.fr) + "</div>" +
          '<span class="v"><span dir="ltr">' + esc(o.valeur) + '</span></span>' +
          '<div class="s">' + esc(o.horizon) + " · objectifs nationaux 2030</div></div>";
      }).join("") +
      "</div></div>";

    h += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Indicateurs de l\'établissement</h3>' +
      '<span class="hint">aucune donnée interne</span></div>' +
      '<div class="plan-grid">' +
      '<div class="plan-kpi"><div class="l">Empreinte carbone</div>' + vide(p.empreinte, " tCO₂e") + '<div class="s">année de base ' + esc(p.debut) + "</div></div>" +
      '<div class="plan-kpi"><div class="l">Objectif interne de réduction</div>' + vide(p.objectif, " %") + '<div class="s">horizon ' + esc(p.fin) + "</div></div>" +
      '<div class="plan-kpi"><div class="l">Réduction visée</div>' + (p.complet ? '<span class="v">' + String(p.reduction).replace(".", ",") + " tCO₂e</span>" : '<span class="v vide">À compléter</span>') + '<div class="s">empreinte × objectif</div></div>' +
      "</div></div>";

    h += '<div class="card"><div class="card-head"><h3>Saisie des indicateurs de l\'établissement</h3><span class="hint">enregistré sur ce poste</span></div>' +
      '<div class="grid2">' +
      '<label class="field"><span>Année de base</span><input type="text" data-plan="anneeBase" value="' + esc(brut.anneeBase || "2026") + '" placeholder="2026"></label>' +
      '<label class="field"><span>Empreinte carbone (tCO₂e)</span><input type="text" data-plan="empreinte" value="' + esc(brut.empreinte || "") + '" placeholder="à saisir"></label>' +
      '<label class="field"><span>Objectif interne de réduction (%)</span><input type="text" data-plan="objectif" value="' + esc(brut.objectif || "") + '" placeholder="à saisir"></label>' +
      '<label class="field"><span>Échéance</span><input type="text" data-plan="echeance" value="' + esc(brut.echeance || "2030") + '" placeholder="2030"></label>' +
      '<label class="field"><span>Note interne</span><input type="text" data-plan="notes" value="' + esc(brut.notes || "") + '" placeholder="facultatif"></label>' +
      "</div>" +
      '<div class="edit-actions"><button class="btn primary" data-uact="plan-save">Enregistrer</button></div></div>';
    return h;
  }

  function viewUtilisateurs() {
    if (!AUTH) {
      return '<div class="placeholder"><h3>Module d\'accès absent</h3><p>Le fichier <b>assets/js/auth.js</b> est introuvable : la gestion des comptes est indisponible.</p></div>';
    }
    var liste = AUTH.utilisateurs();
    var cur = AUTH.session() || {};
    var isAdmin = admin();
    var th = AUTH.theme();
    var h = modFlashHTML();

    h += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Apparence</h3>' +
      '<span class="hint">' + esc(AUTH.libelleTheme(th)) + "</span></div>" +
      '<p class="dim" style="margin:0 0 10px">Trois thèmes : <b>sombre</b>, <b>clair</b> et <b>Glassy</b> (verre dépoli sur fond énergies renouvelables). ' +
      'Le choix suit sur tout le site — tableaux, formulaires, boutons, fiches — et est enregistré pour le compte connecté.</p>' +
      '<div class="hstack"><button class="btn ' + (th === "dark" ? "primary" : "") + '" data-uact="th-dark">' + AUTH.ic("moon") + " Sombre</button>" +
      '<button class="btn ' + (th === "light" ? "primary" : "") + '" data-uact="th-light">' + AUTH.ic("sun") + " Clair</button>" +
      '<button class="btn ' + (th === "glassy" ? "primary" : "") + '" data-uact="th-glassy">' + AUTH.ic("sparkle") + " Glassy</button></div></div>";

    h += '<div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Comptes de ce poste</h3>' +
      '<span class="hint">' + fmt(liste.length) + " compte" + (liste.length > 1 ? "s" : "") + "</span></div>" +
      '<div class="utable">' + liste.map(function (u) {
        var moi = u.id === cur.id;
        var editCode = MODSEL.ucode === u.id;
        return '<div class="urow">' +
          '<span class="uava">' + (u.photo ? '<img src="' + u.photo + '" alt="">' : AUTH.ic("user")) + "</span>" +
          '<div class="uinfo"><b>' + esc(u.nom) + (moi ? ' <span class="tag green">vous</span>' : "") + "</b>" +
          '<span>' + esc(roleLabel(u.role)) + " · créé le " + esc(dateLongue(u.cree)) + " · thème " + (u.theme === "light" ? "clair" : "sombre") + "</span></div>" +
          '<div class="uact">' +
          '<label class="btn">Photo<input type="file" accept="image/*" data-uphoto="' + esc(u.id) + '" hidden></label>' +
          '<button class="btn" data-uact="code" data-uid="' + esc(u.id) + '">' + (editCode ? "Fermer" : "Code secret") + "</button>" +
          (u.role === "admin" ? "" : '<button class="btn" data-uact="role" data-uid="' + esc(u.id) + '">Rendre administrateur</button>') +
          (moi || !isAdmin ? "" : '<button class="btn" data-uact="del" data-uid="' + esc(u.id) + '">Supprimer</button>') +
          "</div></div>" +
          (editCode ? '<div class="ucode"><label class="gf"><span>Nouveau code secret</span><input type="password" id="uc1" autocomplete="new-password" placeholder="au moins 4 caractères"></label>' +
            '<label class="gf"><span>Confirmer</span><input type="password" id="uc2" autocomplete="new-password"></label>' +
            '<button class="btn primary" data-uact="codesave" data-uid="' + esc(u.id) + '">Enregistrer</button></div>' : "") +
          "</div>";
      }).join("") + "</div></div>";

    if (isAdmin) {
      h += '<div class="card"><div class="card-head"><h3>Ajouter un utilisateur</h3><span class="hint">nom et code choisis par vous</span></div>' +
        '<div class="grid2">' +
        '<label class="field"><span>Nom d\'utilisateur</span><input type="text" id="uNom" placeholder="ex. surveillant.general" autocomplete="off" spellcheck="false"></label>' +
        '<label class="field"><span>Code secret</span><input type="password" id="uCode" placeholder="au moins 4 caractères" autocomplete="new-password"></label>' +
        '<label class="field"><span>Confirmer le code</span><input type="password" id="uCode2" placeholder="retaper le code" autocomplete="new-password"></label>' +
        '<label class="field"><span>Rôle</span><select id="uRole"><option value="lecteur">Lecteur (consultation)</option><option value="admin">Administrateur</option></select></label>' +
        "</div>" +
        '<div class="gf-photo" style="margin-top:12px"><span class="gf-ava" id="uAva">' + AUTH.ic("user") + "</span>" +
        "<div><b>Photo de profil</b><span>facultative — s'affiche dans sa pastille et dans son compte</span></div>" +
        '<label class="btn">Choisir<input type="file" accept="image/*" id="uPhoto" hidden></label></div>' +
        '<div class="edit-actions"><button class="btn primary" data-uact="add">Créer le compte</button>' +
        '<span class="dim" style="font-size:11.5px;align-self:center">Le code n\'est pas stocké en clair : seule une empreinte SHA-256 avec sel est conservée sur ce poste.</span></div></div>';
    } else {
      h += '<div class="note">' + icon("shield") + "<div>Seul un administrateur peut ajouter ou supprimer des comptes. Vous pouvez changer votre thème et votre photo.</div></div>";
    }
    return h;
  }

  var UPHOTO = "";

  function uact(act, uid) {
    if (!AUTH) return;
    var cur = AUTH.session() || {};
    if (act === "th-dark" || act === "th-light" || act === "th-glassy") {
      AUTH.appliquerTheme(act === "th-dark" ? "dark" : (act === "th-light" ? "light" : "glassy"));
      MOI = AUTH.session();
      renderChip();
      render();
      return;
    }
    if (!admin()) { modFlash("Action réservée à l'administrateur."); render(); return; }
    if (act === "add") {
      var nom = ($("#uNom") || {}).value || "";
      var c1 = ($("#uCode") || {}).value || "";
      var c2 = ($("#uCode2") || {}).value || "";
      var role = ($("#uRole") || {}).value || "lecteur";
      var r = AUTH.creer({ nom: nom, code: c1, code2: c2, role: role, photo: UPHOTO, theme: AUTH.theme() });
      UPHOTO = "";
      modFlash(r.ok ? "Compte « " + nom.trim() + " » créé." : r.msg);
      render();
      return;
    }
    if (act === "code") {
      MODSEL.ucode = (MODSEL.ucode === uid ? "" : uid);
      render();
      return;
    }
    if (act === "codesave") {
      var n1 = ($("#uc1") || {}).value || "";
      var n2 = ($("#uc2") || {}).value || "";
      var rr = AUTH.changerCode(uid, n1, n2);
      MODSEL.ucode = "";
      modFlash(rr.ok ? "Code secret modifié." : rr.msg);
      render();
      return;
    }
    if (act === "role") {
      AUTH.maj(uid, { role: "admin" });
      modFlash("Compte promu administrateur.");
      render();
      return;
    }
    if (act === "del") {
      var u = AUTH.utilisateurs().filter(function (x) { return x.id === uid; })[0];
      if (!u) { render(); return; }
      if (!window.confirm("Supprimer le compte « " + u.nom + " » ?\nLes données des stagiaires ne sont pas touchées.")) return;
      var d = AUTH.supprimer(uid);
      modFlash(d.ok ? "Compte supprimé." : d.msg);
      render();
      return;
    }
    if (act === "plan-save") {
      var ch = {};
      $$("[data-plan]").forEach(function (i) { ch[i.getAttribute("data-plan")] = String(i.value || "").trim(); });
      AUTH.planMaj(ch);
      modFlash("Plan 2030 enregistré.");
      render();
      return;
    }
    if (act === "user-photo") {
      var res = AUTH.maj(uid, { photo: UPHOTO });
      UPHOTO = "";
      if (uid === cur.id) { MOI = AUTH.session(); renderChip(); }
      modFlash(res.ok ? "Photo mise à jour." : "Photo non enregistrée.");
      render();
      return;
    }
  }

  /* ----------------------------------------- photo et modification de fiche */
  var EDIT_FIELDS = [
    ["nom", "Nom"], ["prenom", "Prénom"], ["nomAr", "Nom (arabe)"], ["prenomAr", "Prénom (arabe)"],
    ["cin", "CIN"], ["massar", "Code Massar"], ["naissance", "Date de naissance"],
    ["villeNaissance", "Ville de naissance"], ["villeResidence", "Ville de résidence"],
    ["tel", "Téléphone"], ["telTuteur", "Téléphone du tuteur"], ["email", "E-mail"],
    ["filiere", "Filière"], ["groupe", "Groupe"], ["annee", "Année"],
    ["internat", "Internat"], ["chambre", "Chambre"]
  ];

  function ficheForm(p) {
    return '<div class="sec"><h4>Modifier les informations</h4>' +
      '<p class="dim" style="margin:0 0 10px;font-size:11.5px">Les corrections sont enregistrées sur ce poste et remplacent la valeur d\'origine dans toute l\'application (fiches, listes, exports). Le classeur d\'origine n\'est pas modifié.</p>' +
      '<div class="edit-form">' + EDIT_FIELDS.map(function (f) {
        var v = p[f[0]] == null ? "" : String(p[f[0]]);
        return '<label class="' + (f[0] === "nom" || f[0] === "prenom" ? "" : "") + '"><span>' + esc(f[1]) + "</span>" +
          '<input type="text" data-ef="' + f[0] + '" value="' + esc(v) + '"></label>';
      }).join("") + "</div>" +
      '<div class="edit-actions"><button class="btn primary" data-fiche="save">Enregistrer</button>' +
      '<button class="btn" data-fiche="cancel">Annuler</button></div></div>';
  }

  function wireFiche() {
    var inp = $("#fpPhoto");
    if (inp) {
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        if (!f || !AUTH) return;
        AUTH.redimensionner(f, 480, function (d) {
          if (!d) { modFlash("Image illisible."); return; }
          var pi = parseInt(DRAWER.getAttribute("data-pi"), 10);
          if (!(pi >= 0)) return;
          AUTH.poserPhoto(P[pi], d);
          var rr = REC.filter(function (x) { return x.pidx === pi; })[0];
          openFiche(rr || P[pi]);
        });
      });
    }
  }

  function ficheAct(act) {
    var pi = parseInt(DRAWER.getAttribute("data-pi"), 10);
    if (!(pi >= 0)) return;
    var p = P[pi];
    var rr = REC.filter(function (x) { return x.pidx === pi; })[0] || p;
    if (!AUTH) return;
    if (act === "edit") { openFiche(rr, "edit"); return; }
    if (act === "cancel") { openFiche(rr); return; }
    if (act === "photodel") {
      AUTH.poserPhoto(p, "");
      openFiche(rr, "edit");
      return;
    }
    if (act === "save") {
      var vals = {}, n = 0;
      $$("[data-ef]", DRAWER).forEach(function (i) {
        var k = i.getAttribute("data-ef");
        var v = String(i.value || "").trim();
        if (String(p[k] == null ? "" : p[k]) !== v) { vals[k] = v; n++; }
      });
      if (!n) { modFlash("Aucune modification."); openFiche(rr); return; }
      var ok = AUTH.enregistrerSurcharge(p, vals);
      Object.keys(vals).forEach(function (k) { rr[k] = vals[k]; });
      p._modifie = true;
      modFlash(ok ? "Modifications enregistrées (" + n + " champ" + (n > 1 ? "s" : "") + ")." : "Enregistrement impossible : stockage local plein.");
      render();
      openFiche(rr);
      return;
    }
  }

  /* -------------------------------------------------------- emploi du temps */
  function edtSeances(g, s) {
    return (MOD.emploi || []).filter(function (r) { return r.groupe === g && r.semaine === s; })
      .sort(function (a, b) {
        var ja = JOURS.indexOf(a.jour), jb = JOURS.indexOf(b.jour);
        if (ja !== jb) return ja - jb;
        return String(a.debut || "").localeCompare(String(b.debut || ""));
      });
  }

  function viewEmploi() {
    var h = "";
    if (window.EDT && window.EDT.view) {
      h = window.EDT.view();
      if (window.EDT.brancher) window.EDT.brancher();
    } else {
      h = '<div class="card"><div class="empty"><b>Emploi du temps indisponible</b>' +
        "Le fichier <b>assets/js/emploi-data.js</b> n'a pas été chargé. " +
        "Rechargez la page.</div></div>";
    }

    /* l'ancien module de saisie manuelle reste accessible si des séances y avaient été enregistrées */
    var anc = (MOD.emploi || []).slice();
    if (anc.length) {
      anc.sort(function (a, b) {
        var ja = JOURS.indexOf(a.jour), jb = JOURS.indexOf(b.jour);
        if (String(a.semaine) !== String(b.semaine)) return String(a.semaine).localeCompare(String(b.semaine));
        if (ja !== jb) return ja - jb;
        return String(a.debut || "").localeCompare(String(b.debut || ""));
      });
      h += '<div class="card" style="margin-top:16px"><div class="card-head">' +
        "<h3>Séances saisies à la main (ancien module)</h3>" +
        '<span class="hint">' + fmt(anc.length) + " séance" + (anc.length > 1 ? "s" : "") + "</span></div>" +
        '<p class="dim" style="margin:0 0 10px">Ces séances avaient été saisies sur ce poste avant l\'import. ' +
        "Elles restent conservées ici, séparées de l'emploi du temps officiel.</p>" +
        '<table class="mini"><thead><tr><th>Groupe</th><th>Semaine</th><th>Jour</th><th>Horaire</th>' +
        "<th>Matière</th><th>Formateur</th><th>Salle</th><th></th></tr></thead><tbody>" +
        anc.map(function (r) {
          return "<tr><td>" + esc(r.groupe || "—") + "</td><td>" +
            esc(String(r.semaine || "").split("-").reverse().join("/")) + "</td><td>" + esc(r.jour || "—") +
            '</td><td class="horaire">' + esc((r.debut || "") + (r.fin ? " – " + r.fin : "")) +
            "</td><td>" + esc(r.matiere || "—") + "</td><td>" + esc(r.formateur || "—") +
            "</td><td>" + esc(r.salle || "—") + '</td><td class="right"><button class="btn" data-mod="edt-del" ' +
            'data-id="' + esc(r.id) + '">Supprimer</button></td></tr>';
        }).join("") + "</tbody></table></div>";
    }

    return modFlashHTML() + h + modStoreNote();
  }

  /* --------------------------------------------------------------- actualités */
  function viewActualites() {
    var liste = (MOD.actualites || []).slice().sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    var h = '<div class="card"><div class="card-head"><h3>Actualités et vie scolaire</h3>' +
      '<span class="hint">' + fmt(liste.length) + " publication" + (liste.length > 1 ? "s" : "") + "</span></div>" +
      '<p class="dim" style="margin:0 0 12px">Publications internes saisies à la main et conservées sur ce poste : informations, événements, réunions, activités.</p>' +
      '<div class="grid2">' +
      fld("Date", '<input type="date" id="act-date" value="' + esc(new Date().toISOString().slice(0, 10)) + '">') +
      fld("Titre", '<input type="text" id="act-titre" placeholder="ex. Journée portes ouvertes">') +
      fld("Catégorie", sel('id="act-cat"', CATS_ACTU, "Information", "")) +
      fld("Texte", '<input type="text" id="act-texte" placeholder="précisions (facultatif)">', true) +
      "</div>" +
      '<div class="hstack" style="margin-top:12px"><button class="btn primary" data-mod="act-add">Publier</button>' +
      '<span class="dim" id="act-msg" style="font-size:12px"></span></div>';

    if (!liste.length) {
      h += '<div style="margin-top:16px">' + emptyBlock("Aucune publication", "Les actualités saisies apparaîtront ici, de la plus récente à la plus ancienne.") + "</div>";
    } else {
      h += '<div class="actu-list" style="margin-top:16px">' + liste.map(function (a) {
        return '<div class="actu"><div class="actu-top"><b>' + esc(a.titre) + "</b>" +
          '<span class="tag">' + esc(a.cat || "Information") + "</span>" +
          '<span class="dim">' + esc(String(a.date || "").split("-").reverse().join("/")) + "</span>" +
          '<button class="btn" data-mod="act-del" data-id="' + esc(a.id) + '" style="margin-left:auto">Supprimer</button></div>' +
          (a.texte ? '<p class="actu-txt">' + esc(a.texte) + "</p>" : "") + "</div>";
      }).join("") + "</div>";
    }
    h += "</div>";
    return modFlashHTML() + h + modStoreNote();
  }

  function viewHTML() {
    switch (state.view) {
      case "dashboard": return viewDashboard();
      case "recherche": return viewRecherche();
      case "effectifs": return viewEffectifs("tous");
      case "admis": return viewEffectifs("admis");
      case "bacpro": return viewBacPro();
      case "sortants": return viewSortants();
      case "laureats": return viewLaureats();
      case "groupes": return viewGroupes();
      case "groupe": return viewGroupe(state.group);
      case "internat": return viewInternat();
      case "doublons": return viewDoublons();
      case "controle": return viewControle();
      case "absences": return viewAbsences();
      case "tauxabs": return window.ABSENCES ? (window.ABSENCES.brancher(), window.ABSENCES.view()) : "";
      case "internes": return viewInternes();
      case "sante": return viewSante();
      case "stage": return viewStage();
      case "emploi": return viewEmploi();
      case "programme": return window.PROGRAMME ? (window.PROGRAMME.brancher(), window.PROGRAMME.view()) : "";
      case "certificats": return viewCertificats();
      case "actualites": return viewActualites();
      case "utilisateurs": return viewUtilisateurs();
      case "etablissement": return window.ETABUI ? (window.ETABUI.brancher(), window.ETABUI.viewEtablissement()) : "";
      case "import": return window.ETABUI ? (window.ETABUI.brancher(), window.ETABUI.viewImport()) : "";
      case "documents": return window.ETABUI ? (window.ETABUI.brancher(), window.ETABUI.viewDocuments()) : "";
      case "plan2030": return viewPlan2030();
      default: return viewDashboard();
    }
  }

  function render() {
    setHeader();
    $("#view").innerHTML = viewHTML();
    window.scrollTo({ top: 0 });
  }

  function route() {
    var v = (location.hash || "").replace("#", "") || "dashboard";
    var grp = "";
    if (v.indexOf("groupe/") === 0) { grp = decodeURIComponent(v.slice(7)); v = "groupe"; }
    if (!TITLES[v]) v = "dashboard";
    if (v !== state.view || grp !== state.group) { state.view = v; state.group = grp; state.page = 1; state.lpage = 1; }
    render();
  }

  /* --------------------------------------------------------------- écouteurs */
  var view = $("#view");

  view.addEventListener("click", function (e) {
    var th = e.target.closest("th[data-sort]");
    if (th) {
      var k = th.getAttribute("data-sort");
      state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
      render();
      return;
    }
    var tr = e.target.closest("tr[data-uid]");
    if (tr) {
      var r = REC.filter(function (x) { return x.uid === tr.getAttribute("data-uid"); })[0];
      if (r) openFiche(r);
      return;
    }
    var lr = e.target.closest("tr[data-l]");
    if (lr) {
      var parts = lr.getAttribute("data-l").split("|");
      var l = REC.filter(function (x) { return x.scope === "Lauréat" && String(x.cin) === parts[0] && String(x.massar) === parts[1] && x.nom === parts[2]; })[0];
      if (l) openFiche(l);
      return;
    }
    var sr = e.target.closest("tr[data-name]");
    if (sr) {
      var nm = sr.getAttribute("data-name").split("|");
      var s = REC.filter(function (x) { return x.scope === "Sortant" && x.nom === nm[0] && x.prenom === nm[1]; })[0];
      if (s) openFiche(s);
      return;
    }
    var pg = e.target.closest("button[data-page]");
    if (pg) {
      var to = parseInt(pg.getAttribute("data-to"), 10);
      if (to < 1) return;
      if (pg.getAttribute("data-page") === "search") state.page = to; else state.lpage = to;
      render();
      return;
    }
    var ex = e.target.closest("[data-export]");
    if (ex) {
      doExport(ex.getAttribute("data-group"), ex.getAttribute("data-export"));
      return;
    }
    if (e.target.closest("[data-reset]")) {
      state.q = ""; state.field = "all"; state.tq = "";
      state.f = { scope: "", filiere: "", annee: "", groupe: "", sexe: "", internat: "" };
      state.tf = { filiere: "", annee: "", groupe: "", sexe: "", internat: "", promo: "" };
      state.page = 1; state.lpage = 1; state.sort = { key: "nom", dir: 1 };
      render();
    }
  });

  view.addEventListener("input", debounce(function (e) {
    var t = e.target;
    if (t.id === "q") { state.q = t.value; state.page = 1; render(); refocus("#q"); }
    else if (t.id === "tq") { state.tq = t.value; state.page = 1; state.lpage = 1; render(); refocus("#tq"); }
  }, 160));

  view.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "field") { state.field = t.value; state.page = 1; render(); return; }
    var f = t.getAttribute("data-f");
    if (f) {
      if (state.view === "laureats") state.tf[f] = t.value;
      else if (state.view === "recherche") state.f[f] = t.value;
      else state.f[f] = t.value;
      state.page = 1; state.lpage = 1;
      render();
    }
  });

  function refocus(sel) {
    var n = $(sel);
    if (n) { n.focus(); var v = n.value; try { n.setSelectionRange(v.length, v.length); } catch (err) { } }
  }

  view.addEventListener("click", function (e) {
    var b = e.target.closest("[data-uact]");
    if (b) { e.preventDefault(); uact(b.getAttribute("data-uact"), b.getAttribute("data-uid") || ""); return; }
    var f = e.target.closest("[data-fiche]");
    if (f) { e.preventDefault(); ficheAct(f.getAttribute("data-fiche")); return; }
  });
  view.addEventListener("change", function (e) {
    var inp = e.target;
    if (inp.id === "uPhoto" && inp.files && inp.files[0]) {
      AUTH.redimensionner(inp.files[0], 320, function (d) {
        UPHOTO = d || "";
        var a = document.getElementById("uAva");
        if (a && d) a.innerHTML = '<img src="' + d + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">';
      });
      return;
    }
    var up = inp.getAttribute && inp.getAttribute("data-uphoto");
    if (up && inp.files && inp.files[0]) {
      AUTH.redimensionner(inp.files[0], 320, function (d) {
        if (!d) { modFlash("Image illisible."); return; }
        UPHOTO = d;
        uact("user-photo", up);
      });
    }
  });

  DRAWER.addEventListener("click", function (e) {
    if (e.target.closest("[data-close]")) { e.preventDefault(); closeFiche(); return; }
    var f = e.target.closest("[data-fiche]");
    if (f) { e.preventDefault(); ficheAct(f.getAttribute("data-fiche")); }
  });

  OVERLAY.addEventListener("click", closeFiche);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeFiche();
    if (e.key === "/" && !/input|select|textarea/i.test(document.activeElement.tagName)) {
      var q = $("#q"); if (q) { e.preventDefault(); q.focus(); }
    }
  });
  window.addEventListener("hashchange", route);

  /* ------------------------------------------- interface pour les modules */
  /* Le nom et l'année de l'établissement ouvert remplacent les valeurs de
     démonstration dans la barre latérale et le titre de la fenêtre. */
  function majPied() {
    var demo = !window.ETAB || ETAB.profil().demo;
    var pied = $("#foot");
    if (!pied) return;
    if (demo) {
      pied.innerHTML = "Source : <b>" + esc(META.fichier || "—") + "</b><br>Données du " +
        esc(dateCourte(META.dateClasseur)) + "<br>Extraction du " + esc(dateHeureCourte(META.genereLe)) +
        "<br>Application autonome, sans Internet.";
    } else {
      var ni = window.ETAB ? ETAB.imports().length : 0;
      pied.innerHTML = "Établissement : <b>" + esc(window.ETAB ? ETAB.nom() : "") + "</b><br>" +
        (ni ? fmt(ni) + " import(s) · " + fmt(ETAB.docs().length) + " document(s)<br>" : "") +
        "Tout est enregistré dans ce navigateur, sur ce poste.<br>Application autonome, sans Internet.";
    }
  }
  function majChrome() {
    var b = $(".brand-text b"), sp = $(".brand-text span");
    if (b) b.textContent = (window.ETAB ? ETAB.nomCourt() : "Établissement");
    if (sp) sp.textContent = "Année scolaire " + anneeScolaire() + " · Base stagiaires et vie scolaire";
    majPied();
    document.title = "SGS ASRI — Système de gestion de la scolarité " + anneeScolaire();
  }

  /* Après un import ou un changement d'établissement : on reconstruit les
     fiches et les chiffres, puis on redessine sans recharger la page. */
  function recharger() {
    try {
      chargerDonnees();
      if (AUTH) {
        try { AUTH.appliquerSurcharges(P); } catch (e) { }
        P.forEach(function (p) { p._cle = AUTH.cle(p); });
      }
      construireREC();
      TITLES.effectifs = ["Effectifs " + anneeScolaire(),
        "Les " + fmt(P.length) + " personnes de l'année : stagiaires admis et élèves de Bac Pro."];
      TITLES.admis = ["Stagiaires admis", "Stagiaires inscrits en " + anneeScolaire() + ", hors élèves de Bac Pro et hors sortants."];
    } catch (e) { }
    renderChip();
    renderNav();
    majChrome();
    render();
  }

  window.SGS = { render: render, recharger: recharger, majChrome: majChrome, admin: admin };

  /* ----------------------------------------------------------------- démarrage */
  function demarrerApp() {
    MOI = AUTH ? AUTH.session() : null;
    renderChip();
    renderNav();
    majChrome();
    majPied();
    if (!location.hash) location.hash = "#dashboard";
    route();
  }
  /* --------------------------------------------------- premier lancement */
  /* Aucun établissement : l'application s'ouvre sur la création du premier,
     puis reste vide jusqu'aux imports. */
  function ecranPremierLancement() {
    var app = document.querySelector(".app");
    if (app) app.style.display = "none";
    var annee = window.ETAB ? ETAB.anneeParDefaut() : "";
    var d = document.createElement("div");
    d.className = "first-run";
    d.innerHTML = '<form class="fr-card" id="frForm" autocomplete="off">' +
      '<div class="fr-logo"><img src="assets/img/logo.png" alt="SGS ASRI"></div>' +
      '<h1>Créer l\'établissement</h1>' +
      '<p class="fr-lead">Cette application ne contient aucune donnée. Indiquez l\'établissement, puis importez ses ' +
      "fichiers — stagiaires, absences, groupes, emploi du temps. Tout reste dans ce navigateur, sur ce poste.</p>" +
      '<label class="field wide"><span>Nom de l\'établissement</span>' +
      '<input type="text" id="frNom" maxlength="90" placeholder="Ex. Centre de formation professionnelle" required></label>' +
      '<div class="grid2">' +
      '<label class="field"><span>Nom court (barre latérale)</span><input type="text" id="frCourt" maxlength="40" placeholder="facultatif"></label>' +
      '<label class="field"><span>Année scolaire</span><input type="text" id="frAnnee" maxlength="14" value="' + esc(annee) + '"></label>' +
      '<label class="field"><span>Ville</span><input type="text" id="frVille" maxlength="60" placeholder="facultatif"></label>' +
      "</div>" +
      '<div class="fr-err" id="frErr"></div>' +
      '<button class="btn primary fr-go" type="submit">Créer et ouvrir</button>' +
      '<p class="fr-note">Aucune donnée de démonstration n\'est livrée avec l\'application. ' +
      "Les filières, groupes, personnes et emplois du temps viennent de vos fichiers.</p>" +
      '<p class="fr-foot">© ASRI ABDELILAH — Tous droits réservés ®</p>' +
      "</form>";
    document.body.appendChild(d);
    document.getElementById("frForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var nom = (document.getElementById("frNom").value || "").trim();
      var err = document.getElementById("frErr");
      if (!nom) { err.textContent = "Indiquez le nom de l'établissement."; return; }
      window.ETAB.creer({
        nom: nom,
        nomCourt: (document.getElementById("frCourt").value || "").trim(),
        annee: (document.getElementById("frAnnee").value || "").trim() || window.ETAB.anneeParDefaut(),
        ville: (document.getElementById("frVille").value || "").trim()
      });
      window.location.reload();
    });
    var f = document.getElementById("frNom");
    if (f) f.focus();
  }

  if (window.ETAB && ETAB.aucun && ETAB.aucun()) {
    ecranPremierLancement();
    return;
  }
  if (AUTH && !AUTH.session()) {
    /* aucun compte : écran de création ; sinon écran de connexion */
    AUTH.ecran(function (u) { MOI = u; demarrerApp(); });
  } else {
    demarrerApp();
  }
})();
