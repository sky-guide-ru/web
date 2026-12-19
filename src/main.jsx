// Вход сайта: сначала язык. На /en/ до запуска сайта подгружаем словарь, чтобы весь текст сразу был на английском
import { installDomGuard } from './domGuard.js';
import { EN, setDict } from './i18n.js';

installDomGuard();

if (EN) {
  try {
    const base = (await import('virtual:i18n-en')).default;
    const local = await Promise.all(Object.values(import.meta.glob('./i18n/en/*.json', { import: 'default' })).map(load => load()));
    setDict(Object.assign({}, base, ...local));
  } catch (e) { console.warn('[i18n]', e); }
}
// Файл сайта не пришёл (502 во время перезапуска сервера) — не белый экран, а сообщение и повтор (index.html)
try { await import('./start.jsx'); } catch (e) { console.error(e); window.__sbBootFail?.(); }
