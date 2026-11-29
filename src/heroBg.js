// Фон шапки «Обзора».
// - Фон с сайта (готовый) у вошедшего игрока хранится на сервере и виден всем, кто открывает его профиль.
// - Своя картинка вошедшего хранится на сервере, но видна только ему; остальные видят его последний фон с сайта.
// - Гость выбирает фон только у себя в браузере (localStorage, свой ключ на каждый открытый ник).
// - Вошедший смотрит чужой профиль: видит фон с сайта, выбранный тем игроком, поменять не может.
import { useEffect, useState } from 'react';
import { api, me, useView, viewKey, useProfileStore } from './api.js';

const LOCAL_KEY = 'sb-hero-bg';
export const PRESETS = [
  { id: 'night', name: 'Ночь' }, { id: 'dawn', name: 'Рассвет' }, { id: 'day', name: 'День' },
  { id: 'winter', name: 'Зима' }, { id: 'crimson', name: 'Crimson Isle' }, { id: 'end', name: 'The End' },
];
const json = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Сжать картинку перед сохранением: до 1600×600 по размеру шапки, WebP (или JPEG, если браузер не умеет WebP). */
export async function compressImage(file, { maxW = 1600, maxH = 600, quality = 0.82, limit = 650_000 } = {}) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Нужна картинка: PNG, JPEG или WebP');
  if (file.size > 25_000_000) throw new Error('Файл больше 25 МБ');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Не получилось открыть картинку')); i.src = url; });
    const k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight * 1.6);
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    let q = quality, out = '';
    for (let i = 0; i < 5; i++) {
      out = c.toDataURL('image/webp', q);
      if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', q);
      if (out.length <= limit) return out;
      q -= 0.12;
    }
    throw new Error('Картинка слишком большая даже после сжатия');
  } finally { URL.revokeObjectURL(url); }
}

/**
 * @returns {{ preset: string, custom: string|null, mode: 'server'|'local'|'none', setPreset, setCustom, busy: boolean, error: string }}
 */
export function useHeroBg(state) {
  const mode = me.guest ? 'local' : state?.view?.owner ? 'server' : 'none';
  const vk = viewKey(useView());
  const [local, setLocal] = useProfileStore(LOCAL_KEY, {});
  const [srv, setSrv] = useState({ vk: null, preset: 'night', custom: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const uuid = state?.member?.uuid;
  useEffect(() => {
    if (!uuid) return undefined;
    let off = false;
    api('/hero-bg').then(r => { if (!off) setSrv({ vk, preset: r.preset || 'night', custom: r.custom || null }); }).catch(() => {});
    return () => { off = true; };
  }, [vk, uuid]);
  const base = srv.vk === vk ? srv : { preset: 'night', custom: null };
  const save = async body => {
    setBusy(true); setError('');
    try { const r = await api('/hero-bg', json(body)); setSrv({ vk, preset: r.preset, custom: r.custom || null }); } catch (e) { setError(e.serverMessage || e.message); } finally { setBusy(false); }
  };
  if (mode === 'local') {
    return {
      mode, busy, error, preset: local.preset || base.preset, custom: local.custom || null,
      setPreset: id => setLocal({ ...local, preset: id, custom: null }),
      setCustom: data => setLocal({ ...local, custom: data || null }),
    };
  }
  return {
    mode, busy, error, preset: base.preset, custom: base.custom,
    setPreset: id => (mode === 'server' ? save({ preset: id, custom: null }) : undefined),
    setCustom: data => (mode === 'server' ? save({ custom: data || null }) : undefined),
  };
}
