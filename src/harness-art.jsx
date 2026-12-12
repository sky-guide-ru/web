import './styles.css';
import './theme.css';
import './visual.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import RoutePlan from './pages/RoutePlan.jsx';
import RoutePlanOld from './RoutePlanOld.jsx';

const DATA = window.__PV; const ICONS = window.__ICONS;
const realFetch = window.fetch.bind(window);
window.fetch = (url, opts) => {
  const u = String(url);
  if (u.includes('/api/plan-view')) { const p = window.__profile || 'owner'; return Promise.resolve(new Response(JSON.stringify(DATA[p]), { headers: { 'Content-Type': 'application/json' } })); }
  if (u.includes('/api/icons')) return Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
  return realFetch(url, opts);
};
// картинки иконок: из встроенной карты вместо /api/img/ID
const fix = img => { const m = /\/api\/img\/([^?]+)/.exec(img.getAttribute('src') || ''); if (m) { const id = decodeURIComponent(m[1]); img.setAttribute('src', ICONS[id] || ICONS.BARRIER || ''); } };
new MutationObserver(ms => { for (const mu of ms) { if (mu.type === 'attributes') fix(mu.target); mu.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.tagName === 'IMG') fix(n); n.querySelectorAll?.('img').forEach(fix); } }); } }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });

const PROFILES = [['owner', 'Опытный игрок'], ['weak', 'Новичок (слишком слабый слеер)'], ['newbie', 'Новичок'], ['ironman', 'Ironman']];
function App() {
  const [profile, setProfile] = useState('owner'); const [ver, setVer] = useState('new'); const [dev, setDev] = useState('pc');
  window.__profile = profile;
  return (
    <div style={{ padding: 12 }}>
      <div className="chips" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        {PROFILES.map(([id, l]) => <button key={id} className={profile === id ? 'chip active' : 'chip'} onClick={() => setProfile(id)}>{l}</button>)}
        <span style={{ width: 16 }} />
        {[['old', 'До'], ['new', 'После']].map(([id, l]) => <button key={id} className={ver === id ? 'chip active' : 'chip'} onClick={() => setVer(id)}>{l}</button>)}
        <span style={{ width: 16 }} />
        {[['pc', 'ПК'], ['phone', 'Телефон']].map(([id, l]) => <button key={id} className={dev === id ? 'chip active' : 'chip'} onClick={() => setDev(id)}>{l}</button>)}
      </div>
      <div key={profile + ver + dev} style={{ maxWidth: dev === 'phone' ? 390 : 1000, margin: '0 auto', border: dev === 'phone' ? '1px solid var(--card-b)' : 'none', borderRadius: 16, padding: dev === 'phone' ? 8 : 0 }}>
        {ver === 'new' ? <RoutePlan /> : <RoutePlanOld />}
      </div>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
