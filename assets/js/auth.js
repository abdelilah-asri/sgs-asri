/* ===========================================================================
   SGS ASRI — gestion de la scolarité Établissement scolaire — accès local, utilisateurs, thème, photos
   Aucune requête réseau. Tout est stocké dans localStorage du poste.
   Le code secret n'est jamais stocké en clair : seul son empreinte SHA-256
   (avec un sel aléatoire par utilisateur) est conservée.
   ========================================================================== */
window.Auth = (function () {
  "use strict";

  var K_USERS = "sgs.users.v1";
  var K_SESS = "sgs.session.v1";
  var K_PHOTOS = "sgs.photos.v1";     // photos des stagiaires
  var K_OVR = "sgs.overrides.v1";     // corrections saisies dans l'app
  var K_THEME = "sgs.theme.v1";       // thème du dernier utilisateur

  /* ------------------------------------------------------------- SHA-256 */
  var K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function utf8(s) {
    var out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0xd800 || c >= 0xe000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else { c = 0x10000 + (((c & 0x3ff) << 10) | (s.charCodeAt(++i) & 0x3ff)); out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
    }
    return out;
  }
  function sha256(str) {
    var b = utf8(String(str)), l = b.length * 8, i, j;
    b.push(0x80);
    while (b.length % 64 !== 56) b.push(0);
    for (i = 7; i >= 0; i--) b.push((l / Math.pow(2, i * 8)) & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Array(64);
    for (var off = 0; off < b.length; off += 64) {
      for (i = 0; i < 16; i++) w[i] = (b[off + i * 4] << 24) | (b[off + i * 4 + 1] << 16) | (b[off + i * 4 + 2] << 8) | b[off + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = (rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3));
        var s1 = (rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10));
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], bb = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K256[i] + w[i]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }
  function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function salt() {
    var s = "", i, a = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (i = 0; i < 16; i++) s += a.charAt(Math.floor(Math.random() * a.length));
    return s;
  }
  function empreinte(code, sel) { return sha256(sel + ":" + String(code)); }

  /* -------------------------------------------------------------- stockage */
  var MEM = {};        /* secours si le navigateur refuse le stockage local */
  var LS_OK = null;    /* null = pas encore testé */
  function lire(k, d) {
    try {
      var v = localStorage.getItem(k);
      LS_OK = true;
      return v ? JSON.parse(v) : d;
    } catch (e) {
      LS_OK = false;
      return (k in MEM) ? MEM[k] : d;
    }
  }
  function ecrire(k, v) {
    MEM[k] = v;
    try { localStorage.setItem(k, JSON.stringify(v)); LS_OK = true; return true; }
    catch (e) { LS_OK = false; return true; }   /* memoire seule : la session fonctionne */
  }
  function stockageOk() { if (LS_OK === null) lire(K_THEME, null); return LS_OK !== false; }
  function uid() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ------------------------------------------------------------ utilisateurs */
  function utilisateurs() { return lire(K_USERS, []); }
  function enregistrer(liste) { return ecrire(K_USERS, liste); }
  function parId(id) { return utilisateurs().filter(function (u) { return u.id === id; })[0] || null; }
  function parNom(nom) {
    var n = String(nom || "").trim().toLowerCase();
    return utilisateurs().filter(function (u) { return String(u.nom).toLowerCase() === n; })[0] || null;
  }
  function session() {
    var s = null;
    try { var raw = localStorage.getItem(K_SESS) || sessionStorage.getItem(K_SESS); s = raw ? JSON.parse(raw) : null; }
    catch (e) { s = lire(K_SESS, null); }
    if (!s || !s.id) return null;
    var u = parId(s.id);
    if (!u) { try { localStorage.removeItem(K_SESS); } catch (e) {} return null; }
    return u;
  }
  function premier() { return utilisateurs().length === 0; }

  function creer(o) {
    o = o || {};
    var nom = String(o.nom || "").trim();
    if (nom.length < 3) return { ok: false, msg: "Le nom d'utilisateur doit faire au moins 3 caractères." };
    if (parNom(nom)) return { ok: false, msg: "Ce nom d'utilisateur existe déjà." };
    var code = String(o.code || "");
    if (code.length < 4) return { ok: false, msg: "Le code secret doit faire au moins 4 caractères." };
    if (o.code2 != null && o.code2 !== code) return { ok: false, msg: "Les deux codes ne sont pas identiques." };
    var liste = utilisateurs();
    var u = {
      id: uid(), nom: nom, role: liste.length ? (o.role || "lecteur") : "admin",
      sel: salt(), hash: "", photo: o.photo || "", theme: o.theme || "dark",
      cree: new Date().toISOString()
    };
    u.hash = empreinte(code, u.sel);
    liste.push(u);
    if (!enregistrer(liste)) return { ok: false, msg: "Stockage local saturé : impossible d'enregistrer." };
    return { ok: true, user: u };
  }
  function changerCode(id, code, code2) {
    if (String(code || "").length < 4) return { ok: false, msg: "Le code secret doit faire au moins 4 caractères." };
    if (code2 != null && code2 !== code) return { ok: false, msg: "Les deux codes ne sont pas identiques." };
    var liste = utilisateurs(), u = liste.filter(function (x) { return x.id === id; })[0];
    if (!u) return { ok: false, msg: "Utilisateur introuvable." };
    u.sel = salt(); u.hash = empreinte(code, u.sel);
    enregistrer(liste);
    return { ok: true };
  }
  function maj(id, champs) {
    var liste = utilisateurs(), u = liste.filter(function (x) { return x.id === id; })[0];
    if (!u) return { ok: false, msg: "Utilisateur introuvable." };
    Object.keys(champs || {}).forEach(function (k) { u[k] = champs[k]; });
    enregistrer(liste);
    return { ok: true, user: u };
  }
  function supprimer(id) {
    var liste = utilisateurs().filter(function (u) { return u.id !== id; });
    if (!liste.length) return { ok: false, msg: "Impossible de supprimer le dernier utilisateur." };
    if (!liste.some(function (u) { return u.role === "admin"; })) return { ok: false, msg: "Gardez au moins un administrateur." };
    enregistrer(liste);
    var s = lire(K_SESS, null);
    if (s && s.id === id) { try { localStorage.removeItem(K_SESS); } catch (e) {} }
    return { ok: true };
  }

  function connecter(nom, code) {
    var u = parNom(nom);
    if (!u) return { ok: false, msg: "Nom d'utilisateur ou code incorrect." };
    if (empreinte(String(code || ""), u.sel) !== u.hash) return { ok: false, msg: "Nom d'utilisateur ou code incorrect." };
    ecrire(K_SESS, { id: u.id, at: new Date().toISOString() });
    ecrire(K_THEME, u.theme || "dark");
    return { ok: true, user: u };
  }
  function deconnecter() { try { localStorage.removeItem(K_SESS); } catch (e) {} }

  /* --------------------------------------------------------------- thème */
  var THEMES = ["dark", "light", "glassy"];
  function theme() {
    var t = document.documentElement.getAttribute("data-theme");
    return THEMES.indexOf(t) >= 0 ? t : "dark";
  }
  function appliquerTheme(t) {
    t = THEMES.indexOf(t) >= 0 ? t : "dark";
    document.documentElement.setAttribute("data-theme", t);
    ecrire(K_THEME, t);
    var u = session();
    if (u && u.theme !== t) maj(u.id, { theme: t });
    document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: t } }));
    return t;
  }
  function basculerTheme() {
    var i = THEMES.indexOf(theme());
    return appliquerTheme(THEMES[(i + 1) % THEMES.length]);
  }
  function libelleTheme(t) {
    return t === "light" ? "Thème clair" : (t === "glassy" ? "Thème Glassy" : "Thème sombre");
  }

  /* ------------------------------------------------------ photos et fiches */
  function cle(p) {
    if (!p) return "";
    if (p._cle) return p._cle;
    var m = String(p.massar || "").replace(/\s/g, "");
    if (m) return "m:" + m;
    var c = String(p.cin || "").replace(/\s/g, "");
    if (c) return "c:" + c;
    return "n:" + [p.nom, p.prenom, p.groupe].map(function (x) { return String(x || "").trim().toLowerCase(); }).join("|");
  }
  function photos() { return lire(K_PHOTOS, {}); }
  function photoDe(p) { var k = cle(p); return k ? (photos()[k] || "") : ""; }
  function poserPhoto(p, dataUrl) {
    var k = cle(p); if (!k) return false;
    var all = photos();
    if (dataUrl) all[k] = dataUrl; else delete all[k];
    return ecrire(K_PHOTOS, all);
  }
  function surcharges() { return lire(K_OVR, {}); }
  function surchargeDe(p) { var k = cle(p); return k ? (surcharges()[k] || null) : null; }
  function enregistrerSurcharge(p, champs) {
    var k = cle(p); if (!k) return false;
    var all = surcharges();
    var cur = all[k] || {};
    Object.keys(champs || {}).forEach(function (f) {
      var v = champs[f];
      if (v == null || String(v).trim() === "") delete cur[f]; else cur[f] = String(v);
    });
    if (!Object.keys(cur).length) delete all[k]; else all[k] = cur;
    if (!ecrire(K_OVR, all)) return false;
    Object.keys(cur).forEach(function (f) { p[f] = cur[f]; });
    return true;
  }
  function appliquerSurcharges(liste) {
    var all = surcharges(), n = 0;
    (liste || []).forEach(function (p) {
      var k = cle(p), o = k && all[k];
      if (!o) return;
      Object.keys(o).forEach(function (f) { p[f] = o[f]; });
      p._modifie = true; n++;
    });
    return n;
  }

  /* -------------------------------------------------------- redimensionner */
  function redimensionner(file, max, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height;
        var s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = function () { cb(null); };
      img.src = fr.result;
    };
    fr.onerror = function () { cb(null); };
    fr.readAsDataURL(file);
  }

  /* -------------------------------------------------------- écran d'accès */
  var ICO = {
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M2.6 12h2.4M19 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7"/>',
    moon: '<path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    leaf: '<path d="M4 20c8 1 15-4 16-16-9-1-15 4-16 12z"/><path d="M4 20c2-5 6-9 11-11"/>',
    wind: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 13h15a3 3 0 1 1-3 3"/><path d="M3 18h8a2.5 2.5 0 1 1-2.5 2.5"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.7-3.7 3.6-5.6 7.2-5.6s6.5 1.9 7.2 5.6"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/>',
    eye: '<path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 6.2A9.7 9.7 0 0 1 12 6c5.9 0 9.5 6 9.5 6a17 17 0 0 1-2.9 3.6"/><path d="M6.4 7.9A16.6 16.6 0 0 0 2.5 12s3.6 6 9.5 6a9.4 9.4 0 0 0 4-.9"/>',
    sparkle: '<path d="M12 3.2l1.9 4.7 4.7 1.9-4.7 1.9L12 16.4l-1.9-4.7L5.4 9.8l4.7-1.9z"/><path d="M18.4 15.2l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z"/>',
    book: '<path d="M3.5 5.2c2.6-1 5.4-1 8.5.6v13c-3.1-1.6-5.9-1.6-8.5-.6z"/><path d="M20.5 5.2c-2.6-1-5.4-1-8.5.6v13c3.1-1.6 5.9-1.6 8.5-.6z"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.7-3.3 3.2-5 6-5s5.3 1.7 6 5"/><circle cx="17.5" cy="9.5" r="2.6"/><path d="M16 14.7c2.4.2 4.2 1.8 4.8 4.3"/>',
    cap: '<path d="M2.6 9.2 12 5.4l9.4 3.8-9.4 3.8z"/><path d="M6.6 11.4v4.2c0 1.5 2.4 2.7 5.4 2.7s5.4-1.2 5.4-2.7v-4.2"/><path d="M21.4 9.6v4.6"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    panel: '<rect x="2.5" y="5" width="19" height="11" rx="2"/><path d="M2.5 9.5h19M8.5 5v11M15.5 5v11M12 16v4M8 20h8"/>',
    check: '<path d="M4.5 12.5l5 5 10-11"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.2"/>'
  };
  function ic(k, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICO[k] || "") + "</svg>";
  }

  /* --- carte « année scolaire » de l'écran de connexion : un repère de calendrier --- */
  function carteEcole() {
    var now = new Date();
    var an = now.getFullYear(), m = now.getMonth(); /* 0 = janvier */
    var debut = (m >= 8) ? an : an - 1;            /* année scolaire ouverte en septembre */
    var d0 = new Date(debut, 8, 1), d1 = new Date(debut + 1, 6, 30);
    var prog = Math.min(100, Math.max(0, Math.round((now - d0) * 100 / (d1 - d0))));
    var reste = Math.max(0, Math.ceil((d1 - now) / (1000 * 60 * 60 * 24 * 30.4)));
    return '<div class="g2-mini">' +
      '<div class="g2-mini-top"><b class="g2-mini-year"><span dir="ltr">' + debut + " / " + (debut + 1) + "</span></b>" +
      '<span class="g2-mini-lbl">السنة الدراسية<br>مؤسسة تعليمية</span></div>' +
      '<div class="g2-tl"><i style="width:' + prog + '%"></i></div>' +
      '<div class="g2-mini-foot g2-mini-note"><span dir="rtl">' + reste +
      " أشهر متبقية</span> · شتنبر – يونيو</div>" +
      "</div>";
  }

  /* --- indicateur réel, calculé depuis les données chargées (aucun chiffre inventé) --- */
  function indicateur() {
    try {
      var DB = window.DB;
      var P = (DB && DB.personnes) || [];
      if (!P.length) return null;
      var bac = function (p) { return String((p && (p.type || p.cursus)) || "").toLowerCase().indexOf("bac pro") >= 0; };
      var admis = P.filter(function (p) { return !bac(p); }).length;
      var pct = P.length ? Math.round(admis * 1000 / P.length) / 10 : null;
      var groupes = {};
      P.forEach(function (p) { if (p.groupe) groupes[p.groupe] = (groupes[p.groupe] || 0) + 1; });
      var codes = Object.keys(groupes).sort();
      var serie = codes.map(function (c) { return groupes[c]; });
      return {
        pct: pct, admis: admis, total: P.length,
        serie: serie, groupes: codes.length,
        legende: codes.length + " فوجاً · " + P.length + " تلميذاً"
      };
    } catch (e) { return null; }
  }
  function sparkline(serie) {
    if (!serie || serie.length < 2) return "";
    var w = 210, h = 46, max = Math.max.apply(null, serie), min = Math.min.apply(null, serie);
    var span = (max - min) || 1;
    var pts = serie.map(function (v, i) {
      var x = (i / (serie.length - 1)) * w;
      var y = h - 6 - ((v - min) / span) * (h - 14);
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    });
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + p[0] + " " + p[1]; }).join(" ");
    var area = d + " L" + w + " " + h + " L0 " + h + " Z";
    return '<svg class="spark" viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="spk" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#35e0a8" stop-opacity=".45"/><stop offset="1" stop-color="#35e0a8" stop-opacity="0"/>' +
      "</linearGradient></defs>" +
      '<path d="' + area + '" fill="url(#spk)"/>' +
      '<path d="' + d + '" fill="none" stroke="#3ee0b0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + pts[pts.length - 1][0] + '" cy="' + pts[pts.length - 1][1] + '" r="3" fill="#8ff3d6"/></svg>';
  }

  /* --- scène « salle de classe » de l'écran de connexion (thème sombre) -------
     Tableau noir, professeur, élèves à leurs pupitres, livres et cahiers.
     La lumière du jour monte avec la saisie (variable --lvl). */
  function sceneEcole() {
    return '<div class="g2-scene" id="gScene" aria-hidden="true">' +
      '<svg viewBox="0 0 440 520" preserveAspectRatio="xMidYMid slice" role="presentation">' +
      '<defs>' +
      '<linearGradient id="scWall" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#0f1d29"/><stop offset="100%" stop-color="#0a141d"/></linearGradient>' +
      '<linearGradient id="scFloor" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#13232f"/><stop offset="100%" stop-color="#0a121a"/></linearGradient>' +
      '<linearGradient id="scPane" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#2f6480"/><stop offset="100%" stop-color="#123243"/></linearGradient>' +
      '<radialGradient id="scDay" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0" stop-color="#ffe6a8" stop-opacity=".55"/>' +
      '<stop offset="100%" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="scDesk" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#2c4657"/><stop offset="100%" stop-color="#172833"/></linearGradient>' +
      '</defs>' +

      /* mur et sol */
      '<rect width="440" height="520" fill="url(#scWall)"/>' +
      '<rect y="452" width="440" height="68" fill="url(#scFloor)"/>' +
      '<path d="M0 452h440" stroke="#22404f" stroke-width="2" opacity=".7"/>' +

      /* fenêtre : lumière du jour */
      '<g class="sc-window">' +
      '<ellipse class="sc-daylight" cx="352" cy="150" rx="128" ry="150" fill="url(#scDay)"/>' +
      '<rect x="300" y="66" width="118" height="150" rx="8" fill="url(#scPane)" stroke="#3c5a6b" stroke-width="2"/>' +
      '<path d="M359 66v150M300 141h118" stroke="#3c5a6b" stroke-width="2"/>' +
      '<rect x="290" y="214" width="138" height="9" rx="4" fill="#2b4453"/>' +
      '</g>' +

      /* tableau noir */
      '<g class="sc-board">' +
      '<rect x="24" y="58" width="240" height="150" rx="10" fill="#0f2b26" stroke="#2f5b50" stroke-width="2"/>' +
      '<rect x="24" y="206" width="240" height="10" rx="4" fill="#24414a"/>' +
      '<g stroke="#8fe3c0" stroke-width="2" stroke-linecap="round" opacity=".5">' +
      '<path d="M46 94h84"/><path d="M46 114h122"/><path d="M46 134h66"/><path d="M46 176h132"/>' +
      '</g>' +
      '<text x="186" y="118" fill="#ffe6a8" font-family="Ubuntu, sans-serif" font-size="25" font-weight="700" opacity=".9">ABC</text>' +
      '<g stroke="#ffe6a8" stroke-width="2" opacity=".55" stroke-linecap="round">' +
      '<path d="M186 168h56"/><path d="M186 182h34"/>' +
      '</g>' +
      '</g>' +

      /* professeur devant le tableau */
      '<g class="sc-teacher">' +
      '<circle cx="300" cy="252" r="14" fill="#e8c9a6"/>' +
      '<path d="M300 268c-17 0-27 13-29 31l-3 43h64l-3-43c-2-18-12-31-29-31z" fill="#2f5566"/>' +
      '<path d="M278 290c-13 7-21 18-25 33" stroke="#2f5566" stroke-width="9" stroke-linecap="round"/>' +
      '<path d="M274 232c6-9 20-10 27-2" stroke="#1d2b36" stroke-width="7" stroke-linecap="round"/>' +
      '</g>' +

      /* rangée du fond : deux élèves */
      '<g class="sc-pupils">' +
      '<g transform="translate(0 0)">' +
      '<circle cx="96" cy="330" r="17" fill="#e8c9a6"/>' +
      '<path d="M79 328c0-13 8-20 17-20s17 7 17 20z" fill="#1d2b36"/>' +
      '<path d="M96 350c-19 0-30 12-32 30h64c-2-18-13-30-32-30z" fill="#35607a"/>' +
      '</g>' +
      '<g transform="translate(96 0)">' +
      '<circle cx="96" cy="330" r="17" fill="#dcb994"/>' +
      '<path d="M79 328c0-13 8-20 17-20s17 7 17 20z" fill="#2a3b48"/>' +
      '<path d="M96 350c-19 0-30 12-32 30h64c-2-18-13-30-32-30z" fill="#2c4f63"/>' +
      '</g>' +
      '</g>' +

      /* pupitres du premier rang */
      '<g class="sc-desks">' +
      '<rect x="34" y="392" width="168" height="13" rx="5" fill="url(#scDesk)" stroke="#3d5a6b" stroke-width="1"/>' +
      '<path d="M48 405v40M188 405v40" stroke="#22404f" stroke-width="5" stroke-linecap="round"/>' +
      '<rect x="238" y="392" width="168" height="13" rx="5" fill="url(#scDesk)" stroke="#3d5a6b" stroke-width="1"/>' +
      '<path d="M252 405v40M392 405v40" stroke="#22404f" stroke-width="5" stroke-linecap="round"/>' +
      '</g>' +

      /* livres et cahiers ouverts sur les pupitres */
      '<g class="sc-books">' +
      '<path d="M62 384l30-8 4 12-30 8z" fill="#f2b544" opacity=".92"/>' +
      '<path d="M96 376l28 8-4 12-28-8z" fill="#e8eff7" opacity=".9"/>' +
      '<path d="M262 386l34-6 3 11-34 6z" fill="#35d9a4" opacity=".85"/>' +
      '<path d="M300 380l30 8-3 11-30-8z" fill="#e8eff7" opacity=".9"/>' +
      '</g>' +

      /* élève du premier rang, de dos, avec son cahier */
      '<g class="sc-front">' +
      '<circle cx="128" cy="440" r="19" fill="#e8c9a6"/>' +
      '<path d="M109 438c0-14 9-22 19-22s19 8 19 22z" fill="#1d2b36"/>' +
      '<path d="M128 462c-22 0-34 13-36 33h72c-2-20-14-33-36-33z" fill="#3a6b86"/>' +
      '<path d="M196 486h64l-6 16h-52z" fill="#e8eff7" opacity=".85"/>' +
      '<path d="M198 488h60" stroke="#b9c9d8" stroke-width="1.5" opacity=".7"/>' +
      '</g>' +

      /* globe et craie posés sur le pupitre */
      '<g class="sc-globe">' +
      '<circle cx="366" cy="378" r="11" fill="#35d9a4" opacity=".85"/>' +
      '<path d="M355 378h22M366 367v22M358 370c6 5 6 11 0 16" stroke="#0a141d" stroke-width="1.2" opacity=".5" fill="none"/>' +
      '<path d="M366 389v6M360 396h12" stroke="#8fa6b8" stroke-width="2" stroke-linecap="round"/>' +
      '</g>' +
      '</svg></div>';
  }

  function ecran(cb) {
    var vide = premier();
    var st = indicateur();
    var cartes = "";

    var visuel =
      '<section class="g2-visual" aria-hidden="true">' +
      '<div class="g2-photo"></div>' +
      '<div class="g2-veil"></div>' +
      sceneEcole() +
      '<div class="g2-glass">' +
      '<h1>نظام تدبير الحياة المدرسية</h1>' +
      '<p class="g2-tagline">مصلحة شؤون التلاميذ</p>' +
      '<div class="g2-chips">' +
      '<span class="g2-chip">' + ic("book") + " قاعات الدراسة</span>" +
      '<span class="g2-chip">' + ic("users") + " التلاميذ</span>" +
      '<span class="g2-chip">' + ic("cap") + " الدراسة والامتحانات</span>" +
      "</div></div>" +
      carteEcole() +
      "</section>";

    var oeil =
      '<button type="button" class="g2-eye" id="gEye" aria-label="إظهار الكود">' + ic("eye") + "</button>";

    var champs =
      '<div class="g2-field"><label for="gNom">اسم المستخدم</label>' +
      '<div class="g2-input">' + ic("user") + '<input type="text" id="gNom" autocomplete="username" spellcheck="false" placeholder="مثال: nom.utilisateur" dir="ltr"></div></div>' +
      '<div class="g2-field"><label for="gCode">كلمة المرور</label>' +
      '<div class="g2-input">' + ic("lock") + '<input type="password" id="gCode" autocomplete="' + (vide ? "new-password" : "current-password") + '" placeholder="' + (vide ? "4 أحرف على الأقل" : "كلمة المرور") + '" dir="ltr">' + oeil + "</div></div>" +
      (vide ? '<div class="g2-field"><label for="gCode2">تأكيد كلمة المرور</label>' +
        '<div class="g2-input">' + ic("lock") + '<input type="password" id="gCode2" autocomplete="new-password" placeholder="أعد كتابة نفس الكود" dir="ltr"></div></div>' : "");

    var photo = vide ?
      '<div class="g2-photo-row"><span class="g2-ava" id="gAva">' + ic("user") + "</span>" +
      "<div><b>الصورة الشخصية</b><span>اختيارية — تظهر في حسابكم</span></div>" +
      '<label class="g2-btn ghost">اختيار صورة<input type="file" id="gPhoto" accept="image/*" hidden></label></div>' : "";

    var options = vide ? "" :
      '<div class="g2-row">' +
      '<label class="g2-check"><input type="checkbox" id="gMem" checked><span>' + ic("check") + "</span> تذكرني</label>" +
      '<button type="button" class="g2-link" id="gForgot">نسيت كلمة المرور؟</button></div>';

    var form =
      '<section class="g2-form">' +
      '<div class="g2-brand"><img src="assets/img/logo.png" alt="SGS ASRI">' +
      "<div><b>SGS ASRI</b><span>Système de gestion de la scolarité</span></div></div>" +
      "<h2>" + (vide ? "إنشاء حساب المسؤول" : "تسجيل الدخول إلى حسابكم") + "</h2>" +
      "<p class=\"g2-sub\">" + (vide
        ? "أول تشغيل على هذا الجهاز. اختر اسماً وكلمة مرور لمسؤول المنصة — لا يوجد أي كود افتراضي."
        : "أدخل اسم المستخدم وكلمة المرور للوصول إلى حسابكم.") + "</p>" +
      '<div class="g2-fields">' + champs + photo + "</div>" +
      options +
      '<div class="g2-err" id="gErr" hidden></div>' +
      '<button type="button" class="g2-btn primary" id="gGo">' +
      (vide ? "إنشاء الحساب والدخول" : "تسجيل الدخول") + ic("user") + "</button>" +
      '<div class="g2-or"><span>أو</span></div>' +
      '<p class="g2-note">' + ic("info") +
      (vide
        ? "كلمة المرور لا تُخزَّن كنص صريح: تُحفظ بصمة SHA-256 مع ملح خاص بكل حساب على هذا الجهاز."
        : "الدخول محلي فقط وبدون إنترنت. الحسابات والبيانات تبقى على هذا الجهاز.") + "</p>" +
      (stockageOk() ? "" : '<p class="g2-warn">' + ic("info") + "هذا المتصفح يرفض التخزين المحلي: الحساب والتعديلات لن تُحفظ بعد الإغلاق.</p>") +
      '<div class="g2-foot">Établissement scolaire · application autonome</div>' +
      "</section>";

    var wrap = document.createElement("div");
    wrap.className = "gate";
    wrap.id = "gate";
    wrap.setAttribute("dir", "rtl");
    wrap.setAttribute("lang", "ar");
    wrap.innerHTML = '<div class="gate2">' + form + visuel + "</div>";
    document.body.appendChild(wrap);
    document.body.classList.add("gated");

    /* --- scène de classe : la lumière du jour suit la saisie --- */
    var scene = wrap.querySelector("#gScene");
    var champNom = wrap.querySelector("#gNom");
    var champCode = wrap.querySelector("#gCode");
    var anime = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    function majScene() {
      if (!scene) return;
      var n = (champNom && champNom.value ? champNom.value.length : 0);
      var c = (champCode && champCode.value ? champCode.value.length : 0);
      scene.style.setProperty("--lvl", String(0.10 + Math.min(1, (n + c) / 10) * 0.85));
    }
    /* La scène repart toujours de zéro, même quand le navigateur préremplit les
       champs sans émettre d'événement « input » (cas après une déconnexion). */
    if (scene) {
      scene.style.setProperty("--lvl", "0.10");
      scene.classList.remove("lit");
    }
    [0, 60, 200, 500, 1200, 2500].forEach(function (ms) { setTimeout(majScene, ms); });
    ["input", "change", "keyup", "focus", "paste"].forEach(function (ev) {
      if (champNom) champNom.addEventListener(ev, majScene);
      if (champCode) champCode.addEventListener(ev, majScene);
    });
    window.addEventListener("pageshow", function () {
      if (!scene) return;
      scene.classList.remove("lit");
      scene.style.setProperty("--batt", "0");
      setTimeout(majScene, 60);
    });
    majScene();
    function allumer(fn) {
      if (!scene) { fn(); return; }
      scene.classList.add("lit");
      scene.style.setProperty("--lvl", "1");
      scene.style.setProperty("--batt", "1");
      setTimeout(fn, anime ? 650 : 0);
    }

    var photoData = "";
    var inp = wrap.querySelector("#gPhoto");
    if (inp) {
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        redimensionner(f, 320, function (d) {
          photoData = d || "";
          var ava = wrap.querySelector("#gAva");
          if (ava && d) ava.innerHTML = '<img src="' + d + '" alt="">';
        });
      });
    }
    var eye = wrap.querySelector("#gEye");
    if (eye) {
      eye.addEventListener("click", function () {
        var c = wrap.querySelector("#gCode");
        var show = c.type === "password";
        c.type = show ? "text" : "password";
        eye.innerHTML = ic(show ? "eyeoff" : "eye");
        eye.setAttribute("aria-label", show ? "إخفاء الكود" : "إظهار الكود");
      });
    }
    var forgot = wrap.querySelector("#gForgot");
    if (forgot) {
      forgot.addEventListener("click", function () {
        var e = wrap.querySelector("#gErr");
        e.hidden = false;
        e.className = "g2-err info";
        e.textContent = "لا يمكن استرجاع كلمة المرور. اطلب من مسؤول النظام إعادة تعيينها من صفحة «المستخدمون والوصول».";
      });
    }
    function err(m) {
      var e = wrap.querySelector("#gErr");
      e.className = "g2-err";
      e.textContent = m; e.hidden = false;
      var f = wrap.querySelector(".g2-form");
      f.classList.remove("shake");
      void f.offsetWidth;
      f.classList.add("shake");
      if (scene) {
        scene.classList.add("err");
        setTimeout(function () { scene.classList.remove("err"); }, 640);
      }
    }
    var MEM = "remember";
    function go() {
      var nom = wrap.querySelector("#gNom").value;
      var code = wrap.querySelector("#gCode").value;
      var r;
      if (premier()) {
        r = creer({ nom: nom, code: code, code2: wrap.querySelector("#gCode2").value, photo: photoData, theme: "dark" });
        if (!r.ok) return err(traduire(r.msg));
        connecter(nom, code);
      } else {
        r = connecter(nom, code);
        if (!r.ok) return err(traduire(r.msg));
        var mem = wrap.querySelector("#gMem");
        if (mem && !mem.checked) {
          try {
            var s = localStorage.getItem(K_SESS);
            if (s) { sessionStorage.setItem(K_SESS, s); localStorage.removeItem(K_SESS); }
          } catch (e) { }
        }
      }
      allumer(function () {
        appliquerTheme((session() || {}).theme || "dark");
        wrap.remove();
        document.body.classList.remove("gated");
        if (cb) cb(session());
      });
    }
    function traduire(m) {
      var t = {
        "Le nom d'utilisateur doit faire au moins 3 caractères.": "اسم المستخدم يجب أن يكون 3 أحرف على الأقل.",
        "Ce nom d'utilisateur existe déjà.": "اسم المستخدم مستعمل من قبل.",
        "Le code secret doit faire au moins 4 caractères.": "كلمة المرور يجب أن تكون 4 أحرف على الأقل.",
        "Les deux codes ne sont pas identiques.": "الكودان غير متطابقين.",
        "Stockage local saturé : impossible d'enregistrer.": "الذاكرة المحلية ممتلئة: تعذّر الحفظ.",
        "Nom d'utilisateur ou code incorrect.": "اسم المستخدم أو كلمة المرور غير صحيحة."
      };
      return t[m] || m;
    }
    wrap.querySelector("#gGo").addEventListener("click", go);
    wrap.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    setTimeout(function () { var n = wrap.querySelector("#gNom"); if (n) n.focus(); }, 80);
  }

  /* ------------------------------------------------------------ démarrage */
  function demarrer(cb) {
    var t = lire(K_THEME, null);
    if (t) document.documentElement.setAttribute("data-theme", t === "light" ? "light" : "dark");
    var u = session();
    if (u) { appliquerTheme(u.theme || t || "dark"); if (cb) cb(u); return true; }
    ecran(cb);
    return false;
  }

  return {
    demarrer: demarrer, session: session, premier: premier,
    utilisateurs: utilisateurs, creer: creer, maj: maj, supprimer: supprimer,
    changerCode: changerCode, connecter: connecter, deconnecter: deconnecter,
    theme: theme, appliquerTheme: appliquerTheme, basculerTheme: basculerTheme,
    libelleTheme: libelleTheme, THEMES: THEMES,
    cle: cle, photoDe: photoDe, poserPhoto: poserPhoto,
    surchargeDe: surchargeDe, enregistrerSurcharge: enregistrerSurcharge, appliquerSurcharges: appliquerSurcharges,
    redimensionner: redimensionner, sha256: sha256, ic: ic, ecran: ecran, stockageOk: stockageOk
  };
})();
