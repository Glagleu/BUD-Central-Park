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
  /* Doublons dans un carnet : même parcours (même nom, même nombre de trous), même joueur (même nom),
     même ronde (même parcours, date, heure et scores). On garde un seul exemplaire et on recolle les rondes. */
  const norm = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* opt.players : false = ne pas toucher aux joueurs (par défaut) ; tableau de groupes d'ids = fusionner ces groupes-là (validés par l'utilisateur) */
  function dedupe(st, opt) {
    opt = opt || {};
    if (!st) return { data: st, n: { courses: 0, players: 0, rounds: 0 } };
    const now = new Date().toISOString(), n = { courses: 0, players: 0, rounds: 0 };
    st.courses = st.courses || {}; st.players = st.players || {}; st.rounds = st.rounds || {}; st.suppr = st.suppr || {};
    const use = { c: {}, p: {} };
    for (const r of Object.values(st.rounds)) { use.c[r.courseId] = (use.c[r.courseId] || 0) + 1; for (const e of r.entries || []) use.p[e.playerId] = (use.p[e.playerId] || 0) + 1; }
    const fold = (col, keyOf, kind, mergeInto, only) => {
      const groups = {}, map = {};
      if (only) only.forEach((ids, i) => { const ok = ids.filter(id => st[col][id]); if (ok.length > 1) groups['g' + i] = ok; });
      else for (const [id, x] of Object.entries(st[col])) { const k = keyOf(x); if (!k) continue; (groups[k] = groups[k] || []).push(id); }
      for (const ids of Object.values(groups)) {
        if (ids.length < 2) continue;
        ids.sort((a, b) => (use[kind][b] || 0) - (use[kind][a] || 0) || (st[col][a]._maj || '').localeCompare(st[col][b]._maj || ''));
        const keep = ids[0];
        for (const id of ids.slice(1)) { mergeInto(st[col][keep], st[col][id]); map[id] = keep; delete st[col][id]; (st.suppr[col] = st.suppr[col] || {})[id] = now; n[col]++; }
        st[col][keep]._maj = now;
      }
      return map;
    };
    const cmap = fold('courses', c => norm(c.name) + '|' + (c.holes || []).length, 'c', (k, o) => {
      k.holes = (k.holes || []).map((h, i) => ({ ...h, dist: h.dist || ((o.holes || [])[i] || {}).dist || null }));
      k.aliases = [...new Set([...(k.aliases || []), ...(o.aliases || [])])];
    });
    const pmap = !opt.players ? {} : fold('players', p => norm(p.name), 'p', (k, o) => {
      k.aliases = [...new Set([...(k.aliases || []), ...(o.aliases || [])])].filter(a => norm(a) !== norm(k.name));
      k.prints = [...(k.prints || []), ...(o.prints || [])].slice(-6);
      if (o.excluded && !k.excluded) k.excluded = o.excluded;
    }, opt.players);
    const seen = {};
    for (const [id, r] of Object.entries(st.rounds)) {
      let ch = false;
      if (cmap[r.courseId]) { r.courseId = cmap[r.courseId]; ch = true; }
      const ents = [], got = new Set();
      for (const e of r.entries || []) { const pid = pmap[e.playerId] || e.playerId; if (pid !== e.playerId) ch = true; if (got.has(pid)) { ch = true; continue; } got.add(pid); ents.push({ ...e, playerId: pid }); }
      r.entries = ents; if (ch) r._maj = now;
      const key = [r.courseId, r.date, r.time || '', ents.map(e => e.playerId + ':' + (e.scores || []).join(',')).sort().join(';')].join('|');
      if (seen[key]) { delete st.rounds[id]; (st.suppr.rounds = st.suppr.rounds || {})[id] = now; n.rounds++; } else seen[key] = id;
    }
    if (n.courses + n.players + n.rounds) st._modif = now;
    return { data: st, n };
  }
  /* joueurs portant le même nom (à faire valider) ; ignore = liste de groupes déjà déclarés « personnes différentes » */
  function playerDups(st, ignore) {
    const g = {}, use = {}, last = {};
    for (const r of Object.values((st && st.rounds) || {})) for (const e of r.entries || []) { use[e.playerId] = (use[e.playerId] || 0) + 1; if ((r.date || '') > (last[e.playerId] || '')) last[e.playerId] = r.date; }
    for (const [id, p] of Object.entries((st && st.players) || {})) { const k = norm(p.name); if (k) (g[k] = g[k] || []).push(id); }
    const ign = new Set((ignore || []).map(x => [...x].sort().join('|')));
    return Object.values(g).filter(ids => ids.length > 1 && !ign.has([...ids].sort().join('|')))
      .map(ids => ids.map(id => ({ id, name: st.players[id].name, rounds: use[id] || 0, last: last[id] || '' })));
  }
  window.BUDDEDUPE = dedupe; window.BUDPLAYERDUPS = playerDups;
  const plural = (k, w) => k + ' ' + w + (k > 1 ? 's' : '');
  function mergeCarnet(local, incoming) {
    if (!local) { const d = dedupe(JSON.parse(JSON.stringify(incoming)), { players: false }); return { data: d.data, report: 'carnet restauré' }; }
    const out = JSON.parse(JSON.stringify(local)); out.suppr = out.suppr || {};
    const add = { courses: 0, players: 0, rounds: 0 }; let updated = 0, removed = 0, homonymes = 0;
    const known = new Set(Object.values(local.players || {}).map(p => norm(p.name)));
    for (const col of ['courses', 'players', 'rounds']) {
      out[col] = out[col] || {}; out.suppr[col] = out.suppr[col] || {};
      const inc = (incoming && incoming[col]) || {}, incDel = (incoming && incoming.suppr && incoming.suppr[col]) || {};
      for (const [id, x] of Object.entries(inc)) {
        const mine = out[col][id], gone = out.suppr[col][id];
        if (gone && gone >= (x._maj || '')) continue;
        if (!mine) { out[col][id] = x; delete out.suppr[col][id]; add[col]++; if (col === 'players' && known.has(norm(x.name))) homonymes++; }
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
    if (incoming && incoming.accords) { out.accords = out.accords || {}; for (const [k, v] of Object.entries(incoming.accords)) if (!out.accords[k]) out.accords[k] = v; }
    if (incoming && incoming.liens) { out.liens = out.liens || {}; for (const [k, v] of Object.entries(incoming.liens)) if (!out.liens[k]) out.liens[k] = v; }
    if (incoming && Array.isArray(incoming.ecartes)) out.ecartes = [...new Set([...(out.ecartes || []), ...incoming.ecartes])];
    const d = dedupe(out, { players: false });
    /* ce qui a été « ajouté » puis reconnu comme doublon n'est pas un vrai ajout */
    const real = { rounds: Math.max(0, add.rounds - d.n.rounds), players: Math.max(0, add.players - d.n.players), courses: Math.max(0, add.courses - d.n.courses) };
    const parts = [];
    if (real.rounds) parts.push(plural(real.rounds, 'ronde') + ' ajoutée' + (real.rounds > 1 ? 's' : ''));
    const np = real.players - homonymes;
    if (np > 0) parts.push(plural(np, 'nouveau joueur').replace('nouveau joueurs', 'nouveaux joueurs'));
    if (homonymes) parts.push(homonymes + ' joueur' + (homonymes > 1 ? 's' : '') + ' au même nom qu’un joueur existant (à confirmer en ouvrant le carnet)');
    if (real.courses) parts.push(plural(real.courses, 'nouveau parcours').replace('parcourss', 'parcours').replace('nouveau parcours', real.courses > 1 ? 'nouveaux parcours' : 'nouveau parcours'));
    if (updated) parts.push(updated + ' mis à jour');
    if (removed) parts.push(removed + ' supprimé' + (removed > 1 ? 's' : ''));
    const dup = d.n.rounds + d.n.players + d.n.courses;
    if (dup) parts.push(dup + ' doublon' + (dup > 1 ? 's' : '') + ' évité' + (dup > 1 ? 's' : ''));
    return { data: d.data, report: parts.length ? parts.join(', ') : 'rien de nouveau' };
  }
  BUD.registerMerge('carnet', mergeCarnet);
  window.BUDMERGECARNET = mergeCarnet;
  /* Putt Training : séances fusionnées par identifiant (rien n'est écrasé, les suppressions suivent) */
  /* Les séances de la période de test (avant l'ouverture à tous) n'ont pas v:2 : elles sont ignorées
     à la restauration et effacées une fois sur chaque appareil. */
  /* Hors du site public (aperçu de développement), on garde tout, y compris les séances de test. */
  const PROD = /(^|\.)github\.io$/.test(location.hostname);
  const puttVraie = x => !PROD || (x && x.v >= 2);
  (function purgeTests() {
    if (!PROD || BUD.read('putt-purge', null) === 1) return;
    const p = BUD.get('putt');
    if (p) {
      const ses = Object.fromEntries(Object.entries(p.sessions || {}).filter(([, x]) => puttVraie(x)));
      if (Object.keys(ses).length) BUD.set('putt', { ...p, sessions: ses, suppr: { sessions: {}, players: {} } }, 1);
      else BUD.remove('app:putt');
    }
    ['putt-encours', 'putt-entrainement', 'putt-joueur', 'putt-stats-jeu'].forEach(k => BUD.remove(k));
    BUD.write('putt-purge', 1);
  })();
  BUD.registerMerge('putt', function (local, incoming0) {
    let test = 0; const incoming = { ...(incoming0 || {}), sessions: {} };
    for (const [id, x] of Object.entries((incoming0 && incoming0.sessions) || {})) { if (puttVraie(x)) incoming.sessions[id] = x; else test++; }
    const note = test ? ' (' + test + ' séance' + (test > 1 ? 's' : '') + ' de test ignorée' + (test > 1 ? 's' : '') + ')' : '';
    if (!local) return { data: incoming, report: 'séances restaurées' + note };
    const out = JSON.parse(JSON.stringify(local)); out.sessions = out.sessions || {}; out.suppr = out.suppr || {}; out.suppr.sessions = out.suppr.sessions || {};
    let add = 0, del = 0;
    out.players = out.players || {}; out.suppr.players = out.suppr.players || {};
    for (const [id, p] of Object.entries((incoming && incoming.players) || {})) { const gone = out.suppr.players[id]; if (gone && gone >= (p._maj || '')) continue; if (!out.players[id] || (p._maj || '') > (out.players[id]._maj || '')) out.players[id] = p; }
    for (const [id, t] of Object.entries((incoming && incoming.suppr && incoming.suppr.players) || {})) { if (out.players[id] && t >= (out.players[id]._maj || '')) delete out.players[id]; if (!out.suppr.players[id] || t > out.suppr.players[id]) out.suppr.players[id] = t; }
    for (const [id, x] of Object.entries((incoming && incoming.sessions) || {})) { const gone = out.suppr.sessions[id]; if (gone && gone >= (x._maj || '')) continue; if (!out.sessions[id]) { out.sessions[id] = x; add++; } }
    for (const [id, t] of Object.entries((incoming && incoming.suppr && incoming.suppr.sessions) || {})) { if (out.sessions[id] && t >= (out.sessions[id]._maj || '')) { delete out.sessions[id]; del++; } if (!out.suppr.sessions[id] || t > out.suppr.sessions[id]) out.suppr.sessions[id] = t; }
    return { data: out, report: (add || del ? [add ? add + ' séance' + (add > 1 ? 's' : '') + ' ajoutée' + (add > 1 ? 's' : '') : '', del ? del + ' supprimée' + (del > 1 ? 's' : '') : ''].filter(Boolean).join(', ') : 'rien de nouveau') + note };
  });
  BUD.registerMerge('carnet-club', mergeCarnet); // base du club de l'admin
  BUD.registerMerge('tournoi', function (local, incoming) {
    if (!local || !local.updatedAt) return { data: incoming, report: 'tournoi restauré' };
    if ((incoming.updatedAt || '') > local.updatedAt) return { data: incoming, report: 'tournoi remplacé par celui de la sauvegarde (plus récent)' };
    return { data: local, report: 'tournoi de cet appareil conservé (plus récent ou identique)' };
  });
})();
