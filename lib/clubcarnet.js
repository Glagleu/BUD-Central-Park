/* BUD Central Park — rondes du club : intégration des envois des joueurs, vérification des noms, publication.
   Utilisé par la page d'accueil (Mes données → Organisation du club) et par le carnet (lecture des envois, vue fusionnée). */
(function () {
  'use strict';
  const ROOT = new URL('..', document.currentScript ? document.currentScript.src : location.href).href;
  const PUB = ROOT + 'data/carnet.json', BASE = 'carnet-club';
  let PUBC = null;

  /* ---------- petits outils ---------- */
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/(\.\.\.|…)$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const nowISO = () => new Date().toISOString();
  const toArr = o => Array.isArray(o) ? o.filter(x => x && x.id).map(x => ({ ...x })) : Object.entries(o || {}).map(([id, x]) => ({ ...x, id }));
  const toMap = a => { const m = {}; for (const x of toArr(a)) { const { id, ...r } = x; m[id] = r } return m };
  const dfr = d => d ? d.split('-').reverse().join('/') : '';
  const fmtDT = d => { const t = new Date(d); return isNaN(t) ? '' : t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) };
  const mins = t => t && /^\d{1,2}:\d{2}/.test(t) ? (+t.split(':')[0]) * 60 + (+t.split(':')[1]) : null;
  const sig = (c, d, p, sc) => [c, d, p, (sc || []).map(Number).join(',')].join('|');
  const same = (a, b) => JSON.stringify((a || []).map(Number)) === JSON.stringify((b || []).map(Number));
  const total = sc => (sc || []).every(v => +v > 0) ? sc.reduce((a, b) => a + (+b), 0) : null;
  const toast = (t, ms) => BUD.toast ? BUD.toast(t, ms) : alert(t);
  const names = x => [x.name, ...(x.aliases || [])].map(norm).filter(Boolean);
  function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++)c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[n] }
  /* deux noms qui pourraient désigner la même personne (sans être identiques) */
  function similar(a, b) {
    a = norm(a); b = norm(b); if (!a || !b || a === b) return false;
    const ta = a.split(' '), tb = b.split(' ');
    if (ta[0] === tb[0] && ta[0].length >= 3) return true;                       // Denis / Denis D
    if (ta[0].length >= 3 && tb[0].length >= 3 && (tb[0].startsWith(ta[0]) || ta[0].startsWith(tb[0]))) return true; // Nico / Nicolas
    const A = a.replace(/ /g, ''), B = b.replace(/ /g, '');
    return Math.max(A.length, B.length) >= 4 && lev(A, B) <= (Math.max(A.length, B.length) >= 8 ? 2 : 1);
  }

  /* ---------- parcours officiels : seules leurs rondes sont publiées ---------- */
  const OFFICIELS = { chaton: 12, tigrou: 12, tigre: 18 };
  const OFF_NOMS = 'Chaton, Tigrou et Tigre';
  /* règle du club : aucune ronde jouée avant cette date n'est intégrée ni publiée */
  const DEBUT = '2026-01-01', DEBUT_TXT = '1er janvier 2026', okDate = r => !!r && (r.date || '') >= DEBUT;
  function isOfficial(c) {
    if (!c) return false; const n = (c.holes || []).length;
    return names(c).some(a => a.split(' ').some(t => OFFICIELS[t] === n));
  }

  /* ---------- base du club (sur l'appareil de l'organisateur) ---------- */
  const blankBase = () => ({ courses: {}, players: {}, rounds: {}, learn: {}, suppr: {}, accords: {}, liens: {}, journal: [] });
  const getBase = () => Object.assign(blankBase(), BUD.get(BASE) || {});
  function saveBase(b) { b._modif = nowISO(); BUD.set(BASE, b, 1) }
  async function fetchPub() { try { PUBC = await BUD.published(PUB) } catch (_) { PUBC = null } return PUBC }
  function fromPub() { const b = blankBase(); b.courses = toMap(PUBC.courses); b.players = toMap(PUBC.players); b.rounds = toMap(PUBC.rounds);
    for (const id of Object.keys(b.players)) b.accords[id] = 'oui'; b.exporteLe = PUBC.publieLe; b._modif = PUBC.publieLe; return b }
  /* au besoin, crée la base à partir de la version en ligne */
  async function ensureBase() {
    await fetchPub(); const cur = BUD.get(BASE);
    if ((!cur || !Object.keys(cur.rounds || {}).length) && PUBC && (PUBC.rounds || []).length) BUD.set(BASE, fromPub(), 1);
    return getBase();
  }
  function pubState() {
    const b = BUD.get(BASE);
    if (!b || (!Object.keys(b.rounds || {}).length && !PUBC)) return { k: 'ok', t: 'Rien à publier pour l’instant : intègre des rondes.' };
    if (samePub(b, PUBC)) return { k: 'ok', t: 'À jour : tout le monde voit les mêmes rondes du club que toi.' };
    if (PUBC && PUBC.publieLe > (b.exporteLe || '')) return { k: 'warn', t: 'La version en ligne (' + fmtDT(PUBC.publieLe) + ') est plus récente que celle de cet appareil : ouvre le carnet en vue Club pour la reprendre.' };
    if (b.exporteLe && (b._modif || '') <= b.exporteLe) {
      if (PUBC && PUBC.publieLe === b.exporteLe) return { k: 'ok', t: 'À jour : tout le monde voit les mêmes rondes du club que toi.' };
      return { k: 'warn', t: 'carnet.json téléchargé le ' + fmtDT(b.exporteLe) + ', mais pas encore en ligne : dépose-le dans le dossier data sur GitHub.' };
    }
    return { k: 'warn', t: 'Modifications pas encore publiées : les joueurs voient ' + (PUBC ? 'la version du ' + fmtDT(PUBC.publieLe) : 'un club vide') + '.' };
  }

  /* ---------- lecture d'un envoi ---------- */
  /* ---------- rondes en équipes (Doublettes & Triplettes) : elles voyagent avec les envois du carnet et sont publiées dans carnet.json ---------- */
  const EQK = 'equipes-club';
  function eqStore() { const D = BUD.read(EQK, null); return D && Array.isArray(D.matchs) ? D : { matchs: (PUBC && PUBC.equipes || []).map(m => ({ ...m })) } }
  function mergeEquipes(list) {
    if (!Array.isArray(list) || !list.length) return 0;
    const D = eqStore(); let n = 0;
    for (const m of list) { if (!m || !m.id || !m.fini) continue; const { envoye, saisiPar, ...c } = m; const i = D.matchs.findIndex(x => x.id === c.id);
      if (i < 0) { D.matchs.push(c); n++ } else if ((c.maj || '') > (D.matchs[i].maj || '')) { D.matchs[i] = c; n++ } }
    if (n) { BUD.write(EQK, D); const b = BUD.get(BASE); if (b) saveBase(b) }
    return n;
  }
  function readEnvoi(o, appareil) {
    let info = {}, dev = appareil || null, equipes = o && Array.isArray(o.equipes) ? o.equipes : [];
    if (o && o.format === 'bud-sauvegarde') {
      const eq = o.apps && o.apps.equipes && o.apps.equipes.data; if (eq && eq.matchs) equipes = Object.values(eq.matchs).filter(m => m && m.fini);
      if ((!o.apps || !o.apps.carnet) && !equipes.length) throw new Error('Ce fichier ne contient pas de rondes du carnet.');
      info = o.envoi || {}; dev = dev || o.appareil || null; o = o.apps && o.apps.carnet ? o.apps.carnet.data : { courses: [], players: [], rounds: [] };
    } else if (o && o.format === 'bud-carnet-envoi') { dev = dev || o.appareil || null; info = { envoyeLe: o.envoyeLe } }
    if (o && o.data && !o.rounds) o = o.data;
    if (!o || !o.rounds) throw new Error('Ce fichier n’est pas un envoi du carnet.');
    return { courses: toArr(o.courses), players: toArr(o.players), rounds: toArr(o.rounds), equipes, nom: info.nom || o.nom || '', message: info.message || '', envoyeLe: info.envoyeLe || '', appareil: dev };
  }

  /* ---------- « qui est qui ? » : propositions de correspondance des joueurs ---------- */
  function proposeLinks(base, inc) {
    const offC = new Set(inc.courses.filter(isOfficial).map(c => c.id)), rounds = inc.rounds.filter(r => offC.has(r.courseId) && okDate(r));
    const used = new Set(); for (const r of rounds) for (const e of r.entries || []) if (Array.isArray(e.scores)) used.add(e.playerId);
    const cn = id => (inc.courses.find(c => c.id === id) || {}).name || '?', pn = id => (inc.players.find(p => p.id === id) || {}).name || '?';
    const club = Object.entries(base.players).map(([id, p]) => ({ id, ...p }));
    return inc.players.filter(p => used.has(p.id)).map(p => {
      const rs = rounds.filter(r => (r.entries || []).some(e => e.playerId === p.id)).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
      const ex = rs[0] ? dfr(rs[0].date) + ' · ' + cn(rs[0].courseId) + ((rs[0].entries || []).length > 1 ? ' avec ' + rs[0].entries.filter(e => e.playerId !== p.id).map(e => pn(e.playerId)).join(', ') : ' (seul)') : '';
      const key = (inc.appareil || '?') + '|' + p.id, lien = base.liens[key];
      const exact = club.filter(c => names(c).some(a => names(p).includes(a)));
      const near = club.filter(c => !exact.includes(c) && names(c).some(a => names(p).some(b => similar(a, b))));
      let status, to;
      if (lien && base.players[lien]) { status = 'lien'; to = lien }
      else if (exact.length === 1 && !near.length) { status = 'nom'; to = exact[0].id }
      else if (exact.length || near.length) { status = 'proche'; to = '' }
      else { status = 'nouveau'; to = '__new' }
      return { id: p.id, name: p.name, key, n: rs.length, ex, status, to, exact: exact.map(c => c.id), near: near.map(c => c.id) };
    });
  }

  /* ---------- plan d'intégration ---------- */
  /* pm (facultatif) : { idJoueurEnvoi: idJoueurClub | '__new' | '__skip' } choisi dans « qui est qui ? ».
     Sans pm : correspondance par nom (utilisé pour la vue fusionnée et le nettoyage du carnet). */
  function planIntegration(base, inc, pm) {
    const plan = { newCourses: [], newPlayers: [], add: [], merge: [], conflicts: [], same: 0, cmap: {}, pmap: {}, horsN: 0, horsNoms: [], avant: 0, incomplets: [] };
    for (const c of inc.courses) {
      if (pm && !isOfficial(c)) { const n = inc.rounds.filter(r => r.courseId === c.id).length; if (n) { plan.horsN += n; plan.horsNoms.push(c.name) } continue }
      const n = (c.holes || []).length, nm = names(c);
      const hit = Object.entries(base.courses).find(([, b]) => (b.holes || []).length === n && names(b).some(a => nm.includes(a)))
        || plan.newCourses.find(b => (b.holes || []).length === n && names(b).some(a => nm.includes(a)));
      if (hit) { plan.cmap[c.id] = Array.isArray(hit) ? hit[0] : hit.id; continue }
      const id = base.courses[c.id] ? BUD.uid('c') : c.id; plan.cmap[c.id] = id; const { _maj, ...x } = c; plan.newCourses.push({ ...x, id });
    }
    for (const p of inc.players) {
      const mk = () => { const id = base.players[p.id] || plan.newPlayers.some(q => q.id === p.id) ? BUD.uid('p') : p.id; const { _maj, excluded, prints, ...x } = p; plan.newPlayers.push({ ...x, id, _accord: 'attente', _from: p.name }); return id };
      if (pm) { const t = pm[p.id]; if (!t || t === '__skip') continue; plan.pmap[p.id] = t === '__new' ? mk() : t; continue }
      const nm = names(p);
      const hit = Object.entries(base.players).find(([, b]) => names(b).some(a => nm.includes(a))) || plan.newPlayers.find(b => names(b).some(a => nm.includes(a)));
      if (hit) { plan.pmap[p.id] = Array.isArray(hit) ? hit[0] : hit.id; continue }
      plan.pmap[p.id] = mk();
    }
    const pool = Object.entries(base.rounds).map(([id, r]) => ({ ...r, id, entries: [...(r.entries || [])], _base: true }));
    for (const r of inc.rounds) {
      const courseId = plan.cmap[r.courseId]; if (!courseId) continue;
      if (!okDate(r)) { plan.avant++; continue }
      const ents = (r.entries || []).map(({ integreLe, ...e }) => ({ ...e, playerId: plan.pmap[e.playerId], _from: e.playerId })).filter(e => e.playerId && Array.isArray(e.scores));
      if (!ents.length) continue;
      /* cartes incomplètes (un trou sans score) : écartées, elles fausseraient les stats */
      const nH = ((base.courses[courseId] || plan.newCourses.find(c => c.id === courseId) || {}).holes || []).length;
      for (let i = ents.length - 1; i >= 0; i--) if (!complet(ents[i].scores, nH)) { plan.incomplets.push({ date: r.date, courseId, from: ents[i]._from }); ents.splice(i, 1) }
      if (!ents.length) continue;
      /* cartes déjà tranchées (écartées lors d'une intégration précédente) : on ne les repropose pas */
      for (let i = ents.length - 1; i >= 0; i--) if ((base.ecartes || []).includes(sig(courseId, r.date, ents[i].playerId, ents[i].scores))) { ents.splice(i, 1); plan.ecartes = (plan.ecartes || 0) + 1 }
      if (!ents.length) continue;
      /* la même ronde : d'abord une carte identique pour un des joueurs, sinon la plus proche en heure (45 minutes au plus) */
      const cand = pool.filter(b => b.courseId === courseId && b.date === r.date && b.entries.some(be => ents.some(e => e.playerId === be.playerId)));
      const exact = cand.find(b => b.entries.some(be => ents.some(e => e.playerId === be.playerId && same(be.scores, e.scores))));
      const dt = b => mins(b.time) == null || mins(r.time) == null ? 0 : Math.abs(mins(b.time) - mins(r.time));
      const m = exact || cand.filter(b => dt(b) <= 45).sort((a, b) => dt(a) - dt(b))[0];
      if (!m) { const id = base.rounds[r.id] || pool.some(p => p.id === r.id) ? BUD.uid('r') : r.id; const { _maj, ...x } = r; const nr = { ...x, id, courseId, entries: ents, integreLe: nowISO() }; pool.push(nr); plan.add.push(nr); continue }
      for (const e of ents) {
        const be = m.entries.find(x => x.playerId === e.playerId);
        if (!be) { if (m._base) e.integreLe = nowISO(); m.entries.push(e); if (m._base) plan.merge.push({ roundId: m.id, entry: e }); continue }
        if (same(be.scores, e.scores)) { plan.same++; continue }
        if (plan.conflicts.some(c => c.roundId === m.id && c.playerId === e.playerId)) continue;
        plan.conflicts.push({ roundId: m.id, courseId, date: m.date, tClub: m.time || '', tInc: r.time || '', src: m._base ? (m._src || null) : undefined, playerId: e.playerId, club: be.scores, inc: e.scores, choice: 'club', isNew: !m._base });
      }
    }
    return plan;
  }
  const clean = e => { const { _from, ...x } = e; return x };
  function applyPlan(base, plan, src) {
    const now = nowISO(), s = src ? { nom: src.nom || '', le: now } : null;
    for (const c of plan.newCourses) { const { id, ...x } = c; base.courses[id] = { ...x, _maj: now } }
    for (const p of plan.newPlayers) { const { id, _accord, _from, ...x } = p; base.players[id] = { ...x, _maj: now }; base.accords[id] = _accord }
    for (const r of plan.add) { const { id, _al, ...x } = r; base.rounds[id] = { ...x, entries: x.entries.map(clean), _maj: now, ...(s ? { _src: s } : {}), ...(r._al && r._al.length ? { _al: r._al } : {}) } }
    for (const g of plan.merge) { const r = base.rounds[g.roundId]; if (r && !r.entries.some(e => e.playerId === g.entry.playerId)) { r.entries = [...r.entries, clean(g.entry)]; r._maj = now; if (s) r._src = s; if (g._al && g._al.length) r._al = [...(r._al || []), ...g._al] } }
    /* on retient les cartes écartées, pour ne pas les reproposer à chaque envoi */
    for (const c of plan.conflicts) { if (c.choice === 'club') base.ecartes = [...(base.ecartes || []), sig(c.courseId, c.date, c.playerId, c.inc)]; else if (c.choice === 'inc') base.ecartes = [...(base.ecartes || []), sig(c.courseId, c.date, c.playerId, c.club)] }
    /* « deux rondes différentes » : la 2e carte devient une ronde à part (une seule par heure de départ) */
    const apart = {};
    for (const c of plan.conflicts) { if (c.choice !== 'both') continue; const key = c.roundId + '|' + c.tInc;
      if (!apart[key]) { const id = BUD.uid('r'); apart[key] = id; base.rounds[id] = { courseId: c.courseId, date: c.date, time: c.tNew || c.tInc || '', entries: [], _maj: now, ...(s ? { _src: s } : {}) } }
      base.rounds[apart[key]].entries.push({ playerId: c.playerId, scores: c.inc }) }
    for (const c of plan.conflicts) { if (c.choice !== 'inc') continue; const r = base.rounds[c.roundId]; if (!r) continue;
      r.entries = r.entries.map(e => e.playerId === c.playerId ? { ...e, scores: c.inc } : e); r._maj = now; if (s) r._src = s }
    saveBase(base);
  }

  /* ---------- alertes : ce qui mérite un second regard ---------- */
  function alerts(base, plan, nameOf) {
    const hist = {};
    for (const r of Object.values(base.rounds)) for (const e of r.entries || []) { const t = total(e.scores); if (t != null) (hist[e.playerId + '|' + r.courseId] = hist[e.playerId + '|' + r.courseId] || []).push(t) }
    const check = (r, e) => {
      const out = [], t = total(e.scores), H = hist[e.playerId + '|' + r.courseId] || [];
      if (t != null && H.length >= 3) { const m = H.reduce((a, b) => a + b, 0) / H.length, sd = Math.sqrt(H.reduce((a, b) => a + (b - m) ** 2, 0) / H.length);
        if (Math.abs(t - m) > Math.max(8, 2 * sd)) out.push(`Score inhabituel pour ${nameOf(e.playerId)} : ${t} (sa moyenne sur ce parcours : ${Math.round(m)}). Vérifie que ce n’est pas le score de quelqu’un d’autre.`) }
      const other = Object.entries(base.rounds).find(([id, b]) => id !== r.id && b.courseId === r.courseId && b.date === r.date && (b.entries || []).some(x => x.playerId === e.playerId));
      if (other) out.push(`${nameOf(e.playerId)} a déjà une autre ronde au club ce jour-là sur ce parcours${other[1].time ? ' (à ' + other[1].time + ')' : ''}.`);
      return out;
    };
    const dateAl = r => { const out = [], m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.date || '');
      if (!m) out.push('Date illisible : vérifie avec le joueur.');
      else { const d = new Date(+m[1], +m[2] - 1, +m[3]); if (d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) out.push(`Date impossible : le ${m[3]}/${m[2]} n’existe pas. Vérifie la date avec le joueur.`);
        else if (r.date > nowISO().slice(0, 10)) out.push('Date dans le futur : vérifie la date avec le joueur.') }
      const h = /^(\d{1,2}):/.exec(r.time || ''); if (h && +h[1] < 6) out.push(`Heure inhabituelle : ${r.time}. Vérifie avec le joueur.`);
      return out };
    for (const r of plan.add) { r._al = [...dateAl(r)]; const seen = new Set();
      for (const e of r.entries) { if (seen.has(e.playerId)) r._al.push(`${nameOf(e.playerId)} apparaît deux fois dans cette ronde.`); seen.add(e.playerId); r._al.push(...check(r, e)) } }
    for (const g of plan.merge) { const r = { ...base.rounds[g.roundId], id: g.roundId }; g._al = check(r, g.entry) }
  }

  /* ---------- publication ---------- */
  /* une carte complète : un score (entier ≥ 1) pour chaque trou du parcours */
  function complet(sc, nH) { return Array.isArray(sc) && (!nH || sc.length === nH) && sc.length > 0 && sc.every(v => Number.isInteger(+v) && v !== null && v !== '' && +v >= 1) }
  function buildPublish(base) {
    const ok = id => base.accords[id] === 'oui';
    const offC = id => isOfficial(base.courses[id]);
    const rounds = toArr(base.rounds).filter(r => offC(r.courseId) && okDate(r)).map(r => { const { _src, _al, ...x } = r; return { ...x, entries: (x.entries || []).filter(e => ok(e.playerId) && complet(e.scores, ((base.courses[x.courseId] || {}).holes || []).length)) } }).filter(r => r.entries.length);
    const used = new Set(rounds.map(r => r.courseId));
    return { format: 'bud-carnet-club', version: 1, publieLe: nowISO(), courses: toArr(base.courses).filter(c => used.has(c.id)), players: toArr(base.players).filter(p => ok(p.id)), rounds, equipes: eqStore().matchs };
  }

  /* même contenu que la version en ligne ? (la date de publication mise à part) */
  function samePub(base, pub) {
    if (!base || !pub) return false;
    const b = { courses: {}, players: {}, rounds: {}, accords: {}, ...base }, o = buildPublish(b);
    const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(q => v[q] !== undefined).map(q => JSON.stringify(q) + ':' + canon(v[q])).join(',') + '}' : JSON.stringify(v);
    const k = x => canon(['courses', 'players', 'rounds', 'equipes'].map(f => toArr(x[f]).sort((a, c) => a.id < c.id ? -1 : 1)));
    return k(o) === k(pub);
  }

  /* ---------- fenêtre ---------- */
  function css() {
    if (document.getElementById('bcc-css')) return;
    const s = document.createElement('style'); s.id = 'bcc-css';
    s.textContent = `.bcc-ov{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top,0px)) 10px;overflow:auto}
.bcc-ov[hidden]{display:none}
.bcc-ov .bcc{max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;margin:0}
.bcc{--k:#fff;--i:#12231a;--m:#566a5e;--l:#dbe4da;--g:#2a6447;--o:#f08a24;--r:#b23a2b;--b:#2f6fd6;background:var(--k);color:var(--i);border-radius:16px;max-width:720px;width:100%;padding:18px 16px 16px;font:15px/1.45 Inter,system-ui,sans-serif;margin:auto 0;box-shadow:0 10px 40px rgba(0,0,0,.3)}
@media (prefers-color-scheme:dark){.bcc{--k:#14201a;--i:#e6eee8;--m:#9aaba1;--l:#26362c;--g:#3c8a62;--r:#ff8a7a;--b:#5b92ee}}
.bcc h3{margin:0 0 6px;font:600 21px Fredoka,Inter,sans-serif}.bcc h4{margin:18px 0 6px;font-size:16px}.bcc .m{color:var(--m);font-size:13.5px}
.bcc button,.bcc .bt{font:600 15px Inter,sans-serif;border-radius:10px;border:1px solid var(--l);background:var(--k);color:var(--i);padding:10px 14px;min-height:44px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.bcc button.p{background:var(--g);border-color:var(--g);color:#fff}.bcc button:disabled{opacity:.45;cursor:not-allowed}
.bcc select{font:15px Inter,sans-serif;padding:8px;border-radius:9px;border:1px solid var(--l);background:var(--k);color:var(--i);min-height:42px;max-width:100%}
.bcc .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.bcc .end{justify-content:flex-end;margin-top:16px}
.bcc .msg{border-left:4px solid var(--b);background:color-mix(in srgb,var(--b) 10%,transparent);padding:8px 10px;border-radius:8px;white-space:pre-wrap;margin:8px 0}
.bcc .who{border:1px solid var(--l);border-left:5px solid var(--l);border-radius:10px;padding:10px;margin:8px 0}
.bcc .who.lien{border-left-color:var(--g)}.bcc .who.nom{border-left-color:var(--o)}.bcc .who.proche{border-left-color:var(--r)}.bcc .who.nouveau{border-left-color:var(--b)}
.bcc .chip{display:inline-block;font-size:12.5px;font-weight:600;border-radius:99px;padding:2px 9px;margin-left:6px}
.bcc .chip.lien{background:color-mix(in srgb,var(--g) 18%,transparent);color:var(--g)}.bcc .chip.nom{background:color-mix(in srgb,var(--o) 22%,transparent);color:#9a4a00}
.bcc .chip.proche{background:color-mix(in srgb,var(--r) 15%,transparent);color:var(--r)}.bcc .chip.nouveau{background:color-mix(in srgb,var(--b) 15%,transparent);color:var(--b)}
.bcc .rd{border:1px solid var(--l);border-radius:10px;padding:8px 10px;margin:6px 0}.bcc .rdh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.bcc .keep{display:flex;gap:6px;align-items:center;font-size:13.5px;font-weight:600;white-space:nowrap;cursor:pointer}.bcc .keep input{width:20px;height:20px;margin:0}.bcc .pes{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px}.bcc .pe{display:inline-flex;gap:6px;align-items:center;cursor:pointer}.bcc .pe input{width:18px;height:18px;margin:0;flex:none}.bcc .rd.al{border-color:var(--r);border-width:2px}
.bcc .al{color:var(--r);font-size:13.5px;font-weight:600;margin:4px 0 0}.bcc .ok{display:flex;gap:10px;align-items:flex-start;margin-top:14px;font-weight:600;padding:10px;border-radius:10px;background:color-mix(in srgb,var(--o) 14%,transparent)}
.bcc .ok input{width:22px;height:22px;flex:none;margin-top:1px}.bcc table{border-collapse:collapse}.bcc td{padding:3px 6px}.bcc .cg td{border:1px solid var(--l);text-align:center;min-width:24px;font-size:13px}.bcc .cg td.d{background:color-mix(in srgb,var(--o) 35%,transparent);font-weight:700}
.bcc .dt{margin:12px 0}.bcc .dt summary{cursor:pointer;font-weight:600;padding:6px 0}.bcc .chg{margin:3px 0 0;font-size:13.5px;color:var(--b);font-weight:600}.bcc .sc{overflow-x:auto}.bcc .from{font-size:12.5px;color:var(--m)}`;
    document.head.appendChild(s);
  }
  function dlg(html) { css(); let ov = document.getElementById('bcc-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'bcc-ov'; ov.className = 'bcc-ov'; document.body.appendChild(ov); ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-x]')) closeDlg() }) }
    ov.innerHTML = '<div class="bcc" role="dialog" aria-modal="true">' + html + '</div>'; ov.hidden = false; ov.scrollTop = 0; return ov }
  function closeDlg() { const o = document.getElementById('bcc-ov'); if (o) { o.hidden = true; o.innerHTML = '' } if (API.onChange) API.onChange() }
  const ACC = { oui: 'Publier', attente: 'Pas encore', non: 'Jamais' };
  const accSel = (id, v) => `<select data-acc="${esc(id)}">${Object.entries(ACC).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const STAT = { lien: 'Déjà confirmé lors d’un envoi précédent', nom: 'Même nom qu’un joueur du club : est-ce bien lui ?', proche: 'Nom proche d’un joueur du club : choisis', nouveau: 'Inconnu au club : nouveau joueur ?' };

  /* ---------- intégration en 2 étapes ---------- */
  async function integrate(inc, label) {
    const base = await ensureBase();
    const links = proposeLinks(base, inc);
    if (!links.length) { toast(inc.rounds.length ? 'Aucune ronde sur les parcours du Sailhet (' + OFF_NOMS + ') dans ce fichier : rien à publier.' : 'Aucune ronde dans ce fichier.', 6000); return }
    step1(base, inc, label, links);
  }
  function head(inc, label) {
    return `<h3>Intégrer ${esc(label)}</h3>${inc.nom || inc.envoyeLe ? `<p class="m">Envoyé${inc.nom ? ' par <b>' + esc(inc.nom) + '</b>' : ''}${inc.envoyeLe ? ' le ' + esc(fmtDT(inc.envoyeLe)) : ''}</p>` : ''}${inc.message ? `<div class="msg"><b>Message :</b>\n${esc(inc.message)}</div>` : ''}`;
  }
  function step1(base, inc, label, links) {
    const club = Object.entries(base.players).map(([id, p]) => ({ id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const opts = L => { const pri = [...L.exact, ...L.near], o = [];
      if (L.to === '') o.push(`<option value="" selected>— Choisis —</option>`);
      const lab = c => esc(c.name) + (L.exact.includes(c.id) ? ' (même nom)' : L.near.includes(c.id) ? ' (nom proche)' : '');
      if (pri.length) o.push(`<optgroup label="Les plus probables">${club.filter(c => pri.includes(c.id)).map(c => `<option value="${esc(c.id)}"${c.id === L.to ? ' selected' : ''}>${lab(c)}</option>`).join('')}</optgroup>`);
      o.push(`<option value="__new"${L.to === '__new' ? ' selected' : ''}>＋ Nouveau joueur « ${esc(L.name)} »</option>`);
      o.push(`<optgroup label="Autres joueurs du club">${club.filter(c => !pri.includes(c.id)).map(c => `<option value="${esc(c.id)}"${c.id === L.to ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`);
      o.push(`<option value="__skip"${L.to === '__skip' ? ' selected' : ''}>Ne pas intégrer ses scores</option>`);
      return o.join('') };
    const ov = dlg(head(inc, label) + `<h4>① Qui est qui ?</h4>
      <p class="m">Pour chaque nom de l’envoi, vérifie à quel joueur du club ses scores seront attribués. Attention : un même prénom peut désigner deux personnes différentes, et un diminutif (Nico) n’est pas forcément le joueur que tu crois (Nicolas).</p>
      ${links.map((L, k) => `<div class="who ${L.status}" data-k="${k}"><div><b>${esc(L.name)}</b><span class="chip ${L.status}">${STAT[L.status]}</span></div>
        <div class="from">${L.n} ronde${L.n > 1 ? 's' : ''} · dernière : ${esc(L.ex)}</div>
        <div class="row" style="margin-top:6px"><span class="m">→ scores attribués à</span><select data-to="${k}">${opts(L)}</select></div></div>`).join('')}
      <p class="al" id="bccE" hidden></p>
      <label class="ok"><input type="checkbox" id="bccOk1"> J’ai vérifié chaque nom : les scores iront à la bonne personne.</label>
      <div class="row end"><button data-x>Annuler</button><button class="p" id="bccN">Continuer : vérifier les rondes →</button></div>`);
    const go = ov.querySelector('#bccN'), ok = ov.querySelector('#bccOk1'), err = ov.querySelector('#bccE');
    const sync = () => {
      links.forEach((L, k) => L.to = ov.querySelector(`[data-to="${k}"]`).value);
      const miss = links.filter(L => L.to === '').map(L => L.name);
      const dup = {}; links.forEach(L => { if (L.to && !L.to.startsWith('__')) (dup[L.to] = dup[L.to] || []).push(L) });
      const clash = Object.entries(dup).filter(([, Ls]) => Ls.length > 1 && inc.rounds.some(r => Ls.filter(L => (r.entries || []).some(e => e.playerId === L.id)).length > 1));
      const msgs = [];
      if (miss.length) msgs.push('Choisis à qui attribuer : ' + miss.join(', ') + '.');
      for (const [id, Ls] of clash) msgs.push(`${Ls.map(L => L.name).join(' et ')} ont joué ensemble : ils ne peuvent pas être tous les deux ${base.players[id].name}.`);
      err.hidden = !msgs.length; err.textContent = msgs.join(' ');
      go.disabled = !!msgs.length || !ok.checked;
    };
    ov.querySelectorAll('[data-to]').forEach(s => s.onchange = () => { ok.checked = false; sync() }); ok.onchange = sync; sync();
    go.onclick = () => { if (go.disabled) return; const pm = {}; links.forEach(L => pm[L.id] = L.to); step2(base, inc, label, links, pm) };
  }
  function step2(base, inc, label, links, pm) {
    const plan = planIntegration(base, inc, pm);
    const cname = id => (base.courses[id] || plan.newCourses.find(c => c.id === id) || {}).name || '?';
    const pname = id => (base.players[id] || plan.newPlayers.find(p => p.id === id) || {}).name || '?';
    alerts(base, plan, pname);
    /* qui a envoyé ce fichier : le joueur présent dans la plupart des rondes de l'envoi (le propriétaire de l'appareil) */
    const qui = (() => { if (inc.nom) return inc.nom; const cnt = {}; inc.rounds.forEach(r => new Set((r.entries || []).map(e => plan.pmap[e.playerId]).filter(Boolean)).forEach(id => cnt[id] = (cnt[id] || 0) + 1));
      const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; return best && best[1] >= 0.6 * inc.rounds.length ? pname(best[0]) : '' })();
    const deQui = src => !src ? 'origine inconnue' : `envoyée par ${esc(src.nom && !/\.json$/i.test(src.nom) ? src.nom : 'un joueur')}${src.le ? ' le ' + esc(dfr(src.le.slice(0, 10))) : ''}`;
    const fromName = e => { const L = links.find(x => x.id === e._from); return L && norm(L.name) !== norm(pname(e.playerId)) ? ` <span class="from">(« ${esc(L.name)} » dans l’envoi)</span>` : '' };
    const ent = (e, c) => { const t = total(e.scores), P = ((base.courses[c] || plan.newCourses.find(x => x.id === c) || {}).holes || []).reduce((a, h) => a + (+h.par || 0), 0);
      return `<b>${esc(pname(e.playerId))}</b>${fromName(e)} ${t != null ? t + (P ? ' (' + (t - P > 0 ? '+' : '') + (t - P) + ')' : '') : '<span class="m">incomplet</span>'}` };
    const keep = k => `<label class="keep"><input type="checkbox" data-keep="${k}" checked> Intégrer</label>`;
    const rows = [...plan.add].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).map(r => `<div class="rd${r._al.length ? ' al' : ''}"><div class="rdh"><span><b>${esc(dfr(r.date))}</b>${r.time ? ' ' + esc(r.time) : ''} · ${esc(cname(r.courseId))}</span>${keep('a' + plan.add.indexOf(r))}</div>
      <div class="pes">${r.entries.map((e, j) => r.entries.length > 1 ? `<label class="pe"><input type="checkbox" data-pe="${plan.add.indexOf(r)}|${j}" checked aria-label="Intégrer le score de ${esc(pname(e.playerId))}"><span>${ent(e, r.courseId)}</span></label>` : `<span class="pe">${ent(e, r.courseId)}</span>`).join('')}</div>${r._al.map(a => `<p class="al">⚠ ${esc(a)}</p>`).join('')}${r._al.some(a => /^Date /.test(a)) ? `<label class="keep" style="margin-top:6px">Corriger la date : <input type="date" data-date="a${plan.add.indexOf(r)}" style="width:auto;height:auto"></label>` : ''}</div>`).join('');
    const mrg = plan.merge.map((g, gi) => { const r = base.rounds[g.roundId]; return `<div class="rd${g._al.length ? ' al' : ''}"><div class="rdh"><span><b>${esc(dfr(r.date))}</b>${r.time ? ' ' + esc(r.time) : ''} · ${esc(cname(r.courseId))} <span class="m">(ronde déjà au club)</span></span>${keep('m' + gi)}</div><div>+ ${ent(g.entry, r.courseId)}</div>${g._al.map(a => `<p class="al">⚠ ${esc(a)}</p>`).join('')}</div>` }).join('');
    const card = (lab, sc, other) => `<tr><td>${lab}</td>${sc.map((v, i) => `<td class="${String(v) !== String(other[i]) ? 'd' : ''}">${esc(v ?? '')}</td>`).join('')}<td><b>${total(sc) ?? ''}</b></td></tr>`;
    const nAl = plan.add.reduce((n, r) => n + r._al.length, 0) + plan.merge.reduce((n, g) => n + g._al.length, 0);
    const nothing = !plan.add.length && !plan.merge.length && !plan.conflicts.length;
    let h = head(inc, label) + `<h4>② Vérifie les rondes</h4>
      <p class="m">${plan.add.length} nouvelle${plan.add.length > 1 ? 's' : ''} ronde${plan.add.length > 1 ? 's' : ''} · ${plan.merge.length} score${plan.merge.length > 1 ? 's' : ''} ajouté${plan.merge.length > 1 ? 's' : ''} à des rondes déjà au club · ${plan.same} déjà présent${plan.same > 1 ? 's' : ''} (ignoré${plan.same > 1 ? 's' : ''})${plan.newCourses.length ? ' · nouveau parcours : ' + plan.newCourses.map(c => esc(c.name)).join(', ') : ''}</p>
      ${plan.ecartes ? `<p class="m">${plan.ecartes} carte${plan.ecartes > 1 ? 's' : ''} déjà tranchée${plan.ecartes > 1 ? 's' : ''} lors d’une intégration précédente : ignorée${plan.ecartes > 1 ? 's' : ''}.</p>` : ''}
      ${plan.incomplets.length ? `<p class="m">${plan.incomplets.length} carte${plan.incomplets.length > 1 ? 's' : ''} incomplète${plan.incomplets.length > 1 ? 's' : ''} écartée${plan.incomplets.length > 1 ? 's' : ''} (au moins un trou sans score) : elles fausseraient les stats. ${esc([...new Set(plan.incomplets.map(x => dfr(x.date)))].slice(0, 6).join(', '))}${new Set(plan.incomplets.map(x => x.date)).size > 6 ? '…' : ''}</p>` : ''}
      ${plan.avant ? `<p class="m">${plan.avant} ronde${plan.avant > 1 ? 's' : ''} jouée${plan.avant > 1 ? 's' : ''} avant le ${DEBUT_TXT} ignorée${plan.avant > 1 ? 's' : ''} : le club ne garde que les rondes à partir de cette date.</p>` : ''}
      ${plan.horsN ? `<p class="m">${plan.horsN} ronde${plan.horsN > 1 ? 's' : ''} sur d’autres parcours (${plan.horsNoms.map(esc).join(', ')}) ignorée${plan.horsN > 1 ? 's' : ''} : seules les rondes de ${OFF_NOMS} sont publiées.</p>` : ''}
      ${nAl ? `<p class="al">⚠ ${nAl} point${nAl > 1 ? 's' : ''} à vérifier (encadrés en rouge).</p><p class="m">Pour chaque point : si c’est normal (une mauvaise journée, deux rondes le même jour), laisse tout coché. En cas de doute sur un joueur, décoche seulement son score : le reste de la carte est intégré. Pour écarter toute la ronde, décoche « Intégrer ». Ce qui est écarté te sera reproposé au prochain envoi de ce joueur. Si un score appartient à quelqu’un d’autre, reviens aux noms.</p>` : ''}
      ${nothing ? '<p><b>Rien de nouveau : tout est déjà au club.</b></p>' : ''}${rows}${mrg}`;
    if (plan.conflicts.length) h += `<h4>Scores différents pour une même ronde : lequel est le bon ?</h4><p class="m">Deux cartes du même jour, sur le même parcours, commencées à moins de 45 minutes d’écart : c’est sans doute la même ronde notée deux fois, par deux joueurs. Les cases en couleur sont les trous où elles diffèrent. Si les deux cartes sont de vraies rondes (heures éloignées, beaucoup de trous différents, deux totaux crédibles), choisis « garder les deux ». En cas de doute, demande au joueur ; sans réponse, garde la carte proposée par défaut.</p>` + plan.conflicts.map((c, k) => `<div class="rd"><div><b>${esc(pname(c.playerId))}</b> · ${esc(cname(c.courseId))} · ${esc(dfr(c.date))}</div>
      <div class="m">${c.isNew ? `Les deux cartes viennent de cet envoi${qui ? ', de ' + esc(qui) : ''} : 1re carte${c.tClub ? ' à ' + esc(c.tClub) : ''}, 2e carte${c.tInc ? ' à ' + esc(c.tInc) : ''}.` : `Club${c.tClub ? ' (' + esc(c.tClub) + ')' : ''} : ${deQui(c.src)}. Envoi${c.tInc ? ' (' + esc(c.tInc) + ')' : ''} : ${qui ? esc(qui) : 'ce fichier'}.`}</div>
      <div class="sc"><table class="cg">${card(c.isNew ? '1re carte' : 'Club', c.club, c.inc)}${card(c.isNew ? '2e carte' : 'Envoi', c.inc, c.club)}</table></div>
      ${c.isNew ? `<p class="al" style="color:inherit;font-weight:500">Les deux cartes viennent du même joueur : il n’a pas pu les noter en même temps. Ce sont sans doute deux rondes différentes, dont l’heure a été mal lue.</p>` : ''}<div class="row"><label><input type="radio" name="cf${k}" value="club"${c.isNew ? '' : ' checked'}> Garder ${c.isNew ? 'la 1re carte' : 'le club'}</label><label><input type="radio" name="cf${k}" value="inc"> Prendre ${c.isNew ? 'la 2e carte' : 'l’envoi'}</label><label><input type="radio" name="cf${k}" value="both"${c.isNew ? ' checked' : ''}> Deux rondes différentes : garder les deux</label></div><div class="row"><label class="m">Heure de départ de la 2e ronde, si tu la connais : <input type="time" data-cft="${k}" value="${esc(c.tInc || '')}" style="width:auto"></label></div></div>`).join('');
    if (plan.newPlayers.length) h += `<h4>Nouveaux joueurs : accord pour publier ?</h4><p class="m">« Publier » : ses scores seront visibles par tous. « Pas encore » : gardés ici, pas publiés. Modifiable ensuite dans « Joueurs et accords ».</p>
      <table>${plan.newPlayers.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${accSel(p.id, p._accord)}</td></tr>`).join('')}</table>
      <label class="ok" id="bccAccL" hidden><input type="checkbox" id="bccAcc"> J’ai l’accord des joueurs mis sur « Publier » pour que leurs scores soient visibles par tous.</label>`;
    if (!nothing) h += `<label class="ok"><input type="checkbox" id="bccOk2"> J’ai vérifié les rondes${nAl ? ' et les points signalés' : ''}.</label>`;
    h += `<div class="row end"><button id="bccB">← Revenir aux noms</button><button data-x>Annuler</button>${nothing ? '' : '<button class="p" id="bccA">Intégrer au club</button>'}</div>`;
    const ov = dlg(h), go = ov.querySelector('#bccA');
    ov.querySelector('#bccB').onclick = () => step1(base, inc, label, links);
    const sync = () => { const needAcc = [...ov.querySelectorAll('[data-acc]')].some(s => s.value === 'oui'), al = ov.querySelector('#bccAccL');
      if (al) al.hidden = !needAcc; if (go) go.disabled = !ov.querySelector('#bccOk2').checked || (needAcc && !ov.querySelector('#bccAcc').checked) };
    ov.querySelectorAll('[data-acc],#bccAcc,#bccOk2').forEach(el => el.addEventListener('change', sync)); sync();
    if (go) go.onclick = () => { if (go.disabled) return;
      ov.querySelectorAll('[data-acc]').forEach(s => { const p = plan.newPlayers.find(x => x.id === s.dataset.acc); if (p) p._accord = s.value });
      plan.conflicts.forEach((c, k) => { const r = ov.querySelector(`input[name="cf${k}"]:checked`); c.choice = r ? r.value : 'club'; const t = ov.querySelector(`[data-cft="${k}"]`); if (c.choice === 'both' && t && t.value) c.tNew = t.value });
      { const off = new Set([...ov.querySelectorAll('[data-keep]')].filter(x => !x.checked).map(x => x.dataset.keep));
        ov.querySelectorAll('[data-date]').forEach(x => { if (x.value) { const r = plan.add[+x.dataset.date.slice(1)]; if (r) { r.date = x.value; r._al = r._al.filter(a => !/^Date /.test(a)) } } });
        /* scores décochés : on garde le reste de la carte */
        const offE = new Set([...ov.querySelectorAll('[data-pe]')].filter(x => !x.checked).map(x => x.dataset.pe));
        plan.add.forEach((r, i) => { if (r.entries.length > 1) r.entries = r.entries.filter((e, j) => !offE.has(i + '|' + j)); if (!r.entries.length) off.add('a' + i) });
        plan.add = plan.add.filter((r, i) => !off.has('a' + i)); plan.merge = plan.merge.filter((g, i) => !off.has('m' + i))
        /* alertes recalculées sur ce qui est vraiment intégré (scores décochés, dates corrigées) */
        alerts(base, plan, pname) }
      /* on retient « qui est qui » pour les prochains envois de ce même appareil */
      for (const L of links) { const t = plan.pmap[L.id]; if (t && inc.appareil) base.liens[L.key] = t }
      base.journal = [...(base.journal || []), { le: nowISO(), nom: qui || inc.nom || label, message: inc.message || '', rondes: plan.add.length, scores: plan.merge.length }].slice(-50);
      applyPlan(base, plan, { nom: qui || inc.nom || label });
      closeDlg(); toast('Intégré au club : vérifie puis publie');
    };
  }

  /* ---------- joueurs et accords ---------- */
  async function accords() {
    const b = await ensureBase(), ps = toArr(b.players).sort((a, c) => a.name.localeCompare(c.name, 'fr'));
    const ov = dlg(`<h3>Joueurs et accords</h3><p class="m">Seuls les joueurs sur « Publier » apparaissent dans les stats du club en ligne. Les autres restent ici, sans être publiés.</p>
      ${ps.length ? `<table>${ps.map(p => `<tr><td><b>${esc(p.name)}</b></td><td>${accSel(p.id, b.accords[p.id] || 'attente')}</td></tr>`).join('')}</table>` : '<p>Aucun joueur au club pour l’instant.</p>'}
      <label class="ok" id="bccAccL" hidden><input type="checkbox" id="bccAcc"> J’ai l’accord des joueurs que je passe sur « Publier ».</label>
      <div class="row end"><button data-x>Annuler</button><button class="p" id="bccS">Enregistrer</button></div>`);
    const sv = ov.querySelector('#bccS'), sync = () => { const n = [...ov.querySelectorAll('[data-acc]')].some(s => s.value === 'oui' && b.accords[s.dataset.acc] !== 'oui'); ov.querySelector('#bccAccL').hidden = !n; sv.disabled = n && !ov.querySelector('#bccAcc').checked };
    ov.querySelectorAll('[data-acc],#bccAcc').forEach(el => el.addEventListener('change', sync)); sync();
    sv.onclick = () => { if (sv.disabled) return; const b2 = getBase(); ov.querySelectorAll('[data-acc]').forEach(s => b2.accords[s.dataset.acc] = s.value); saveBase(b2); closeDlg(); toast('Accords enregistrés : pense à publier') };
  }

  /* ---------- relecture avant publication ---------- */
  async function publishDlg() {
    const b = await ensureBase(), out = buildPublish(b), old = PUBC || { rounds: [], players: [], courses: [] };
    const oR = toMap(old.rounds), nR = toMap(out.rounds), pn = id => (b.players[id] || {}).name || ((old.players || []).find(p => p.id === id) || {}).name || '?';
    const cn = id => (b.courses[id] || {}).name || ((old.courses || []).find(c => c.id === id) || {}).name || '?';
    const key = r => JSON.stringify([r.date, r.time || '', r.courseId, (r.entries || []).map(e => [e.playerId, (e.scores || []).map(Number)]).sort()]);
    const added = Object.entries(nR).filter(([id]) => !oR[id]), changed = Object.entries(nR).filter(([id, r]) => oR[id] && key(oR[id]) !== key(r)), removed = Object.entries(oR).filter(([id]) => !nR[id]);
    const newP = out.players.filter(p => !(old.players || []).some(q => q.id === p.id));
    /* joueurs qui disparaissent de la version en ligne, avec le nombre de rondes où on les voyait */
    const goneP = (old.players || []).filter(p => !out.players.some(q => q.id === p.id)).map(p => ({ ...p, n: (old.rounds || []).filter(r => (r.entries || []).some(e => e.playerId === p.id)).length }));
    /* ce qui a changé dans une ronde déjà en ligne */
    const diffR = (o, r) => { const out2 = [], oe = new Map((o.entries || []).map(e => [e.playerId, e])), ne = new Map((r.entries || []).map(e => [e.playerId, e]));
      if (o.date !== r.date || (o.time || '') !== (r.time || '')) out2.push(`date : ${dfr(o.date)}${o.time ? ' ' + o.time : ''} → ${dfr(r.date)}${r.time ? ' ' + r.time : ''}`);
      if (o.courseId !== r.courseId) out2.push(`parcours : ${cn(o.courseId)} → ${cn(r.courseId)}`);
      const gone = [...oe.keys()].filter(id => !ne.has(id)).map(pn), come = [...ne.keys()].filter(id => !oe.has(id)).map(pn);
      if (gone.length) out2.push(`retiré${gone.length > 1 ? 's' : ''} : ${gone.join(', ')}`);
      if (come.length) out2.push(`ajouté${come.length > 1 ? 's' : ''} : ${come.join(', ')}`);
      for (const [id, e] of ne) { const x = oe.get(id); if (!x) continue; const a = (x.scores || []).map(Number), c = (e.scores || []).map(Number);
        if (JSON.stringify(a) === JSON.stringify(c)) continue;
        const tr = c.map((v, i) => v !== a[i] ? `trou ${i + 1} : ${a[i] ?? '–'} → ${v ?? '–'}` : null).filter(Boolean);
        out2.push(`${pn(id)} : ${total(a) ?? '?'} → ${total(c) ?? '?'}${tr.length && tr.length <= 4 ? ' (' + tr.join(', ') + ')' : tr.length ? ' (' + tr.length + ' trous changés)' : ''}`) }
      return out2 };
    const line = (id, r, tag) => { const full = b.rounds[id] || {}, ici = new Set((r.entries || []).map(e => pn(e.playerId))),
      absents = Object.values(b.players).map(p => p.name).filter(n => n && !ici.has(n)),
      al = (full._al || []).filter(a => !absents.some(n => a.startsWith(n + ' ') || a.includes(' pour ' + n + ' :')));
      return `<div class="rd${al.length ? ' al' : ''}"><div><b>${esc(dfr(r.date))}</b>${r.time ? ' ' + esc(r.time) : ''} · ${esc(cn(r.courseId))} <span class="m">${tag}${full._src && full._src.nom ? ' · envoi de ' + esc(full._src.nom) : ''}</span></div>
        <div>${(r.entries || []).map(e => `<b>${esc(pn(e.playerId))}</b> ${total(e.scores) ?? '<span class="m">incomplet</span>'}`).join(' · ')}</div>${tag === 'modifiée' && oR[id] ? diffR(oR[id], r).map(t => `<p class="chg">↳ ${esc(t)}</p>`).join('') : ''}${al.map(a => `<p class="al">⚠ ${esc(a)}</p>`).join('')}</div>` };
    const oE = new Map((old.equipes || []).map(m => [m.id, m])), eqN = (out.equipes || []).filter(m => !oE.has(m.id)), eqM = (out.equipes || []).filter(m => oE.has(m.id) && (oE.get(m.id).maj || '') !== (m.maj || ''));
    const eqLine = m => `<div class="rd"><div><b>${esc(dfr(m.date))}</b> · ${esc((m.parcours || {}).name || '?')} <span class="m">${esc(m.format === 'best' ? 'best shot' : m.format === 'worst' ? 'worst shot' : m.format === 'alt' ? 'alternate' : 'best & worst')}</span></div><div>${(m.equipes || []).map(e => (e.joueurs || []).map(j => esc(j.nom)).join(' & ')).join(' / ')}</div></div>`;
    const n = added.length + changed.length + removed.length + newP.length + goneP.length + eqN.length + eqM.length;
    const ov = dlg(`<h3>Vérifier avant de mettre en ligne</h3>
      <p class="m">Voici ce que les joueurs verront de nouveau par rapport à la version en ligne${PUBC ? ' du ' + esc(fmtDT(PUBC.publieLe)) : ''}. Dernier contrôle : regarde surtout les noms.</p>
      ${!n ? '<p><b>Aucun changement par rapport à la version en ligne.</b></p>' : ''}
      ${newP.length ? `<h4>Nouveaux joueurs publiés (${newP.length})</h4><p>${newP.map(p => '<b>' + esc(p.name) + '</b>').join(', ')}</p>` : ''}
      ${goneP.length ? `<h4>Joueurs retirés de la publication (${goneP.length})</h4><p>${goneP.map(p => '<b>' + esc(p.name) + '</b>' + (p.n ? ' <span class="m">(' + p.n + ' ronde' + (p.n > 1 ? 's' : '') + ')</span>' : '')).join(', ')}</p><p class="m">Leurs scores disparaissent des rondes en ligne ; une ronde où ils jouaient seuls est retirée.</p>` : ''}
      ${added.length ? `<h4>Nouvelles rondes (${added.length})</h4>` + added.sort((x, y) => (y[1].date + (y[1].time || '')).localeCompare(x[1].date + (x[1].time || ''))).map(([id, r]) => line(id, r, 'nouvelle')).join('') : ''}
      ${(() => { const gid = new Set(goneP.map(p => p.id)), seul = ([id, r]) => { const o = oR[id], ne = new Set((r.entries || []).map(e => e.playerId));
          return o.date === r.date && (o.time || '') === (r.time || '') && o.courseId === r.courseId && (o.entries || []).every(e => ne.has(e.playerId) ? JSON.stringify((e.scores || []).map(Number)) === JSON.stringify(((r.entries || []).find(x => x.playerId === e.playerId).scores || []).map(Number)) : gid.has(e.playerId)) && (r.entries || []).every(e => (o.entries || []).some(x => x.playerId === e.playerId)) };
        const A = changed.filter(seul), Bm = changed.filter(x => !seul(x));
        return (Bm.length ? `<h4>Rondes modifiées (${Bm.length})</h4>` + Bm.map(([id, r]) => line(id, r, 'modifiée')).join('') : '')
          + (A.length ? `<details class="dt"><summary>Rondes où seul un joueur retiré disparaît (${A.length})</summary>${A.map(([id, r]) => line(id, r, 'modifiée')).join('')}</details>` : '') })()}
      ${removed.length ? `<h4>Rondes retirées (${removed.length})</h4>` + removed.map(([id, r]) => line(id, r, 'retirée')).join('') : ''}
      ${eqN.length ? `<h4>Nouvelles rondes en équipes (${eqN.length})</h4>` + eqN.map(eqLine).join('') : ''}
      ${eqM.length ? `<h4>Rondes en équipes corrigées (${eqM.length})</h4>` + eqM.map(eqLine).join('') : ''}
      <label class="ok"><input type="checkbox" id="bccOk3"> J’ai relu : les noms et les scores sont corrects.</label>
      <div class="row end"><button data-x>Annuler</button><button class="p" id="bccP" disabled>Télécharger carnet.json</button></div>`);
    const go = ov.querySelector('#bccP'); ov.querySelector('#bccOk3').onchange = e => go.disabled = !e.target.checked;
    go.onclick = async () => { if (go.disabled) return;
      const r = await BUD.saveFile(out, 'carnet.json', { pretty: false }); if (r === 'annulé') return;
      const b2 = getBase(); for (const x of Object.values(b2.rounds)) { delete x._al } b2.exporteLe = out.publieLe; b2._modif = out.publieLe; BUD.set(BASE, b2, 1);
      dlg(`<h3>carnet.json téléchargé</h3><p>Dernière étape : dépose-le dans le dossier <b>data</b> sur GitHub, puis <b>Commit changes</b>. Les joueurs verront les nouvelles rondes une ou deux minutes après.</p>
        <div class="row end">${BUD.UPLOAD_URL ? `<a class="bt" href="${esc(BUD.UPLOAD_URL)}" target="_blank" rel="noopener noreferrer">Ouvrir GitHub (dossier data) ↗</a>` : ''}<button class="p" data-x>OK</button></div>`);
    };
  }

  /* ---------- nettoyer son carnet : retirer de l'appareil les rondes déjà en ligne à l'identique ---------- */
  function onlineRounds(local, pub) {
    const base = { courses: toMap(pub.courses), players: toMap(pub.players), rounds: toMap(pub.rounds) }, out = [];
    for (const [id, r] of Object.entries(local.rounds || {})) {
      const n = (r.entries || []).filter(e => Array.isArray(e.scores)).length; if (!n) continue;
      let plan; try { plan = planIntegration(base, readEnvoi({ courses: local.courses, players: local.players, rounds: { [id]: r } })) } catch (_) { continue }
      if (!plan.add.length && !plan.merge.length && !plan.conflicts.length && plan.same === n) out.push({ id, ...r });
    }
    return out.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }
  async function cleanDlg() {
    const local = BUD.get('carnet'); if (!local || !Object.keys(local.rounds || {}).length) { toast('Ton carnet est vide'); return }
    await fetchPub(); if (!PUBC) { toast('Données du club introuvables (connexion ?)', 5000); return }
    const list = onlineRounds(local, PUBC), tot = Object.keys(local.rounds || {}).length, rest = tot - list.length;
    if (!list.length) { toast('Aucune de tes ' + tot + ' rondes n’est en ligne à l’identique : rien à nettoyer. Elles restent toutes sur cet appareil.', 6000); return }
    const cn = id => ((local.courses || {})[id] || {}).name || '?', pn = id => ((local.players || {})[id] || {}).name || '?';
    const ov = dlg(`<h3>Nettoyer mon carnet</h3><p>${list.length} ronde${list.length > 1 ? 's sont' : ' est'} déjà en ligne au club, à l’identique. Décoche celles que tu veux garder sur cet appareil.</p>
      ${rest ? `<p class="m"><b>${rest} autre${rest > 1 ? 's' : ''} ronde${rest > 1 ? 's restent' : ' reste'} de toute façon sur cet appareil</b> : jouée${rest > 1 ? 's' : ''} sur d’autres parcours, pas encore publiée${rest > 1 ? 's' : ''}, ou différente${rest > 1 ? 's' : ''} de la version du club.</p>` : ''}
      ${list.map(r => `<label class="row" style="gap:10px;padding:6px 0;border-bottom:1px solid var(--l)"><input type="checkbox" data-cl="${esc(r.id)}" checked style="width:20px;height:20px"><span><b>${esc(dfr(r.date))}</b> · ${esc(cn(r.courseId))} · <span class="m">${esc((r.entries || []).map(e => pn(e.playerId)).join(', '))}</span></span></label>`).join('')}
      <p class="m" style="margin-top:10px">Elles restent visibles dans le carnet, vue <b>Club</b> (et dans tes statistiques si Mon carnet et Club sont cochés).</p>
      <div class="row end"><button data-x>Annuler</button><button class="p" id="bccCl">Supprimer de cet appareil</button></div>`);
    ov.querySelector('#bccCl').onclick = () => {
      const ids = [...ov.querySelectorAll('[data-cl]')].filter(x => x.checked).map(x => x.dataset.cl); if (!ids.length) { closeDlg(); return }
      const st = BUD.get('carnet') || {}, now = nowISO(); st.rounds = st.rounds || {}; st.suppr = st.suppr || {}; st.suppr.rounds = st.suppr.rounds || {};
      for (const id of ids) { delete st.rounds[id]; st.suppr.rounds[id] = now } st._modif = now; BUD.set('carnet', st, 1);
      closeDlg(); toast(ids.length + ' ronde' + (ids.length > 1 ? 's supprimées' : ' supprimée') + ' de cet appareil');
    };
  }

  /* ---------- points d'entrée pour l'interface ---------- */
  async function integrateFile(file) {
    try { const inc = readEnvoi(await BUD.readFile(file)), ne = mergeEquipes(inc.equipes);
      if (ne) toast(ne + ' ronde' + (ne > 1 ? 's' : '') + ' en équipes ajoutée' + (ne > 1 ? 's' : '') + ' : elles partiront avec carnet.json.', 5000);
      if (!inc.rounds.length) { if (!ne) toast('Rien de nouveau dans cet envoi', 4000); if (API.onChange) API.onChange(); return }
      await integrate(inc, inc.nom ? 'l’envoi de ' + inc.nom : '« ' + file.name + ' »') } catch (err) { toast(err.message || 'Fichier illisible', 5000) }
  }
  async function integrateMine() {
    try { const eq = BUD.get('equipes'), ne = mergeEquipes(eq && eq.matchs ? Object.values(eq.matchs) : []); if (ne) toast(ne + ' ronde' + (ne > 1 ? 's' : '') + ' en équipes ajoutée' + (ne > 1 ? 's' : ''), 4000);
      const d = BUD.get('carnet'); if (!d || !Object.keys(d.rounds || {}).length) { if (ne) { if (API.onChange) API.onChange(); return } throw new Error('Ton carnet personnel est vide sur cet appareil.') }
      await integrate(readEnvoi(d, BUD.device().id), 'tes propres rondes') } catch (err) { toast(err.message, 5000) }
  }
  async function status() { await fetchPub(); const b = BUD.get(BASE); return { ...pubState(), rondes: b ? Object.keys(b.rounds || {}).length : 0, joueurs: b ? Object.keys(b.players || {}).length : 0,
    attente: b ? Object.values(b.accords || {}).filter(v => v === 'attente').length : 0, journal: b && b.journal || [] } }

  const API = { onlineRounds, cleanDlg, isOfficial, OFF_NOMS, samePub, norm, similar, readEnvoi, planIntegration, proposeLinks, buildPublish, integrateFile, integrateMine, accords, publishDlg, status, onChange: null };
  window.BUDCLUB = API;
})();
