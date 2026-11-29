// Карточка предмета без мигания: ответы /item/:id, /item/:id/obtain и /item/:id/upgrades держим в памяти несколько минут.
// Переход между кусками сета («Весь сет»), «Назад» и повторное открытие карточки показывают данные сразу,
// а куски сета подгружаются заранее (prefetchItem). Ключ — путь и выбранный игрок: у друга другие запасы и требования.
import { useEffect, useState } from 'react';
import { api, getView, useView, viewKey } from './api.js';

const TTL = 5 * 60_000, MAX = 60;
const cache = new Map(); // key → { t, data?, p? }
const keyOf = (path, vk) => `${vk}|${path}`;

function load(path, vk) {
  const k = keyOf(path, vk), e = cache.get(k);
  if (e?.p) return e.p;
  const p = api(path).then(data => { cache.set(k, { t: Date.now(), data }); trim(); return data; },
    err => { cache.delete(k); throw err; });
  cache.set(k, { t: Date.now(), data: e?.data, p });
  return p;
}
function trim() {
  if (cache.size <= MAX) return;
  for (const [k, e] of [...cache].sort((a, b) => a[1].t - b[1].t).slice(0, cache.size - MAX)) if (!e.p || e.data) cache.delete(k);
}
const fresh = (path, vk) => { const e = cache.get(keyOf(path, vk)); return e?.data !== undefined && Date.now() - e.t < TTL ? e.data : undefined; };

/** Как useApi, но берёт свежий ответ из памяти сразу, без загрузки. */
export function useItemApi(path) {
  const vk = viewKey(useView());
  const [st, setSt] = useState(() => ({ path, vk, data: fresh(path, vk) }));
  const [error, setError] = useState(null);
  useEffect(() => {
    const have = fresh(path, vk);
    setError(null);
    if (have !== undefined) { setSt({ path, vk, data: have }); return; }
    let alive = true;
    load(path, vk).then(data => alive && setSt({ path, vk, data }), e => alive && setError(e.message));
    return () => { alive = false; };
  }, [path, vk]);
  const data = st.path === path && st.vk === vk ? st.data ?? fresh(path, vk) ?? null : fresh(path, vk) ?? null;
  return { data, error };
}

/** Подгрузить карточку предмета заранее (куски сета): клик по ним откроется сразу. */
export function prefetchItem(id) {
  const vk = viewKey(getView()), e = encodeURIComponent(id);
  for (const path of [`/item/${e}`, `/item/${e}/obtain`, `/item/${e}/upgrades`]) if (fresh(path, vk) === undefined) load(path, vk).catch(() => {});
}
