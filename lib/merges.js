/* Règles de fusion des sauvegardes, une par app.
   Chargé par le menu et par chaque app, pour que « Restaurer » marche depuis n'importe où.
   Chaque règle reçoit (données de l'appareil, données de la sauvegarde) et renvoie {data, report}.

   - club-brouillon : brouillon des infos du club (mode admin) → on garde le plus récent.
   - tournoi, carnet : seront ajoutés avec les versions publiques de ces apps. */
(function () {
  if (!window.BUD) return;
  BUD.registerMerge('club-brouillon', function (local, incoming) {
    if (!local) return { data: incoming, report: 'brouillon des infos restauré' };
    if ((incoming.modifieLe || '') > (local.modifieLe || '')) return { data: incoming, report: 'brouillon des infos remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'brouillon des infos de cet appareil conservé (plus récent)' };
  });
})();
