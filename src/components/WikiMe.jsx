// Личный слой вики (только у вошедших): Magic Find к шансам дропа, окно «откуда MF», «ты здесь» и «есть» на пути по этапам.
// Данные — кусок профиля «wiki» (core wiki/player.js wikiMe): owned, уровни, mf { total, cap, sources, temp }, petLuck.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePart, num } from '../api.js';
import { useElection } from './Election.jsx';

export function useWikiMe(state) {
  return usePart(state, 'wiki').data || null;
}

const has = (o, re) => (o?.perks || []).some(p => re.test(`${p.name || ''} ${p.title || ''}`));
/** Aatrox с перком Pathfinder (мэр или министр): +20 Magic Find, на боссах Slayer +40 */
const pathfinder = slayer => (slayer ? 40 : 20);
export function useAatrox() {
  const el = useElection();
  return !!el && (has(el.mayor, /pathfinder/i) || has(el.minister, /pathfinder/i));
}

const LEVEL_KEYS = new Set(['combat', 'slayer']);
const SLAYER_NAME = { zombie: 'Zombie Slayer', spider: 'Spider Slayer', wolf: 'Wolf Slayer', enderman: 'Enderman Slayer', blaze: 'Blaze Slayer', vampire: 'Vampire Slayer' };
const fmt = v => num(Math.round(v * 10) / 10);

/** Magic Find сейчас: постоянный + активные баффы, на боссе Slayer (slayer — его ключ) ещё уровни этого Slayer и Aatrox; не выше потолка */
export function mfNow(me, { slayer = null, aatrox = false } = {}) {
  if (!me?.mf) return null;
  const temp = (me.mf.temp || []).filter(t => t.active).reduce((s, t) => s + t.mf, 0);
  return Math.min(me.mf.cap || 500, me.mf.total + temp + (slayer ? me.mf.slayers?.[slayer] || 0 : 0) + (aatrox ? pathfinder(slayer) : 0));
}

/** Прибавка к шансу дропа с моба: шанс × MF/100 (с 0.27.3 — к любому, не только ≤5%); питомцам ещё Pet Luck */
export function dropBonus(chance, me, mf, pet) {
  if (!me || mf == null || chance == null || chance <= 0) return 0;
  return chance * (mf + (pet ? me.petLuck || 0 : 0)) / 100;
}

/** Кнопка «Твой Magic Find: N ›» и окно с источниками по группам */
export function MfButton({ me, slayer = null, aatrox = false }) {
  const [open, setOpen] = useState(false);
  const mf = mfNow(me, { slayer, aatrox });
  if (mf == null) return null;
  const own = slayer && me.mf.slayers?.[slayer];
  const src = [...(me.mf.sources || []), ...(own ? [{ key: 'slayer', label: SLAYER_NAME[slayer] || 'Slayer', mf: own }] : [])];
  const groups = [
    ['Уровни', src.filter(s => LEVEL_KEYS.has(s.key))],
    ['Аксессуары и улучшения', src.filter(s => !LEVEL_KEYS.has(s.key))],
    ['Сейчас действует', [...(me.mf.temp || []).filter(t => t.active), ...(aatrox ? [{ key: 'aatrox', label: 'Aatrox: Pathfinder', mf: pathfinder(slayer) }] : [])]],
  ].filter(g => g[1].length);
  return <>
    <button type="button" className="btn ghost small wm-btn" onClick={() => setOpen(true)}>Твой Magic Find: {fmt(mf)} ›</button>
    {open && createPortal(<div className="modal-bg" onClick={() => setOpen(false)}>
      <div className="modal card wm-modal" role="dialog" aria-modal="true" aria-label="Magic Find" onClick={e => e.stopPropagation()}>
        <button className="x-btn modal-x" onClick={() => setOpen(false)} aria-label="Закрыть">×</button>
        <h3 className="wm-h">Magic Find {fmt(mf)}</h3>
        <div className="muted small">Увеличивает почти весь дроп с мобов. Откуда он у тебя:</div>
        {groups.map(([t, list]) => <div key={t}>
          <div className="sub-h">{t} · {fmt(list.reduce((s, x) => s + x.mf, 0))}</div>
          {list.map(x => <div key={x.key + x.label} className="wm-row"><span>{x.label}</span><b>+{fmt(x.mf)}</b></div>)}
        </div>)}
        {me.petLuck > 0 && <div className="muted tiny wm-foot">Питомцам ещё Pet Luck {fmt(me.petLuck)}.</div>}
      </div>
    </div>, document.body)}
  </>;
}

// «Ты здесь» на пути по этапам: «Все ветки» — по SkyBlock Level, ветка — по её уровню
const STEPS = { sb: [10, 50, 150, 250], skill: [10, 25, 40, 50], cata: [5, 20, 30, 40], slayer: [2, 4, 6, 7], hotm: [2, 4, 6, 8] };
const SKILL_BRANCH = ['combat', 'farming', 'fishing', 'foraging', 'enchanting', 'alchemy', 'taming', 'carpentry'];
export function hereStage(me, branch, stages) {
  if (!me) return null;
  const p = me.player || {};
  let v = null, steps = STEPS.skill, label = '';
  if (branch === 'dungeons' && p.catacombs != null) { v = p.catacombs; steps = STEPS.cata; label = `Catacombs ${v}`; }
  else if (branch === 'slayer') { v = Math.max(0, ...Object.values(p.slayers || {})); steps = STEPS.slayer; label = `Slayer до ${v}`; }
  else if (branch === 'mining' && p.hotm != null) { v = p.hotm; steps = STEPS.hotm; label = `HOTM ${v}`; }
  else if (SKILL_BRANCH.includes(branch) && p.skills?.[branch] != null) { v = p.skills[branch]; label = `${branch[0].toUpperCase()}${branch.slice(1)} ${v}`; }
  else if (me.sb != null) { v = me.sb; steps = STEPS.sb; label = `SkyBlock Level ${v}`; }
  if (v == null) return null;
  const i = steps.findIndex(x => v <= x);
  return { stage: stages[i < 0 ? stages.length - 1 : i], label };
}

/** Требование вещи и уровни игрока (как core wiki/item.js checkReq): ok — хватает ли, have — твой уровень. Без входа — как пришло */
export function withMe(r, me) {
  const pl = me?.player;
  if (!pl || r.ok != null) return r;
  const p = String(r.node || '').split(':');
  if (p[0] === 'floor') return Array.isArray(pl.floors) ? { ...r, ok: pl.floors.includes(p[1]) } : r;
  const have = p[0] === 'skill' ? pl.skills?.[p[1]] : p[0] === 'catacombs' ? pl.catacombs : p[0] === 'slayer' ? pl.slayers?.[p[1]] : p[0] === 'hotm' ? pl.hotm : null;
  const need = Number(p[p.length - 1]);
  if (have == null || !Number.isFinite(need)) return r;
  return { ...r, ok: have >= need, have };
}
