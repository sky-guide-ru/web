// Оповещение о новостях сайта: число непрочитанных на кнопке «Новости» (и на «Ещё» на телефоне),
// «(N)» в заголовке вкладки и окошко «Что нового» при заходе — один раз на каждую новую запись.
// Сервер отдаёт id всех записей (новые первыми), браузер помнит последнюю прочитанную.
import { useEffect, useState } from 'react';
import { api } from './api.js';
import { onUpdate, updateInfo } from './update.js';

const KEY = 'sb-news-seen';       // id последней прочитанной записи
const POP = 'sb-news-popup';      // id записи, окошко про которую уже показали (или закрыли)
const PATCHES = 'sb-patches-seen';
const PATCH_POP = 'sb-patches-popup';
const EV = 'sb-news-seen';
let info = null, loading = null;  // { latest, ids, top, refs } с /api/news/latest

const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим — просто не запомнится */ } };
const ping = () => dispatchEvent(new Event(EV));

/** Сколько записей вышло после прочитанной. Новый посетитель — записи последнего дня (не все сразу, чтобы не пугать числом). */
export function unreadOf(ids = [], seen = null) {
  if (!ids.length) return 0;
  if (seen) { const i = ids.indexOf(seen); if (i >= 0) return i; }
  return ids.filter(id => id.slice(0, 10) === ids[0].slice(0, 10)).length;
}

/** Отметить новости прочитанными (страница «Новости» при открытии). Окошко про эту запись больше не всплывёт. */
export function markNewsSeen(id) {
  if (!id) return;
  set(KEY, id); set(POP, id);
  ping();
}

/** Окошко закрыли крестиком: прочитанным не считаем (число на кнопке остаётся), но больше не показываем. */
export function dismissNewsPopup(patchId) {
  if (typeof patchId === 'string') { set(PATCH_POP, patchId); ping(); return; }
  if (info?.latest) set(POP, info.latest);
  ping();
}

// У публикаций бывает старая дата исходного поста. Сравниваем ID, включая поздние пересказы.
function unseen(posts) {
  const raw = get(PATCHES);
  if (!raw) return [];
  const read = new Set(raw.split(','));
  return posts.filter(p => !read.has(p.id));
}
export function markPatchesSeen(posts) {
  set(PATCHES, posts.map(p => p.id).join(',') || '-');
  ping();
}

function fetchInfo() {
  loading = api('/news/latest').then(r => {
    if (r?.hypixel && !get(PATCHES)) markPatchesSeen(r.hypixel);
    if (r) info = r;
    ping();
  }).catch(() => {}).finally(() => { loading = null; });
}
// Сайт обновился, а вкладка ещё на старой версии: свежие новости подтягиваем сразу — окошко «Что нового» всплывёт без перезагрузки
let seenBuild = null;
onUpdate(() => { const b = updateInfo().pending; if (b && b !== seenBuild && !loading) { seenBuild = b; fetchInfo(); } });

function useInfo() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick(x => x + 1);
    addEventListener(EV, f);
    addEventListener('storage', f); // прочитал в другой вкладке
    if (!info && !loading) fetchInfo();
    return () => { removeEventListener(EV, f); removeEventListener('storage', f); };
  }, []);
  return info;
}

/** Число непрочитанных новостей (0 — всё прочитано или ещё не загрузилось). */
export function useNewsCounts() {
  const i = useInfo();
  return { site: i?.latest ? unreadOf(i.ids || [i.latest], get(KEY)) : 0, hypixel: unseen(i?.hypixel || []).length };
}

export function useNewsUnread() {
  const counts = useNewsCounts();
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden && !loading) fetchInfo(); }, 15 * 60000);
    return () => clearInterval(timer);
  }, []);
  return counts.site + counts.hypixel;
}

/** Самая свежая запись для окошка «Что нового», если его про неё ещё не показывали; иначе null. */
export function useNewsPopup() {
  const i = useInfo();
  const patch = unseen(i?.hypixel || [])[0];
  if (patch && get(PATCH_POP) !== patch.id) return { patch: true, top: patch, refs: i.refs };
  if (!i?.top || get(KEY) === i.latest || get(POP) === i.latest) return null;
  return { top: i.top, refs: i.refs };
}
