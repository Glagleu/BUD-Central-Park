/* BUD Central Park – bibliothèque commune à toutes les apps du club.
   Chargée par le menu et par chaque app (tournoi, carnet…) avec un chemin relatif.
   Rôles : stockage sur l'appareil, sauvegarde / restauration avec fusion, mode admin,
   lecture des données publiées, mises à jour de l'app, installation, petits messages. */
(function () {
  'use strict';
  const PREFIX = 'bud:';
  const FORMAT = 'bud-sauvegarde';
  const FORMAT_VERSION = 1;
  /* Adresse de dépôt des fichiers publiés (dossier data/ du site sur GitHub) */
  const UPLOAD_URL = 'https://github.com/Glagleu/BUD-Central-Park/upload/main/data';
  /* Données d'organisation (mode admin) : jamais dans « Créer ma sauvegarde », elles ont leur propre sauvegarde */
  const ORGA = ['carnet-club', 'tournoi', 'club-brouillon'];
  const merges = {};               // app -> function(local, incoming) => {data, report}
  const listeners = [];

  /* ---------- stockage local ---------- */
  function read(key, fallback) {
    try { const v = localStorage.getItem(PREFIX + key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
    catch (e) { toast('Enregistrement impossible sur cet appareil (mémoire pleine ou navigation privée).', 6000); return false; }
  }
  function remove(key) { try { localStorage.removeItem(PREFIX + key); } catch (e) {} }

  /* Données d'une app : enveloppe {schema, savedAt, data} */
  function get(app) { const e = read('app:' + app, null); return e ? e.data : null; }
  function meta(app) { const e = read('app:' + app, null); return e ? { schema: e.schema, savedAt: e.savedAt } : null; }
  function set(app, data, schema) {
    const ok = write('app:' + app, { schema: schema || 1, savedAt: new Date().toISOString(), data });
    if (ok) listeners.forEach(fn => { try { fn(app); } catch (e) {} });
    return ok;
  }
  function apps() {
    const out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(PREFIX + 'app:')) out.push(k.slice((PREFIX + 'app:').length)); } } catch (e) {}
    return out.sort();
  }
  function onChange(fn) { listeners.push(fn); }

  /* Demande au navigateur de ne pas effacer les données de lui-même */
  async function persist() {
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
    return false;
  }
  async function persisted() {
    try { if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted(); } catch (e) {}
    return null;
  }

  /* ---------- identifiants ---------- */
  function uid(prefix) {
    const r = (crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
    return (prefix ? prefix + '-' : '') + Date.now().toString(36) + '-' + r;
  }
  function device() {
    let d = read('appareil', null);
    if (!d) { d = { id: uid('app'), nom: '' }; write('appareil', d); }
    return d;
  }

  /* ---------- sauvegarde / restauration ---------- */
  function backup(only) {
    const out = { format: FORMAT, version: FORMAT_VERSION, creeLe: new Date().toISOString(), appareil: device().id, apps: {} };
    for (const a of (only || apps())) { const e = read('app:' + a, null); if (e) out.apps[a] = e; }
    return out;
  }
  function registerMerge(app, fn) { merges[app] = fn; }

  /* Fusion par défaut : si rien sur l'appareil, on prend la sauvegarde ; sinon on garde l'appareil. */
  function defaultMerge(local, incoming) {
    if (local == null) return { data: incoming, report: 'restauré' };
    return { data: local, report: 'déjà présent sur cet appareil, conservé tel quel' };
  }
  /* Restaure une sauvegarde en FUSIONNANT avec ce qui est déjà sur l'appareil. Renvoie un compte rendu. */
  /* only (facultatif) : liste des apps à restaurer ; les autres sont ignorées et signalées (skipped) */
  function restore(obj, only) {
    if (!obj || obj.format !== FORMAT || typeof obj.apps !== 'object') throw new Error('Ce fichier n’est pas une sauvegarde BUD Central Park.');
    if (obj.version > FORMAT_VERSION) throw new Error('Sauvegarde créée par une version plus récente : mets d’abord l’app à jour.');
    const lines = [];
    for (const [a, env] of Object.entries(obj.apps)) {
      if (only && !only(a)) { lines.push({ app: a, report: 'ignoré', skipped: true }); continue; }
      const local = get(a);
      const fn = merges[a] || defaultMerge;
      const r = fn(local, env.data, env.schema || 1);
      set(a, r.data, Math.max(env.schema || 1, (meta(a) || {}).schema || 1));
      lines.push({ app: a, report: r.report });
    }
    write('derniereRestauration', new Date().toISOString());
    return lines;
  }
  function readFile(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { try { res(JSON.parse(fr.result)); } catch (e) { rej(new Error('Fichier illisible.')); } };
      fr.onerror = () => rej(new Error('Fichier illisible.'));
      fr.readAsText(file);
    });
  }
  function stamp() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  /* Enregistre un fichier JSON : sur téléphone, propose le menu « Partager » (mail, WhatsApp…), sinon téléchargement. */
  async function saveFile(obj, filename, opts) {
    opts = opts || {};
    const text = JSON.stringify(obj, null, opts.pretty ? 1 : 0);
    const blob = new Blob([text], { type: 'application/json' });
    if (opts.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return 'partagé'; }
      } catch (e) { if (e && e.name === 'AbortError') return 'annulé'; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return 'téléchargé';
  }
  /* Copie de sécurité d'une donnée d'organisation, faite juste avant qu'elle soit remplacée ou fusionnée */
  function secours(app, raison) {
    return write('secours:' + app, { le: new Date().toISOString(), raison: raison || '', data: get(app) });
  }
  function secoursList() { return ORGA.map(a => { const s = read('secours:' + a, null); return s ? { app: a, le: s.le, raison: s.raison } : null; }).filter(Boolean); }
  /* Revient à la copie de sécurité ; l'état actuel devient à son tour la copie (on peut donc revenir en arrière) */
  function secoursRestore(app) {
    const s = read('secours:' + app, null); if (!s) return false;
    const cur = get(app);
    if (s.data == null) remove('app:' + app); else set(app, s.data);
    write('secours:' + app, { le: new Date().toISOString(), raison: 'état remplacé par « Revenir à la copie »', data: cur });
    return true;
  }
  /* Tournoi en mode admin : la version en ligne fait foi.
     'tournoi-sync' = version (updatedAt) de cet appareil dont on sait qu'elle correspond à la version en ligne.
     Renvoie : 'aligned' (identique), 'taken' (version en ligne reprise automatiquement),
     'local' (modifications de cet appareil pas encore publiées), 'conflict' (modifications ici ET publication
     plus récente faite depuis un autre appareil : l'utilisateur choisit), 'none'. */
  function tournoiSync(p, opts) {
    opts = opts || {};
    const pv = p && p.updatedAt; if (!pv) return 'none';
    const loc = get('tournoi');
    if (!loc || !loc.updatedAt) { if (opts.noTake) return 'conflict'; set('tournoi', p); write('tournoi-sync', pv); return 'taken'; }
    if (loc.updatedAt === pv) { write('tournoi-sync', pv); return 'aligned'; }
    let sync = read('tournoi-sync', null);
    if (!sync) sync = loc.updatedAt < pv ? loc.updatedAt : pv;   /* anciennes versions de l'appli : on déduit */
    const dirty = loc.updatedAt !== sync;
    if (!dirty && pv > loc.updatedAt) {
      if (opts.noTake || !secours('tournoi', 'avant reprise automatique de la version en ligne')) return 'conflict';
      set('tournoi', p); write('tournoi-sync', pv); return 'taken';
    }
    if (dirty && pv > sync) return 'conflict';
    return 'local';
  }
  function tournoiTake(p) { secours('tournoi', 'avant reprise de la version en ligne'); set('tournoi', p); write('tournoi-sync', p.updatedAt); }
  function tournoiKeep(p) { write('tournoi-sync', p.updatedAt); }
  const persoApps = () => apps().filter(a => !ORGA.includes(a));
  async function saveBackup() {
    const r = await saveFile(backup(persoApps()), 'bud-sauvegarde-' + stamp() + '.json', { share: true });
    if (r !== 'annulé') write('derniereSauvegarde', new Date().toISOString());
    return r;
  }
  function lastBackup() { return read('derniereSauvegarde', null); }
  function snoozeBackup(days) { write('rappelReporteAu', new Date(Date.now() + (days || 7) * 864e5).toISOString()); }
  /* Rappel : données présentes et pas de sauvegarde depuis 30 jours */
  function backupDue() {
    if (!apps().some(a => a !== 'club-brouillon')) return false;
    const snooze = read('rappelReporteAu', null); if (snooze && new Date(snooze) > new Date()) return false;
    const l = lastBackup(); if (!l) return true;
    return (Date.now() - new Date(l).getTime()) > 30 * 864e5;
  }

  /* ---------- mode admin ---------- */
  /* Code admin : seule son empreinte est stockée ici (dissuasif, pas une vraie sécurité). */
  const ADMIN_HASH = '4b65c61d2c558a1564b033fbd37fc56698e5fd26bb2f83b66aae6542e02f4769';
  async function checkAdminCode(code) {
    try {
      const norm = String(code || '').trim().toLowerCase();
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bud-admin:' + norm));
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      return hex === ADMIN_HASH;
    } catch (e) { return false; }
  }
  /* Mode admin : activé uniquement avec le code (clé « admin-code »). L'ancienne case à cocher
     (clé « admin », sans code) n'est plus reconnue : elle est effacée au chargement. */
  function isAdmin() { return read('admin-code', false) === true; }
  function setAdmin(on) { write('admin-code', !!on); remove('admin'); }
  try { if (localStorage.getItem(PREFIX + 'admin') != null) remove('admin'); } catch (e) {}

  /* ---------- données publiées (dossier data/ du site) ---------- */
  async function published(path) {
    const r = await fetch(path + (path.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Données publiées introuvables (' + r.status + ').');
    return r.json();
  }

  /* ---------- interface commune : messages, bandeaux ---------- */
  function ensureUI() {
    if (document.getElementById('bud-toast')) return;
    const t = document.createElement('div'); t.id = 'bud-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t);
    const b = document.createElement('div'); b.id = 'bud-bars'; document.body.prepend(b);
  }
  let toastT;
  function toast(msg, ms) {
    ensureUI(); const t = document.getElementById('bud-toast');
    t.textContent = msg; t.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), ms || 3200);
  }
  /* Bandeau en haut de page ; id unique pour ne pas l'afficher deux fois */
  function bar(id, html, actions) {
    ensureUI();
    let el = document.getElementById('bud-bar-' + id);
    if (!el) { el = document.createElement('div'); el.id = 'bud-bar-' + id; el.className = 'bud-bar'; document.getElementById('bud-bars').appendChild(el); }
    el.innerHTML = '<span class="bud-bar-t">' + html + '</span>';
    (actions || []).forEach(a => {
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = a.label;
      if (a.primary) btn.className = 'pri';
      btn.onclick = () => { a.run(); if (a.close !== false) el.remove(); };
      el.appendChild(btn);
    });
    return el;
  }
  function closeBar(id) { const el = document.getElementById('bud-bar-' + id); if (el) el.remove(); }

  /* ---------- mises à jour (service worker) ---------- */
  function initUpdates(swPath) {
    if (!('serviceWorker' in navigator)) return;
    let reloading = false;
    const hadController = !!navigator.serviceWorker.controller; // 1re visite : pas de rechargement
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !hadController) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register(swPath).then(reg => {
      const offer = w => bar('maj', '<b>Nouvelle version de l’app disponible.</b> Tes données sont conservées.', [
        { label: 'Mettre à jour', primary: true, run: () => w.postMessage('activer') },
        { label: 'Plus tard', run: () => {} }]);
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
      });
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => {});
  }

  /* ---------- installation sur l'écran d'accueil ---------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; document.dispatchEvent(new Event('bud-installable')); });
  function standalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installMode() { if (standalone()) return 'installee'; if (deferredPrompt) return 'bouton'; if (isIOS()) return 'ios'; return 'navigateur'; }
  async function install() {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt(); const r = await deferredPrompt.userChoice; deferredPrompt = null;
    return r && r.outcome === 'accepted';
  }

  window.BUD = { get, set, meta, apps, onChange, read, write, remove, persist, persisted, uid, device,
    backup, restore, readFile, saveFile, saveBackup, lastBackup, backupDue, snoozeBackup, registerMerge, stamp,
    isAdmin, setAdmin, checkAdminCode, published, toast, bar, closeBar, initUpdates, installMode, install, standalone, isIOS,
    FORMAT, FORMAT_VERSION, UPLOAD_URL, ORGA, persoApps, tournoiSync, tournoiTake, tournoiKeep, secours, secoursList, secoursRestore };
})();
