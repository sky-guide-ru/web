// Готовый текст страницы от сервера (.seo-pre в index.html: гайд, карточка предмета) и её заголовок.
// Запоминаем до запуска сайта: пока данные не пришли или сервер не отвечает, на этой странице остаётся он,
// а не заглушка. Поисковый робот запускает сайт, но /api/ ему закрыт (robots.txt) — без этого каждая
// страница у него превращалась в одинаковый экран «Сервер не отвечает» с общим заголовком.
const pre = document.querySelector('#root > .seo-pre');
const route = () => location.pathname + location.hash;
const BOOT = { html: pre?.innerHTML || '', title: document.title, route: route() };

/** Сайт всё ещё на той странице, для которой сервер прислал готовый текст? */
export const onBootPage = () => !!BOOT.html && route() === BOOT.route;
export const bootTitle = () => BOOT.title;

/** Готовый текст страницы от сервера (свои ссылки и таблицы), пока сайт не нарисовал раздел сам */
export function BootText() {
  return <div className="card boot-text" dangerouslySetInnerHTML={{ __html: BOOT.html }} />;
}
