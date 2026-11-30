/* Règles de fusion des sauvegardes, une par app.
   Chargé par le menu et par chaque app, pour que « Restaurer » marche depuis n'importe où.
   Chaque règle reçoit (données de l'appareil, données de la sauvegarde) et renvoie {data, report}.

   - club-brouillon : brouillon des infos du club (mode admin) → on garde le plus récent.
   - tournoi : saisi uniquement par l'admin → on garde la version la plus récente.
   - carnet : fusion élément par élément (parcours, joueurs, rondes) ; en cas de doublon, la version modifiée
     le plus récemment gagne ; une suppression plus récente qu'une modification l'emporte. */
(function () {
  if (!window.BUD) return;
  BUD.registerMerge('club-brouillon', function (local, incoming) {
    if (!local) return { data: incoming, report: 'brouillon des infos restauré' };
    if ((incoming.modifieLe || '') > (local.modifieLe || '')) return { data: incoming, report: 'brouillon des infos remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'brouillon des infos de cet appareil conservé (plus récent)' };
  });
  function mergeCarnet(local, incoming) {
    if (!local) return { data: incoming, report: 'carnet restauré' };
    const out = JSON.parse(JSON.stringify(local)); out.suppr = out.suppr || {};
    let added = 0, updated = 0, removed = 0;
    for (const col of ['courses', 'players', 'rounds']) {
      out[col] = out[col] || {}; out.suppr[col] = out.suppr[col] || {};
      const inc = (incoming && incoming[col]) || {}, incDel = (incoming && incoming.suppr && incoming.suppr[col]) || {};
      for (const [id, x] of Object.entries(inc)) {
        const mine = out[col][id], gone = out.suppr[col][id];
        if (gone && gone >= (x._maj || '')) continue;
        if (!mine) { out[col][id] = x; delete out.suppr[col][id]; added++; }
        else if ((x._maj || '') > (mine._maj || '')) { out[col][id] = x; updated++; }
      }
      for (const [id, t] of Object.entries(incDel)) {
        const mine = out[col][id];
        if (mine && t > (mine._maj || '')) { delete out[col][id]; removed++; }
        if (!out.suppr[col][id] || t > out.suppr[col][id]) out.suppr[col][id] = t;
      }
    }
    out.learn = out.learn || {};
    for (const [k, v] of Object.entries((incoming && incoming.learn) || {})) if (!out.learn[k]) out.learn[k] = v;
    return { data: out, report: added + ' ajouté(s), ' + updated + ' mis à jour, ' + removed + ' supprimé(s)' };
      if (incoming && incoming.accords) { out.accords = out.accords || {}; for (const [k, v] of Object.entries(incoming.accords)) if (!out.accords[k]) out.accords[k] = v; }
    return { data: out, report: added + ' ajouté(s), ' + updated + ' mis à jour, ' + removed + ' supprimé(s)' };
  }
  BUD.registerMerge('carnet', mergeCarnet);
  BUD.registerMerge('carnet-club', mergeCarnet); // base du club de l'admin
  BUD.registerMerge('tournoi', function (local, incoming) {
    if (!local || !local.updatedAt) return { data: incoming, report: 'tournoi restauré' };
    if ((incoming.updatedAt || '') > local.updatedAt) return { data: incoming, report: 'tournoi remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'tournoi de cet appareil conservé (plus récent ou identique)' };
  });
})();
