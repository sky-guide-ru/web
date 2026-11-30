import { closeOnEscape } from '../dialogs.js';
// Выбор фона шапки «Обзора»: готовые рисунки сайта и своя картинка. Правила видимости — в heroBg.js.
import { useEffect, useRef, useState } from 'react';
import HeroScene from './HeroScene.jsx';
import { Ico } from './Icons.jsx';
import { PRESETS, compressImage } from '../heroBg.js';

export default function BgPicker({ bg }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [working, setWorking] = useState(false);
  const box = useRef(null);
  const file = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (e.type === 'keydown') closeOnEscape(e, box.current, () => setOpen(false)); else if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  if (bg.mode === 'none') return null;
  const pick = async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setErr(''); setWorking(true);
    try { bg.setCustom(await compressImage(f)); } catch (x) { setErr(x.message); } finally { setWorking(false); }
  };
  const note = bg.mode === 'local'
    ? 'Без входа на сайт фон сохраняется только в этом браузере.'
    : 'Фон с сайта видят все, кто открывает твой профиль. Свою картинку видишь только ты, остальным виден последний фон с сайта.';
  return (
    <div className="bgp" ref={box} data-news="herobg">
      <button type="button" className="btn ghost small bgp-btn" aria-expanded={open} onClick={() => setOpen(o => !o)} title="Сменить фон шапки">
        <Ico name="image" size={15} /> Фон
      </button>
      {open && (
        <div className="bgp-pop" role="dialog" aria-label="Фон шапки">
          <div className="bgp-grid">
            {PRESETS.map(p => (
              <button key={p.id} type="button" className={`bgp-item ${!bg.custom && bg.preset === p.id ? 'on' : ''}`} disabled={bg.busy} onClick={() => bg.setPreset(p.id)}>
                <HeroScene preset={p.id} className="bgp-thumb" />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          <div className="bgp-own">
            <button type="button" className={`btn ghost small ${bg.custom ? 'on' : ''}`} disabled={bg.busy || working} onClick={() => file.current?.click()}>
              <Ico name="upload" size={14} /> {working ? 'Сжимаю…' : bg.custom ? 'Другая картинка' : 'Свой фон'}
            </button>
            {bg.custom && <button type="button" className="btn ghost small" disabled={bg.busy} onClick={() => bg.setCustom(null)}>Убрать свой</button>}
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
          </div>
          {(err || bg.error) && <p className="small red">{err || bg.error}</p>}
          <p className="tiny muted">{note}</p>
        </div>
      )}
    </div>
  );
}
