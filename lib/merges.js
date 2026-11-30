/* Règles de fusion des sauvegardes, une par app.
   Chargé par le menu et par chaque app, pour que « Restaurer » marche depuis n'importe où.
   Chaque règle reçoit (données de l'appareil, données de la sauvegarde) et renvoie {data, report}.

   - club-brouillon : brouillon des infos du club (mode admin) → on garde le plus récent.
   - tournoi : saisi uniquement par l'admin → on garde la version la plus récente.
   - carnet : sera ajouté avec la version publique du carnet. */
(function () {
  if (!window.BUD) return;
  BUD.registerMerge('club-brouillon', function (local, incoming) {
    if (!local) return { data: incoming, report: 'brouillon des infos restauré' };
    if ((incoming.modifieLe || '') > (local.modifieLe || '')) return { data: incoming, report: 'brouillon des infos remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'brouillon des infos de cet appareil conservé (plus récent)' };
  });
  BUD.registerMerge('tournoi', function (local, incoming) {
    if (!local || !local.updatedAt) return { data: incoming, report: 'tournoi restauré' };
    if ((incoming.updatedAt || '') > local.updatedAt) return { data: incoming, report: 'tournoi remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'tournoi de cet appareil conservé (plus récent ou identique)' };
  });
})();
