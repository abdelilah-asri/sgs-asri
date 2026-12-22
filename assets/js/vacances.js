/* ===========================================================================
   Vacances scolaires — petite aide partagée par les pages
   Établissement de formation professionnelle 2026/2027

   Les périodes viennent de assets/js/vacances-data.js (jeu de démonstration).
   Sert à : marquer les semaines de vacances dans l'emploi du temps, les écarter
   des séances prévues du taux d'absence, et des heures « au planning ».
   Aucune période n'est devinée : sans fichier, la liste est vide.
   =========================================================================== */
(function () {
  "use strict";

  var D = window.VACANCES_DATA || { periodes: [], source: null };

  function iso(d) {
    var m = d.getMonth() + 1, j = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (j < 10 ? "0" + j : j);
  }
  function jour(isoTxt) {
    var p = String(isoTxt || "").split("-");
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function ajoute(isoTxt, n) {
    var d = jour(isoTxt);
    if (!d) return isoTxt;
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  /* période qui contient ce jour, ou null */
  function periode(isoTxt) {
    if (!isoTxt) return null;
    for (var i = 0; i < D.periodes.length; i++) {
      var p = D.periodes[i];
      if (!p.du || !p.au) continue;            /* entrée en hégire seulement : pas de date */
      if (isoTxt >= p.du && isoTxt <= p.au) return p;
    }
    return null;
  }
  function contient(isoTxt) { return periode(isoTxt) !== null; }
  /* semaine du lundi donné : vacances si un des six jours (lundi → samedi) l'est */
  function semaine(isoLundi) {
    if (!isoLundi) return null;
    for (var i = 0; i < 6; i++) {
      var p = periode(ajoute(isoLundi, i));
      if (p) return p;
    }
    return null;
  }
  /* nombre de jours ouvrés (lundi → samedi) de la semaine tombant en vacances */
  function joursSemaine(isoLundi) {
    var n = 0;
    for (var i = 0; i < 6; i++) if (contient(ajoute(isoLundi, i))) n++;
    return n;
  }
  /* la semaine entière (lundi → samedi) est en vacances */
  function semaineComplete(isoLundi) {
    return !!isoLundi && joursSemaine(isoLundi) === 6;
  }
  /* date du jour d'une séance : lundi de la semaine + n (0 = lundi) */
  function jourDe(isoLundi, n) { return ajoute(isoLundi, Number(n) || 0); }

  window.VACANCES = {
    periodes: D.periodes || [],
    source: D.source || null,
    periode: periode,
    contient: contient,
    semaine: semaine,
    semaineComplete: semaineComplete,
    joursSemaine: joursSemaine,
    jourDe: jourDe,
    ajoute: ajoute
  };
})();
