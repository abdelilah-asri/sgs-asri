/* ===========================================================================
   SGS ASRI — établissements, réglages, imports et documents.

   Chaque établissement possède ses propres réglages, ses imports et ses
   documents. Les clés de stockage sont préfixées par l'identifiant de
   l'établissement (sgs.<id>.…) : deux établissements ouverts sur le même
   poste ne partagent rien.

   Tout reste dans le navigateur : localStorage pour les réglages et les
   données importées (texte), IndexedDB pour les fichiers déposés (Word, PDF,
   images), qui peuvent peser plusieurs mégaoctets.
   =========================================================================== */
(function () {
  "use strict";

  var K_ETABS = "sgs.etabs.v1";          // profils d'établissement + établissement actif
  var IDB_NOM = "sgs-asri-documents";
  var IDB_STORE = "fichiers";

  var LIMITE_FICHIER = 10 * 1024 * 1024;   // 10 Mo par document
  var LIMITE_TOTAL = 80 * 1024 * 1024;     // 80 Mo pour l'ensemble des documents

  var TYPES_DOC = {
    pdf: "PDF", docx: "Word", doc: "Word", odt: "OpenDocument", rtf: "RTF",
    png: "Image", jpg: "Image", jpeg: "Image", webp: "Image", svg: "Image"
  };

  var memoire = {};                        // repli si localStorage refuse d'écrire

  /* ------------------------------------------------------------- stockage */
  function lire(cle, defaut) {
    try {
      var v = localStorage.getItem(cle);
      if (v == null) return cle in memoire ? memoire[cle] : defaut;
      return JSON.parse(v);
    } catch (e) { return cle in memoire ? memoire[cle] : defaut; }
  }
  function ecrire(cle, val) {
    memoire[cle] = val;
    try { localStorage.setItem(cle, JSON.stringify(val)); return true; }
    catch (e) { return false; }
  }
  function oter(cle) {
    delete memoire[cle];
    try { localStorage.removeItem(cle); } catch (e) { }
  }

  /* ------------------------------------------------------------- profils */
  var etat = lire(K_ETABS, null);
  if (!etat || !etat.liste || !etat.liste.length) etat = null;

  function profilDemo() {
    return {
      id: "demo",
      demo: true,
      nom: "Établissement de formation professionnelle",
      nomCourt: "",
      annee: "2026/2027",
      ville: "",
      filieres: [],
      groupes: [],
      cree: new Date().toISOString()
    };
  }

  /* Année scolaire par défaut : celle qui court à la date du jour. */
  function anneeParDefaut() {
    var d = new Date();
    var a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
    return a + "/" + (a + 1);
  }

  /* Aucun établissement n'est créé d'office : au premier lancement, l'écran
     d'accueil demande le nom et l'année, puis l'application démarre vide. */
  function init() { }

  function sauverEtat() { return ecrire(K_ETABS, etat); }
  function profils() { return etat ? etat.liste : []; }
  function profil() {
    if (!etat || !etat.liste || !etat.liste.length) {
      return { id: "", demo: false, nom: "Établissement", nomCourt: "", annee: anneeParDefaut(),
        ville: "", adresse: "", filieres: [], groupes: [] };
    }
    for (var i = 0; i < etat.liste.length; i++) if (etat.liste[i].id === etat.actif) return etat.liste[i];
    return etat.liste[0];
  }
  function ns(suffixe) { return "sgs." + profil().id + "." + suffixe; }

  function nouveauId(nom) {
    var base = String(nom || "etab").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "etab";
    var id = base, n = 2;
    while (profils().some(function (p) { return p.id === id; })) id = base + "-" + (n++);
    return id;
  }

  function creer(champs) {
    if (!etat) etat = { version: 1, actif: "", liste: [] };
    var p = {
      id: nouveauId(champs.nom),
      demo: false,
      nom: String(champs.nom || "Nouvel établissement").trim(),
      nomCourt: String(champs.nomCourt || champs.nom || "Établissement").trim(),
      annee: String(champs.annee || "2026/2027").trim(),
      ville: String(champs.ville || "").trim(),
      filieres: [],
      groupes: [],
      cree: new Date().toISOString()
    };
    etat.liste.push(p);
    etat.actif = p.id;
    sauverEtat();
    return p;
  }

  function activer(id) {
    if (!profils().some(function (p) { return p.id === id; })) return false;
    etat.actif = id;
    sauverEtat();
    return true;
  }

  function supprimer(id) {
    var p = profils().filter(function (x) { return x.id === id; })[0];
    if (!p) return false;
    if (p.demo) return false;                       // la démonstration reste toujours disponible
    if (profils().length < 2) return false;
    etat.liste = etat.liste.filter(function (x) { return x.id !== id; });
    oter("sgs." + id + ".imports.v1");
    oter("sgs." + id + ".documents.v1");
    oter("sgs." + id + ".modules.v1");
    if (etat.actif === id) etat.actif = etat.liste[0].id;
    sauverEtat();
    return true;
  }

  function enregistrer(champs) {
    var p = profil();
    ["nom", "nomCourt", "annee", "ville", "adresse"].forEach(function (k) {
      if (champs[k] != null) p[k] = String(champs[k]).trim();
    });
    if (!p.nom) p.nom = "Établissement de formation professionnelle";
    sauverEtat();
    return p;
  }

  function normTexte(x) {
    return String(x == null ? "" : x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function personnesToutes() {
    /* même périmètre que l'application : la démonstration garde son jeu de
       données, un établissement créé ne contient que ses imports */
    var base = profil().demo ? ((window.DB && window.DB.personnes) || []) : [];
    try { base = base.concat(personnesImportees()); } catch (e) { }
    return base;
  }
  /* code court d'une filière : « Systèmes Energie Solaire (SES) » -> SES */
  function codeDe(v) {
    var s = String(v || "").trim();
    if (!s) return "";
    var m = s.match(/\(([A-Za-z0-9]{2,6})\)/);
    if (m) return m[1].toUpperCase();
    if (s.length <= 6 && /^[A-Za-z0-9]+$/.test(s)) return s.toUpperCase();
    return s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  /* Filières présentes dans les données de l'établissement (démonstration ou
     imports) : rien n'est codé en dur, tout vient des fiches. */
  /* Code d'une filière telle qu'elle apparaît dans les fiches : si un libellé
     déclaré correspond (même nom, ou nom suivi d'une précision entre
     parenthèses), on reprend son code. Sinon on en déduit un code court. */
  function codeDeValeur(v) {
    var s = String(v || "").trim();
    if (!s) return "";
    var n = normTexte(s);
    var declares = (profil().filieres || []);
    for (var i = 0; i < declares.length; i++) {
      var ln = normTexte(declares[i].libelle || declares[i].code);
      var cn = normTexte(declares[i].code);
      if (n === ln || n === cn || n.indexOf(ln + " ") === 0 || n.indexOf(ln + "(") === 0) {
        return String(declares[i].code).toUpperCase();
      }
    }
    return codeDe(s);
  }
  function filieresDonnees() {
    var par = {};
    personnesToutes().forEach(function (p) {
      var f = String(p.filiere || "").trim();
      if (!f) return;
      var c = codeDeValeur(f);
      if (!c || par[c]) return;
      par[c] = { code: c, libelle: f, source: "données" };
    });
    return Object.keys(par).sort().map(function (k) { return par[k]; });
  }

  /* Filières de l'établissement : celles définies par l'administrateur, puis
     celles que les données apportent et qui ne sont pas encore déclarées. */
  function filieresEffectives() {
    var out = (profil().filieres || []).map(function (f) {
      return { code: String(f.code).toUpperCase(), libelle: f.libelle || f.code, source: "réglages" };
    });
    filieresDonnees().forEach(function (f) {
      var connu = out.some(function (x) { return x.code === f.code || normTexte(x.libelle) === normTexte(f.libelle); });
      if (!connu) out.push(f);
    });
    return out;
  }

  /* groupe -> code de filière : réglages d'abord, données ensuite */
  function filieresParGroupe() {
    var eff = filieresEffectives(), out = {};
    function codeGroupe(v) {
      var s = String(v || "").trim();
      if (!s) return "";
      var n = normTexte(s);
      for (var i = 0; i < eff.length; i++) {
        var ln = normTexte(eff[i].libelle), cn = normTexte(eff[i].code);
        if (cn === n || ln === n || n.indexOf(ln + " ") === 0 || n.indexOf(ln + "(") === 0) return eff[i].code;
      }
      return codeDeValeur(s);
    }
    (profil().groupes || []).forEach(function (g) {
      if (g.filiere) out[String(g.code).toUpperCase()] = codeGroupe(g.filiere);
    });
    personnesToutes().forEach(function (p) {
      var c = String(p.groupe || "").toUpperCase();
      if (!c || out[c]) return;
      var f = codeGroupe(p.filiere);
      if (f) out[c] = f;
    });
    return out;
  }

  function ajouterFiliere(code, libelle) {
    var p = profil(), c = String(code || "").trim().toUpperCase();
    if (!c) return false;
    if (p.filieres.some(function (f) { return f.code === c; })) return false;
    p.filieres.push({ code: c, libelle: String(libelle || c).trim() });
    sauverEtat();
    return true;
  }
  function retirerFiliere(code) {
    var p = profil();
    p.filieres = p.filieres.filter(function (f) { return f.code !== code; });
    sauverEtat();
  }
  function ajouterGroupe(code, filiere, annee) {
    var p = profil(), c = String(code || "").trim().toUpperCase();
    if (!c) return false;
    if (p.groupes.some(function (g) { return g.code === c; })) return false;
    p.groupes.push({ code: c, filiere: String(filiere || "").trim(), annee: String(annee || "1"), effectif: 0 });
    p.groupes.sort(function (a, b) { return a.code.localeCompare(b.code, "fr", { numeric: true }); });
    sauverEtat();
    return true;
  }
  function retirerGroupe(code) {
    var p = profil();
    p.groupes = p.groupes.filter(function (g) { return g.code !== code; });
    sauverEtat();
  }

  /* -------------------------------------------------------------- imports */
  function imports() {
    var l = lire(ns("imports.v1"), []);
    return Object.prototype.toString.call(l) === "[object Array]" ? l : [];
  }
  function sauverImports(l) { return ecrire(ns("imports.v1"), l); }
  function ajouterImport(ds) { var l = imports(); l.unshift(ds); sauverImports(l); return ds; }
  function supprimerImport(id) { sauverImports(imports().filter(function (d) { return d.id !== id; })); }
  function importDeCible(cible) { return imports().filter(function (d) { return d.cible === cible; }); }

  /* Personnes importées, à la forme attendue par l'application (DB.personnes). */
  function personnesImportees() {
    var out = [];
    imports().filter(function (d) { return d.cible === "stagiaires"; }).forEach(function (d) {
      (d.lignes || []).forEach(function (r, i) {
        out.push({
          nom: r.nom || "", prenom: r.prenom || "", nomAr: "", prenomAr: "",
          cin: r.cin || "", massar: r.massar || "", email: r.email || "", tel: r.tel || "", telTuteur: "",
          genre: r.genre || "", filiere: r.filiere || "", groupe: r.groupe || "",
          annee: r.annee || "", type: "Stagiaire", cursus: r.cursus || "", internat: r.internat || "", chambre: r.chambre || "",
          naissance: r.naissance || "", villeNaissance: r.villeNaissance || "", villeResidence: r.villeResidence || "",
          adresse: r.adresse || "", nationalite: r.nationalite || "", moyenne: r.moyenne || "", noteEntretien: "",
          serie: "", lycee: r.lycee || "", province: "", academie: "",
          statutSource: "Import", paiement2A: "", bourse: r.bourse || "", langues: "",
          doublon: "", conflit: "",
          source: d.fichier || "import", ligneSource: i + 2,
          _import: d.id, _dsNom: d.nom
        });
      });
    });
    return out;
  }

  /* Emploi du temps importé : le dernier import de ce type pour l'établissement
     ouvert, à la forme attendue par les modules (EDT_DATA). */
  function emploi() {
    var l = imports().filter(function (d) { return d.cible === "emploi" && d.edt && (d.edt.semaines || []).length; });
    return l.length ? l[0].edt : null;
  }

  /* Absences importées, à la forme attendue par le module « feuille d'absence ». */
  function absencesImportees() {
    var out = [];
    imports().filter(function (d) { return d.cible === "absences"; }).forEach(function (d) {
      (d.lignes || []).forEach(function (r) {
        out.push({
          id: "imp" + d.id + "-" + (r._n || out.length),
          groupe: (r.groupe || "").toUpperCase(), semaine: lundiDe(r.date), nom: r.nom || "",
          date: r.date || "", heures: r.heures || "",
          creneaux: r.creneaux || (r.heures ? r.heures + " h" : ""),
          motif: r.motif || "Absence", just: r.just || "", fichier: d.fichier || "",
          cree: d.cree || "", _import: d.id
        });
      });
    });
    return out;
  }

  function lundiDe(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    var j = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() - (j - 1));
    return d.toISOString().slice(0, 10);
  }

  /* ------------------------------------------------------------ documents */
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error("ce navigateur n'a pas d'IndexedDB")); return; }
      var r = indexedDB.open(IDB_NOM, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "id" });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("base locale inaccessible")); };
    });
  }

  function docs() {
    var l = lire(ns("documents.v1"), []);
    return Object.prototype.toString.call(l) === "[object Array]" ? l : [];
  }
  function sauverDocs(l) { return ecrire(ns("documents.v1"), l); }
  function poidsTotal() {
    return docs().reduce(function (a, d) { return a + (d.taille || 0); }, 0);
  }
  function extensionDe(nom) {
    var m = /\.([a-z0-9]+)$/i.exec(String(nom || ""));
    return m ? m[1].toLowerCase() : "";
  }
  function typeDoc(nom) { return TYPES_DOC[extensionDe(nom)] || ""; }

  function ajouterDocument(file) {
    return new Promise(function (res, rej) {
      var ext = extensionDe(file && file.name);
      if (!TYPES_DOC[ext]) {
        rej(new Error("format non accepté (" + (ext ? "." + ext : "inconnu") + ") : " +
          "PDF, Word (.docx, .doc), OpenDocument, RTF ou image"));
        return;
      }
      if (file.size > LIMITE_FICHIER) {
        rej(new Error("fichier trop lourd : " + mo(file.size) + " (maximum " + mo(LIMITE_FICHIER) + " par document)"));
        return;
      }
      if (poidsTotal() + file.size > LIMITE_TOTAL) {
        rej(new Error("espace documents plein : " + mo(poidsTotal()) + " déjà déposés sur " + mo(LIMITE_TOTAL) +
          ". Supprimez un document avant d'en ajouter un autre."));
        return;
      }
      var fr = new FileReader();
      fr.onerror = function () { rej(new Error("lecture du fichier impossible")); };
      fr.onload = function () {
        var meta = {
          id: profil().id + ":" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          nom: String(file.name || "document"),
          ext: ext,
          type: TYPES_DOC[ext],
          mime: file.type || mimeDe(ext),
          taille: file.size,
          date: new Date().toISOString(),
          cible: "",
          note: ""
        };
        idb().then(function (db) {
          var tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put({ id: meta.id, blob: new Blob([fr.result], { type: meta.mime }) });
          tx.oncomplete = function () {
            db.close();
            var l = docs(); l.unshift(meta); sauverDocs(l);
            res(meta);
          };
          tx.onerror = function () { db.close(); rej(tx.error || new Error("enregistrement impossible")); };
        }).catch(rej);
      };
      fr.readAsArrayBuffer(file);
    });
  }

  function mimeDe(ext) {
    return { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      doc: "application/msword", odt: "application/vnd.oasis.opendocument.text", rtf: "application/rtf",
      png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" }[ext] || "application/octet-stream";
  }

  function lireDocument(id) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(IDB_STORE, "readonly");
        var rq = tx.objectStore(IDB_STORE).get(id);
        rq.onsuccess = function () { db.close(); res(rq.result ? rq.result.blob : null); };
        rq.onerror = function () { db.close(); rej(rq.error); };
      });
    });
  }

  function supprimerDocument(id) {
    sauverDocs(docs().filter(function (d) { return d.id !== id; }));
    return idb().then(function (db) {
      var tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      db.close();
      return true;
    }).catch(function () { return true; });
  }

  function mo(n) {
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1).replace(".", ",") + " Mo";
    return Math.max(1, Math.round(n / 1024)) + " Ko";
  }

  /* --------------------------------------------------------------- sortie */
  /* année scolaire de l'établissement ouvert, pour les autres modules */
  window.anScol = function () {
    try { return (window.ETAB && ETAB.annee()) || "2026/2027"; } catch (e) { return "2026/2027"; }
  };
  window.etabNom = function () {
    try { return (window.ETAB && ETAB.nom()) || "Établissement de formation professionnelle"; } catch (e) { return "Établissement de formation professionnelle"; }
  };

  /* L'emploi du temps importé remplace celui de la démonstration pour les
     modules qui le lisent (emploi du temps, programme, taux d'absence).
     Ce bloc s'exécute avant emploi.js : voir l'ordre des scripts dans index.html. */
  try {
    var edtImporte = emploi();
    if (edtImporte) window.EDT_DATA = edtImporte;
  } catch (e) { }

  window.ETAB = {
    init: init,
    profil: profil,
    profils: profils,
    activer: activer,
    creer: creer,
    supprimer: supprimer,
    enregistrer: enregistrer,
    ns: ns,
    aucun: function () { return !etat || !etat.liste || !etat.liste.length; },
    anneeParDefaut: anneeParDefaut,
    nom: function () { return profil().nom; },
    nomCourt: function () { return profil().nomCourt || profil().nom; },
    annee: function () { return profil().annee || "2026/2027"; },
    ville: function () { return profil().ville || ""; },
    filieres: function () { return profil().filieres || []; },
    filieresEffectives: filieresEffectives,
    filieresDonnees: filieresDonnees,
    codeDeFiliere: codeDe,
    codeFiliereGroupe: function (code) { return filieresParGroupe()[String(code || "").toUpperCase()] || ""; },
    libelleFiliere: function (code) {
      var c = String(code || "").toUpperCase();
      var f = filieresEffectives().filter(function (x) { return x.code === c; })[0];
      return f ? f.libelle : (c === "AUTRE" ? "Filière non définie" : c);
    },
    groupes: function () { return profil().groupes || []; },
    ajouterFiliere: ajouterFiliere,
    retirerFiliere: retirerFiliere,
    ajouterGroupe: ajouterGroupe,
    retirerGroupe: retirerGroupe,
    imports: imports,
    emploi: emploi,
    ajouterImport: ajouterImport,
    supprimerImport: supprimerImport,
    importDeCible: importDeCible,
    personnesImportees: personnesImportees,
    absencesImportees: absencesImportees,
    docs: docs,
    ajouterDocument: ajouterDocument,
    lireDocument: lireDocument,
    supprimerDocument: supprimerDocument,
    poidsTotal: poidsTotal,
    typeDoc: typeDoc,
    mo: mo,
    LIMITE_FICHIER: LIMITE_FICHIER,
    LIMITE_TOTAL: LIMITE_TOTAL,
    TYPES_DOC: TYPES_DOC
  };
})();
