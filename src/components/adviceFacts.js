// ИИ иногда присылает facts не списком, а строкой (даже строками с JSON-списками внутри).
// Приводим к списку строк, чтобы кривой ответ не ронял весь «Обзор».
export function adviceFacts(x) {
  if (x == null || x === '') return [];
  if (Array.isArray(x)) return x.flatMap(adviceFacts);
  if (typeof x !== 'string') return [String(x)];
  const t = x.trim();
  if (!t) return [];
  try { const j = JSON.parse(t); if (j !== t) return adviceFacts(j); } catch { /* не JSON */ }
  const lines = t.split(/\n+/).map(l => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines.flatMap(adviceFacts);
  return [t];
}
