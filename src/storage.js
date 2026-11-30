// Storage can be absent or denied by browser policy; reading and writing must both degrade safely.
const memory = new Map(), listeners = new Set(), unsaved = new Set();
let persistent = true;
export const storagePersistent = () => persistent;
export function readLocal(key, fallback = null) {
  try { return unsaved.has(key) ? memory.get(key) ?? fallback : localStorage.getItem(key) ?? fallback; } catch { persistent = false; return memory.get(key) ?? fallback; }
}
export function writeLocalRaw(key, value) {
  if (value == null) memory.delete(key); else memory.set(key, String(value));
  try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); unsaved.delete(key); persistent = true; return true; } catch { unsaved.add(key); persistent = false; return false; }
}
export function saveLocal(key, value) {
  const before = readLocal(key);
  const stored = writeLocalRaw(key, value);
  if (before !== value) listeners.forEach(fn => fn(key, value, before));
  return stored;
}
export const onLocalChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export function localEntries() {
  let all = {};
  try {
    for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); all[key] = localStorage.getItem(key); }
    for (const key of unsaved) if (memory.has(key)) all[key] = memory.get(key);
  } catch { all = Object.fromEntries(memory); }
  return all;
}
