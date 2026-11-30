// Store individual object fields and array items so importing another browser merges marks/favorites.
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = value => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
const stable = value => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const itemId = value => value?.player ? `${String(value.player).toLowerCase()}/${String(value.profile || '').toLowerCase()}` : JSON.stringify(stable(value));
export function flattenStorage(prefix, raw) {
  let value, plain = false;
  try { value = JSON.parse(raw); } catch { value = raw; plain = true; }
  const out = {};
  const visit = (v, at) => {
    const key = `${prefix}/${encode(at)}`;
    if (Array.isArray(v)) {
      out[key] = { type: 'array', ...(at.length ? {} : { plain }) };
      v.forEach((item, order) => { out[`${prefix}/${encode([...at, itemId(item)])}`] = { type: 'item', value: item, order }; });
    } else if (v && typeof v === 'object') {
      out[key] = { type: 'object', ...(at.length ? {} : { plain }) };
      for (const [name, child] of Object.entries(v)) if (!['__proto__', 'constructor', 'prototype'].includes(name)) visit(child, [...at, name]);
    } else out[key] = { type: 'scalar', value: v, ...(at.length ? {} : { plain }) };
  };
  visit(value, []); return out;
}
export function restoreStorage(prefix, entries) {
  const nodes = Object.entries(entries).filter(([key, value]) => key.startsWith(`${prefix}/`) && value != null)
    .flatMap(([key, value]) => {
      try {
        const at = decode(key.slice(prefix.length + 1));
        return Array.isArray(at) && at.every(p => typeof p === 'string') && ['array', 'object', 'scalar', 'item'].includes(value.type) ? [{ ...value, at }] : [];
      } catch { return []; }
    }).sort((a, b) => a.at.length - b.at.length || (a.order || 0) - (b.order || 0));
  const root = nodes.find(n => !n.at.length);
  if (!root) return null;
  const valueOf = node => node.type === 'object' ? {} : node.type === 'array' ? [] : node.value;
  const values = new Map(), value = valueOf(root);
  values.set(JSON.stringify([]), value);
  for (const node of nodes.filter(n => n.at.length)) {
    if (node.at.some(k => ['__proto__', 'constructor', 'prototype'].includes(k))) continue;
    const parent = values.get(JSON.stringify(node.at.slice(0, -1))), child = valueOf(node);
    if (!parent || typeof parent !== 'object') continue;
    if (Array.isArray(parent)) parent.push(child); else parent[node.at.at(-1)] = child;
    values.set(JSON.stringify(node.at), child);
  }
  return root.plain ? String(value) : JSON.stringify(value);
}


export function favoriteList(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set(), out = [];
  for (const row of value) {
    const player = typeof row === 'string' ? row : row?.player;
    if (typeof player !== 'string' || !/^(?:[A-Za-z0-9_]{1,16}|[a-f0-9-]{32,36})$/i.test(player)) continue;
    const profile = typeof row?.profile === 'string' ? row.profile : '';
    const key = `${player.toLowerCase()}/${profile.toLowerCase()}`;
    if (!seen.has(key)) { seen.add(key); out.push({ player, profile }); }
    if (out.length === 30) break;
  }
  return out;
}
