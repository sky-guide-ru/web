// Storage can be absent or denied by browser policy; reading and writing must both degrade safely.
export function readLocal(key, fallback = null) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function saveLocal(key, value) {
  try { localStorage.setItem(key, value); } catch { /* unavailable or full */ }
}
