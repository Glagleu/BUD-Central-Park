/* BUD Central Park : périodes d'analyse et de comparaison, communes au coach et à Putt Training.

   Deux questions :
   Dans le coach, d'abord : « Mon évolution » (la tendance depuis le début) ou « Comparer » deux périodes.
   1. Quelle période analyser ? le dernier mois, les 3, 6 ou 12 derniers mois (jours glissants), ou des mois au choix (mois entiers).
   2. Comparée à quoi ?
      - « avant » : la période juste avant, de même durée ;
      - « debuts » : tes débuts, de même durée que la période analysée ;
      - « choix » : des mois au choix.
   Garde-fou : une référence doit avoir assez de données (la fonction « assez » est fournie par l'appli).
   Si ce n'est pas le cas, « avant » remonte plus loin dans le temps et « debuts » s'allonge, sans jamais
   empiéter sur la période analysée.
   « Depuis le début » : ton niveau d'aujourd'hui (30 derniers jours) comparé à tes débuts, c'est le chemin parcouru.

   Le choix est retenu dans BUD (clé « periode ») et partagé entre le coach et Putt Training. */
(function () {
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  /* « 2 derniers mois » et « Depuis le début » ont été retirés : le premier faisait doublon, le second revient à
     comparer le dernier mois à tes débuts. Un ancien choix enregistré est converti à la lecture. */
  const PERS = [['1m', 'Le dernier mois'], ['3m', 'Les 3 derniers mois'], ['6m', 'Les 6 derniers mois'], ['12m', 'Les 12 derniers mois'], ['dates', 'Des mois au choix…']];
  const REFS = [['avant', 'La période juste avant'], ['debuts', 'Tes débuts'], ['choix', 'Des mois au choix…']];
  /* « Ma progression » (coach seulement) : la tendance sur toute une durée, au lieu de deux périodes comparées */
  const PROG = ['prog', 'Ma progression'];
  const EXTS = [['tout', 'Depuis le début'], ['12m', 'Les 12 derniers mois']];
  /* la durée ne se choisit que lorsque le club a plus de 15 mois d'historique : avant, « 12 mois » et « depuis le début » sont presque pareils */
  const dureeLongue = () => moisDispo().length > 15;
  const DEBUT_CLUB = '2026-01';
  const pad = n => String(n).padStart(2, '0');
  const ymd = t => t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
  const today = () => ymd(new Date());
  const plus = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return ymd(t) };
  const jours = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5) + 1;
  const finMois = m => { const [y, mo] = m.split('-').map(Number); return ymd(new Date(y, mo, 0)) };
  const nomMois = m => MOIS[+m.slice(5, 7) - 1];
  const voy = s => /^[aeiouéâ]/.test(s);

  /* mois proposés dans les listes : de janvier 2026 au mois en cours */
  function moisDispo() { const out = [], T = today().slice(0, 7); let [y, m] = DEBUT_CLUB.split('-').map(Number);
    for (;;) { const k = y + '-' + pad(m); if (k > T) break; out.push(k); m++; if (m > 12) { m = 1; y++ } } return out }
  const libMois = m => nomMois(m) + ' ' + m.slice(0, 4);

  /* « entre mars et mai 2026 », « en mars 2026 », « la période de mars à mai 2026 » */
  function libPlage(f, t) {
    const y = m => m.slice(0, 4), de = m => (voy(nomMois(m)) ? 'd’' : 'de ') + nomMois(m);
    if (f === t) return { en: `en ${libMois(f)}`, pr: libMois(f), col: libMois(f) };
    const memeA = y(f) === y(t);
    return {
      en: memeA ? `entre ${nomMois(f)} et ${nomMois(t)} ${y(t)}` : `entre ${libMois(f)} et ${libMois(t)}`,
      pr: memeA ? `la période ${de(f)} à ${nomMois(t)} ${y(t)}` : `la période ${de(f)} ${y(f)} à ${libMois(t)}`,
      col: memeA ? `${nomMois(f)} à ${nomMois(t)} ${y(t)}` : `${libMois(f)} à ${libMois(t)}`
    }
  }
  /* durée en mois arrondie, pour les libellés */
  const nbMois = (a, b) => Math.max(1, Math.round(jours(a, b) / 30.4));

  /* lecture et écriture du choix */
  function lire(o) {
    const v = (window.BUD && BUD.read('periode', null)) || {};
    /* une appli sans « Ma progression » (Putt Training) lit les 3 derniers mois à la place */
    const ok = x => PERS.some(p => p[0] === x);if (v.per === 'annee') v.per = '12m';if (v.cmp === 'annee') v.cmp = '12m';const cmp = ok(v.cmp) ? v.cmp : '3m';
    /* première visite du coach : « Mon évolution » */
    if (!v.per && o && o.prog) v.per = 'prog';
    let per = v.per === 'prog' ? (o && o.prog ? 'prog' : cmp) : v.per === '2m' ? '3m' : v.per === 'debut' ? '1m' : ok(v.per) ? v.per : '1m';
    let ref = v.per === 'debut' ? 'debuts' : REFS.some(r => r[0] === v.ref) ? v.ref : 'avant';
    const ext = dureeLongue() && v.ext === '12m' ? '12m' : 'tout';
    return { per, ref, ext, cmp: per === 'prog' ? cmp : per, f: v.f || '', t: v.t || '', cf: v.cf || '', ct: v.ct || '' }
  }
  function ecrire(o) { if (window.BUD) BUD.write('periode', o) }

  /* la période analysée */
  function fenetre(c, first) {
    const T = today();
    const lib = (court, lbl, lblS, sur) => ({ col: court, lbl, lblS, sur });
    let from, x;
    switch (c.per) {
      case '2m': from = plus(T, -59); x = lib('2 derniers mois', '2 derniers mois', 'ces 2 derniers mois', 'en 2 mois'); break;
      case '3m': from = plus(T, -89); x = lib('3 derniers mois', '3 derniers mois', 'ces 3 derniers mois', 'en 3 mois'); break;
      case '6m': from = plus(T, -181); x = lib('6 derniers mois', '6 derniers mois', 'ces 6 derniers mois', 'en 6 mois'); break;
      case '12m': from = plus(T, -364); x = lib('12 derniers mois', '12 derniers mois', 'ces 12 derniers mois', 'en 12 mois'); break;
      case 'annee': from = T.slice(0, 4) + '-01-01'; x = lib('Cette année', 'depuis le 1er janvier', 'depuis le 1er janvier', 'depuis le 1er janvier'); break;
      case 'dates': {
        let f = c.f || T.slice(0, 7), t = c.t || f; if (f > t) t = f;
        const P = libPlage(f, t), to = finMois(t) > T ? T : finMois(t);
        return { per: 'dates', from: f + '-01', to, days: jours(f + '-01', to), col: cap(P.col), lbl: P.pr, lblS: P.en, sur: P.en, now: P.en, f, t } }
      case 'debut': from = plus(T, -29); x = lib('30 derniers jours', '30 derniers jours', 'ces 30 derniers jours', 'en 30 jours'); break;
      case 'prog': {
        const e = c.ext || 'tout';
        from = e === '12m' ? plus(T, -364) : e === 'annee' ? T.slice(0, 4) + '-01-01' : DEBUT_CLUB + '-01';
        x = e === '12m' ? lib('12 derniers mois', '12 derniers mois', 'ces 12 derniers mois', 'en 12 mois') : e === 'annee' ? lib('Cette année', 'depuis le 1er janvier', 'depuis le 1er janvier', 'depuis le 1er janvier') : lib('Depuis le début', 'depuis le début', 'depuis le début', 'depuis le début');
        return { per: 'prog', ext: e, from, to: T, days: jours(from, T), ...x, now: 'aujourd’hui', prog: true, premier: first || null } }
      default: from = plus(T, -29); x = lib('30 derniers jours', '30 derniers jours', 'ces 30 derniers jours', 'en 30 jours');
    }
    const now = c.per === '2m' || c.per === '3m' || c.per === '6m' || c.per === '12m' ? 'sur tes ' + x.lbl : c.per === 'annee' ? 'cette année' : 'aujourd’hui';
    return { per: c.per, from, to: T, days: jours(from, T), ...x, now, debut: c.per === 'debut', premier: first || null }
  }
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  /* la référence : { from, to, en, qu, pr, col, etendue, court } ou null s'il n'y a rien avant la période analysée
     assez(from,to) : true si la référence a assez de données (règle de l'appli) */
  function reference(c, W, first, assez) {
    assez = assez || (() => true);
    const ref = W.debut ? 'debuts' : c.ref, fin = plus(W.from, -1);
    if (!first || first > fin) return null;
    const dur = W.debut ? 30 : W.days;
    let from, to, etendue = false, court = false;
    if (ref === 'choix') {
      const M = moisDispo(), def = M[Math.max(0, M.length - 4)]; let f = c.cf || def, t = c.ct || c.cf || def; if (!f) return null; if (f > t) t = f;
      from = f + '-01'; to = finMois(t) > fin ? fin : finMois(t); if (from > to) return null;
      const P = libPlage(f, t.slice(0, 7) > to.slice(0, 7) ? to.slice(0, 7) : t);
      return { ref, from, to, en: P.en, qu: 'qu’' + P.en, pr: P.pr, pa: 'à ' + P.pr, col: cap(P.col), etendue, court: !assez(from, to) }
    }
    if (ref === 'debuts') {
      from = first < DEBUT_CLUB + '-01' ? DEBUT_CLUB + '-01' : first; to = plus(from, dur - 1); if (to > fin) to = fin;
      while (!assez(from, to) && to < fin) { to = plus(to, 15); if (to > fin) to = fin; etendue = true }
      court = !assez(from, to);
      return { ref, from, to, en: 'à tes débuts', qu: 'qu’à tes débuts', pr: 'tes débuts', pa: 'à tes débuts', col: 'Tes débuts', etendue, court }
    }
    /* avant : même durée juste avant, prolongée vers le passé si besoin */
    to = fin; from = plus(fin, -(dur - 1)); if (from < first) from = first;
    while (!assez(from, to) && from > first) { from = plus(from, -15); if (from < first) from = first; etendue = true }
    court = !assez(from, to);
    const n = nbMois(from, to), en = n <= 1 ? 'le mois d’avant' : `les ${n} mois d’avant`;
    return { ref: 'avant', from, to, en, qu: 'que ' + en, pr: en, pa: n <= 1 ? 'au mois d’avant' : `aux ${n} mois d’avant`, col: cap(en), etendue, court }
  }

  /* sélecteurs (HTML) et branchement : onChange() est appelé après chaque choix */
  function ctl(c, o) {
    o = o || {};
    const M = moisDispo(), op = (v, l, s) => `<option value="${v}"${v === s ? ' selected' : ''}>${l}</option>`;
    const sel = (k, list, v, lab) => `<label><span>${lab}</span><select data-per-${k}>${list.map(([a, b]) => op(a, b, v)).join('')}</select></label>`;
    /* mois abrégés dans les petites listes : « janv. 2026 » tient sur un écran de 300 px */
    const MCt = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], libC = m => MCt[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
    const mm = (k, v, lab) => sel(k, M.map(m => [m, libC(m)]), v || M[M.length - 1], lab);
    /* « À la fin de » : seulement les mois à partir du mois de début */
    const mmAu = (k, v, du, lab) => { const d = du || M[M.length - 1], L = M.filter(m => m >= d), w = v && v >= d ? v : d; return sel(k, L.map(m => [m, libC(m)]), w, lab) };
    const bt = (k, v, l, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-per-${k}="${v}" aria-pressed="${on}">${l}</button>`;
    let h = `<div class="perctl">`;
    /* coach : d'abord « Mon évolution » ou « Comparer » */
    if (o.prog) {
      h += `<div class="perq"><span>Que veux-tu voir ?</span><div class="chips" role="group" aria-label="Que veux-tu voir">${bt('mode', 'prog', 'Mon évolution', c.per === 'prog')}${bt('mode', 'cmp', 'Comparer', c.per !== 'prog')}</div></div>`;
      if (c.per === 'prog') {
        const lg = dureeLongue();
        if (lg) h += `<div class="perq"><span>Sur quelle durée ?</span><div class="chips" role="group" aria-label="Sur quelle durée">${EXTS.map(([v, l]) => bt('ext', v, l, (c.ext || 'tout') === v)).join('')}</div></div>`;
        return h + `<p class="perinfo">Le coach suit l’évolution de tes résultats ${lg && c.ext === '12m' ? 'sur les 12 derniers mois' : 'depuis le début'}.</p></div>`
      }
      h += `<p class="perinfo">Le coach regarde une période et la compare à une autre.</p>`
    }
    h += sel('per', PERS, c.per, o.labPer || 'Période analysée');
    if (c.per === 'dates') h += `<div class="perm">${mm('f', c.f, 'Du début de')}${mmAu('t', c.t, c.f, 'À la fin de')}</div>`;
    h += sel('ref', REFS, c.ref, o.labRef || 'Comparée à');
    if (c.ref === 'choix') { const def = M[Math.max(0, M.length - 4)]; h += `<div class="perm">${mm('cf', c.cf || def, 'Du début de')}${mmAu('ct', c.ct, c.cf || def, 'À la fin de')}</div>` }
    return h + '</div>'
  }
  function lier(root, onChange) {
    const q = k => root.querySelector('[data-per-' + k + ']');
    const brut = () => (window.BUD && BUD.read('periode', null)) || {};
    /* changer « Du » remet « Au » sur le même mois : un seul mois par défaut */
    const go = kc => { const c = lire({ prog: true }), v = k => q(k) ? q(k).value : c[k], per = v('per');
      ecrire({ per, cmp: per === 'prog' ? c.cmp : per, ref: v('ref'), ext: c.ext, f: v('f'), t: kc === 'f' ? v('f') : v('t'), cf: v('cf'), ct: kc === 'cf' ? v('cf') : v('ct') }); onChange() };
    ['per', 'ref', 'f', 't', 'cf', 'ct'].forEach(k => { const e = q(k); if (e && e.tagName === 'SELECT') e.onchange = () => go(k) });
    /* boutons « Mon évolution / Comparer » et durée */
    root.querySelectorAll('[data-per-mode]').forEach(b => b.onclick = () => { const c = lire({ prog: true }), x = brut();
      ecrire({ ...x, per: b.dataset.perMode === 'prog' ? 'prog' : c.cmp, cmp: c.cmp, ref: c.ref }); onChange() });
    root.querySelectorAll('[data-per-ext]').forEach(b => b.onclick = () => { ecrire({ ...brut(), ext: b.dataset.perExt }); onChange() })
  }
  const CSS = `.perctl{display:flex;flex-wrap:wrap;gap:8px 10px;margin:0 0 10px}.perctl label{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--mute);flex:1 1 140px;min-width:0}
.perctl select{min-height:40px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:inherit;font-size:15px;padding:0 8px;width:100%}
.perq{flex:1 1 100%;display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mute)}.perq .chips{margin:0}
.perm{display:flex;gap:8px;flex:1 1 100%}.perm label{flex:1 1 0}.perinfo{flex:1 1 100%;margin:0;font-size:13px;color:var(--mute)}`;
  try { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st) } catch (e) {}

  /* Réussite à distances comparables : tes putts de la période, aux distances où tu les as joués, comparés à ce que
     ta réussite de référence aurait donné à ces mêmes distances (même méthode que la Forme du moment).
     byNow, byRef : { distance: {n, m} }. Une distance compte si la référence y a au moins minRef putts.
     Renvoie null si moins de la moitié des putts de la période ont une référence. */
  function attendu(byNow, byRef, lo, hi, minRef) {
    minRef = minRef || 15; let n = 0, m = 0, e = 0, tot = 0; const ds = [];
    for (const k in byNow) { const d = +k, x = byNow[k]; if (d < lo || d > hi || !x || !x.n) continue; tot += x.n;
      const r = byRef && byRef[k]; if (!r || r.n < minRef) continue; n += x.n; m += x.m; e += x.n * r.m / r.n; ds.push(d) }
    if (!n || n < tot / 2) return null;
    const reel = Math.round(100 * m / n), att = Math.round(100 * e / n);
    return { reel, att, d: reel - att, n, part: Math.round(100 * n / tot), ds: ds.sort((a, b) => a - b) }
  }
  /* Réussite « à distances égales » : la moyenne des réussites de chaque mètre (lo à hi), chacun comptant pareil.
     Une distance compte à partir de min putts ; il faut au moins la moitié des distances. Ne dépend pas du mélange des distances. */
  function std(by, lo, hi, min) {
    min = min || 10; const r = [];
    for (let d = lo; d <= hi; d++) { const x = by && by[d]; if (x && x.n >= min) r.push(x.m / x.n) }
    return r.length >= Math.ceil((hi - lo + 1) / 2) ? Math.round(100 * r.reduce((a, b) => a + b, 0) / r.length) : null
  }
  /* Réussite « affinée » : la réussite de chaque distance, comptée selon la répartition habituelle du joueur
     (wBy : tous ses putts). Une seule règle pour les courbes, les tuiles et le coach.
     Une distance compte à partir de min putts ; il faut couvrir au moins 60 % de la répartition habituelle. */
  function affine(by, wBy, lo, hi, min) {
    min = min || 10; let tw = 0, w = 0, x = 0;
    for (const k in wBy) { const d = +k, q = wBy[k] && wBy[k].n; if (d < lo || d > hi || !q) continue; tw += q; const v = by && by[k]; if (!v || v.n < min) continue; w += q; x += q * v.m / v.n }
    return w && w >= tw * 0.6 ? Math.round(100 * x / w) : null
  }
  window.BUDP = { attendu, std, affine, PERS, REFS, EXTS, lire, ecrire, fenetre, reference, ctl, lier, today, plus, jours, moisDispo, libMois, libPlage };
})();
