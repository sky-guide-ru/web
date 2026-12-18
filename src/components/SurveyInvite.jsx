import { visibleDialogs, closeOnEscape } from '../dialogs.js';
// Приглашение пройти опрос «Этапы прогресса» (страница /#/progress-survey).
// После ввода ника: через 15 с — окно по центру поверх всех окон. «Позже» откладывает на сутки, дальше вместо окна —
// маленькое напоминание сбоку, его «✕» откладывает каждый раз дольше (2, 4, 7 дней). Прошёл опрос — больше не спрашиваем.
// «Прошёл» помнится в браузере (localStorage и cookie сервера): другой ник с этого браузера тоже не спрашиваем.
import { useEffect, useRef, useState } from 'react';

export const PSURVEY_DONE = 'sb-psurvey-done';
const ASK = 'sb-psurvey-ask'; // { asked: время окна, until: до какого времени молчим, n: сколько раз закрыли напоминание }
const DAY = 86_400_000;
const MODAL_DELAY = 15_000;
const TOAST_DELAY = 30_000;
const LINK = '#/progress-survey';

const read = () => { try { return JSON.parse(localStorage.getItem(ASK) || '{}') || {}; } catch { return {}; } };
const write = v => { try { localStorage.setItem(ASK, JSON.stringify(v)); } catch { /* приватный режим */ } };
const isDone = () => { try { return localStorage.getItem(PSURVEY_DONE) === '1'; } catch { return true; } };
const markDone = () => { try { localStorage.setItem(PSURVEY_DONE, '1'); } catch { /* приватный режим */ } };

export default function SurveyInvite({ nick }) {
  const dialog = useRef(null), previousFocus = useRef(null);
  const [show, setShow] = useState(''); // '' | 'modal' | 'toast'

  useEffect(() => {
    if (!nick || isDone()) return undefined;
    let alive = true, t = null, observer = null;
    const s = read();
    if (s.until && Date.now() < s.until) return undefined;
    // Сервер помнит, прошёл ли этот ник или этот браузер (cookie) — тогда больше не спрашиваем
    fetch(`/api/progress-survey?nick=${encodeURIComponent(nick)}&check=1`).then(r => r.json()).then(j => {
      if (!alive) return;
      if (j.off) return; // опрос выключен владельцем
      if (j.done) { markDone(); return; }
      const kind = s.asked ? 'toast' : 'modal';
      const tryShow = () => {
        if (!alive || isDone()) return;
        // напоминание сбоку ждёт, пока уйдёт «Что нового» или выборы в том же углу
        if (visibleDialogs().length || (kind === 'toast' && document.querySelector('.news-pop'))) {
          // the other window may close by a CSS transition alone, without DOM changes: check again in a second too
          clearTimeout(t); t = setTimeout(tryShow, 1000);
          if (!observer) {
            // не чаще раза за кадр: tryShow меряет окна, а страница может меняться сотни раз подряд
            let queued = false;
            observer = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; tryShow(); }); } });
            observer.observe(document.body, { childList: true, subtree: true, attributes: true,
              attributeFilter: ['class', 'style', 'hidden', 'inert', 'open', 'aria-hidden', 'role'] });
          }
          return;
        }
        observer?.disconnect(); observer = null;
        if (kind === 'modal') previousFocus.current = document.activeElement;
        setShow(kind);
      };
      t = setTimeout(tryShow, kind === 'modal' ? MODAL_DELAY : TOAST_DELAY);
    }).catch(() => {});
    return () => { alive = false; clearTimeout(t); observer?.disconnect(); };
  }, [nick]);

  // Пока видно напоминание, кнопка старого опроса в том же углу прячется
  useEffect(() => {
    document.documentElement.classList.toggle('psv-on', !!show);
    return () => document.documentElement.classList.remove('psv-on');
  }, [show]);

  const later = () => { const s = read(); write({ ...s, asked: s.asked || Date.now(), until: Date.now() + DAY }); setShow(''); };
  const closeToast = () => { const s = read(); const n = (s.n || 0) + 1; write({ ...s, n, until: Date.now() + [2, 4, 7][Math.min(n, 3) - 1] * DAY }); setShow(''); };
  // Открыл опрос, но не отправил — напомним сбоку через сутки
  const go = () => { later(); location.hash = LINK; };
  useEffect(() => {
    if (show !== 'modal') return;
    const previous = previousFocus.current;
    const key = event => closeOnEscape(event, dialog.current, later);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); previous?.focus?.(); };
  }, [show]);

  if (show === 'modal') {
    return (
      <div ref={dialog} className="psv-invite-bg" role="dialog" aria-modal="true" aria-label="Опрос «Этапы прогресса»">
        <div className="psv-invite card">
          <div className="psv-invite-ico" aria-hidden="true">📝</div>
          <h2>Помоги сделать план умнее</h2>
          <p>Короткий опрос про этапы игры: где игроки застревают и что помогает идти дальше. 6 экранов, примерно 8 минут. По ответам план «Что делать» станет точнее, в том числе для тебя.</p>
          <div className="psv-invite-actions">
            <button type="button" className="btn" onClick={go} autoFocus>Пройти опрос</button>
            <button type="button" className="btn ghost" onClick={later}>Позже</button>
          </div>
        </div>
      </div>
    );
  }
  if (show === 'toast') {
    return (
      <aside className="news-pop psv-toast" role="status" aria-label="Опрос «Этапы прогресса»">
        <button type="button" className="cd-icon news-pop-x" onClick={closeToast} aria-label="Закрыть">✕</button>
        <div className="news-pop-head"><span aria-hidden="true">📝</span> Опрос</div>
        <p className="news-pop-text">8 минут про этапы игры, чтобы план «Что делать» точнее вёл игроков.</p>
        <button type="button" className="btn small" onClick={go}>Пройти</button>
      </aside>
    );
  }
  return null;
}
