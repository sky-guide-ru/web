// Картинки для карточки профиля. Ждём их ограниченное время: один зависший запрос не должен держать всю карточку.
export const WAIT = 4000;
const RETRY = 30_000;
const cache = new Map(); // адрес → { at, done, img, ready }

const after = ms => new Promise(res => setTimeout(res, ms, null));

/** Дождаться обещания, но не дольше ms; не успело — null. */
export const within = (promise, ms) => Promise.race([promise, after(ms)]);

/** Картинка или null, если не загрузилась или не ответила за wait. Опоздавшая попадёт в следующую отрисовку. */
export function loadImg(src, wait = WAIT) {
  let e = cache.get(src);
  if (!e || (!e.done && Date.now() - e.at > RETRY)) {
    e = { at: Date.now(), done: false, img: null };
    const own = e;
    own.ready = new Promise(res => {
      const i = new Image();
      i.onload = () => { own.done = true; own.img = i; res(i); };
      i.onerror = () => { if (cache.get(src) === own) cache.delete(src); res(null); };
      i.src = src;
    });
    cache.set(src, own);
  }
  if (e.done) return Promise.resolve(e.img);
  return within(e.ready, Math.max(0, e.at + wait - Date.now()));
}
