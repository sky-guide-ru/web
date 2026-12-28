import { readLocal, writeLocalRaw, localEntries, onLocalChange } from './storage.js';
import { flattenStorage, restoreStorage } from './accountCodec.js';

// Deliberate allowlist: never upload sessions, cached profiles, consent, survey answers or owner secrets.
const GLOBAL = /^(sb-favorites|sb-watchlist(?:-ah)?|sb-market-(mode|last|last-ah|sort|cat|ah-sort|ah-cat|ah-rarity)|sb-pets-sort|sb-money-[a-z-]+|sb-share-(theme|tiles)|sb-hist-range|sb-compare|sb-lite|sb-mini-period|sb-eq-role|sb-drg-[a-z-]+|sb-forge-(visit|drill)|sb-chart(?:-draw:[A-Za-z0-9_:-]+|-[a-z-]+)?)$/;
const PROFILE = /^(sb-(daily-marks|fairy-marks|rift-marks|king-marks|roadmap-done|roadmap-hide-done|purchase-cart|hero-bg|plan-interests|warp-scrolls|farming-[a-z-]+|bits|fame|mine-hidden|cart-budget|forge-[a-z-]+|dragons-[a-z-]+|returning-closed))$/;
let context = null, doc = { revision: 0, entries: {} }, dirty = {}, busy = null, timer = null, generation = 0;
let status = 'local';
const listeners = new Set();
const emit = () => listeners.forEach(fn => fn());
export const onAccountChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const accountStatus = () => status;
export const accountContext = () => context;
const parsed = (key, fallback) => { try { return JSON.parse(readLocal(key)) || fallback; } catch { return fallback; } };
const pendingKey = () => `sb-sync-pending@${context.user}`;
function prefixFor(key) {
  if (!context) return null;
  if (GLOBAL.test(key)) return `global/${key}`;
  const [base, suffix] = key.split('@');
  if (!PROFILE.test(base)) return null;
  const match = /^([a-z0-9_]{1,16})\/([a-f0-9]{32})$/.exec(suffix || '');
  if (!match || match[1] !== (context.owner || context.player)) return null;
  return `profile/${match[2]}/${base}`;
}
const currentEntries = () => {
  const entries = {};
  for (const [key, value] of Object.entries(localEntries())) {
    const prefix = prefixFor(key);
    if (prefix && value != null) Object.assign(entries, flattenStorage(prefix, value));
  }
  return entries;
};
function apply(entries) {
  const prefixes = new Set(Object.keys(entries).map(key => key.slice(0, key.lastIndexOf('/'))));
  for (const prefix of prefixes) {
    let key;
    if (prefix.startsWith('global/')) key = prefix.slice(7);
    else {
      const [, profile, base] = prefix.split('/');
      if (profile !== context.profile || !context.self || !PROFILE.test(base)) continue;
      key = `${base}@${context.player}/${profile}`;
    }
    if (!prefixFor(key)) continue;
    const value = restoreStorage(prefix, entries);
    writeLocalRaw(key, value);
  }
  emit();
}
async function request(method, body) {
  const response = await fetch('/v1/account/preferences', { method, signal: AbortSignal.timeout(8000), headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const value = await response.json();
  if (!response.ok && response.status !== 409) throw new Error('sync failed');
  return { value, conflict: response.status === 409 };
}
export async function syncAccount() {
  if (!context?.user) return;
  if (busy) return busy;
  const asked = generation;
  const task = async () => {
    status = 'syncing'; emit();
    try {
      let response = await request('GET');
      if (asked !== generation) return;
      doc = response.value;
      const local = currentEntries();
      // Keep a recoverable guest snapshot before applying the server document. Imports never replace existing fields/tombstones.
      const backup = `sb-sync-import@${context.user}/${context.profile}`;
      if (!readLocal(backup)) writeLocalRaw(backup, JSON.stringify(local));
      const missing = Object.fromEntries(Object.entries(local).filter(([key]) => !Object.hasOwn(doc.entries, key)));
      if (Object.keys(missing).length) {
        response = await request('PUT', { importing: true, entries: missing });
        if (asked !== generation) return;
        doc = response.value;
      }
      for (let tries = 0; Object.keys(dirty).length && tries < 4; tries++) {
        const sending = { ...dirty };
        response = await request('PUT', { revision: doc.revision, entries: sending });
        if (asked !== generation) return;
        doc = response.value;
        if (!response.conflict) for (const [key, value] of Object.entries(sending)) if (JSON.stringify(dirty[key]) === JSON.stringify(value)) delete dirty[key];
      }
      writeLocalRaw(pendingKey(), JSON.stringify(dirty));
      apply({ ...doc.entries, ...dirty });
      status = Object.keys(dirty).length ? 'offline' : 'saved';
    } catch { if (asked === generation) status = 'offline'; }
    finally { if (asked === generation) emit(); }
  };
  busy = task();
  try { await busy; } finally { busy = null; }
}
export async function setAccountContext(next) {
  if (JSON.stringify(next) === JSON.stringify(context)) return;
  generation++; context = next;
  // Finish a request from the previous profile before starting another one; generation guards all responses.
  if (busy) await busy;
  dirty = next?.user ? parsed(pendingKey(), {}) : {};
  status = next?.user ? 'syncing' : 'local';
  emit(); await syncAccount();
}
onLocalChange((key, value, before) => {
  const prefix = prefixFor(key);
  if (!prefix || !context?.user) { emit(); return; }
  const previous = before == null ? {} : flattenStorage(prefix, before), next = value == null ? {} : flattenStorage(prefix, value);
  for (const old of Object.keys(previous)) if (!Object.hasOwn(next, old)) dirty[old] = null;
  const same = (a, b) => JSON.stringify(a?.type === 'item' ? { ...a, order: 0 } : a) === JSON.stringify(b?.type === 'item' ? { ...b, order: 0 } : b);
  for (const [node, packet] of Object.entries(next)) if (!same(previous[node], packet)) dirty[node] = packet;
  writeLocalRaw(pendingKey(), JSON.stringify(dirty));
  status = 'syncing'; emit(); clearTimeout(timer); timer = setTimeout(syncAccount, 250);
});
if (typeof window !== 'undefined') {
  addEventListener('online', () => syncAccount());
  addEventListener('focus', () => syncAccount());
  addEventListener('storage', () => { emit(); syncAccount(); });
  setInterval(() => { if (!document.hidden) syncAccount(); }, 60_000);
}
