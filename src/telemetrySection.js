// Раздел сайта для учёта посещений и подвисаний (telemetry.js). Отдельный файл без браузерных импортов — проверяется тестом.
// Открытые разделы бывают и обычным адресом (/guides/mining, /item/ID, /en/news — с поиска, App.jsx pathRoute):
// без # такой заход раньше записывался в «Обзор», и подвисания гайда считались подвисаниями «Обзора».
const PATH_SECTIONS = new Set(['guides', 'market', 'wiki', 'events', 'news', 'top']);

export function sectionOf(hash, pathname) {
  const h = String(hash || '').replace(/^#\/?/, '');
  if (h) return h.split(/[/?]/)[0].toLowerCase().slice(0, 24);
  const p0 = String(pathname || '/').replace(/^\/en(?=\/|$)/, '').split('/').filter(Boolean)[0] || '';
  return p0 === 'item' ? 'wiki' : PATH_SECTIONS.has(p0) ? p0 : 'overview';
}
