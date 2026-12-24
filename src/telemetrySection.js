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

// Вкладки разделов для учёта подвисаний — только постоянные названия из useHashTab (первая открыта, когда вкладки
// в адресе нет). Всё остальное во второй части адреса — ники (Сравнение), поиск и id предметов (Вики, Рынок),
// id шагов плана — в учёт не попадает: тогда пишется один раздел. Сервер ещё раз сверяет (api monitor jankSubKey)
const TABS = {
  roadmap: ['route', 'steps', 'map', 'plan'],
  stash: ['sacks', 'essence', 'sell'],
  money: ['methods', 'crops', 'flips', 'crafts', 'mine', 'passive', 'movers', 'bank', 'bits'],
  museum: ['cheap', 'value', 'sets', 'borrowed', 'special'],
  news: ['hypixel', 'site'],
  top: ['networth', 'level', 'catacombs', 'slayer', 'skills'],
};
// Гайд — по id гайда (hunting, slayer-zombie); вкладка «Мои лоты» Рынка
const GUIDE_ID = /^[a-z][a-z0-9-]{1,39}$/;

/** Раздел и вкладка: «guides/hunting», «roadmap/steps»; у разделов без вкладок — просто раздел */
export function subsectionOf(hash, pathname) {
  const sec = sectionOf(hash, pathname);
  const h = String(hash || '').replace(/^#\/?/, '');
  const second = (h ? h.split('?')[0].split('/')[1] : String(pathname || '/').replace(/^\/en(?=\/|$)/, '').split('/').filter(Boolean)[1]) || '';
  const sub = second.toLowerCase();
  const tabs = TABS[sec];
  if (tabs) {
    if (tabs.includes(sub)) return `${sec}/${sub}`;
    // План по ссылке на шаг или группу шагов (#/roadmap/cat:…) открывает «Шаги»
    return `${sec}/${sec === 'roadmap' && sub ? 'steps' : tabs[0]}`;
  }
  if (sec === 'guides' && GUIDE_ID.test(sub)) return `guides/${sub}`;
  if (sec === 'market' && sub === 'mine') return 'market/mine';
  return sec;
}
