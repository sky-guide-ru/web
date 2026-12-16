import { LOCALE, DEC } from '../i18n.js';
// Панель состояния сервера — только владельцу сайта: жив ли сервер, нагрузка, лимит Hypixel, обновления и откаты.
import { Fragment, useEffect, useState } from 'react';
import { ago, me, can } from '../api.js';
import StatusMonitor from './StatusMonitor.jsx';

const LOAD = { low: ['Спокойно', 'ok'], medium: ['Занят', 'mid'], high: ['Перегружен', 'bad'] };
const KIND = { update: 'Обновился', rollback: 'Откат', crash: 'Падение сервера' };

function dur(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
  return d ? `${d} д ${h} ч` : h ? `${h} ч ${m} мин` : `${m} мин`;
}

function Meter({ label, value, max, unit = '', hint }) {
  const pct = Math.max(0, Math.min(100, max ? value / max * 100 : 0));
  const cls = pct > 85 ? 'bad' : pct > 55 ? 'mid' : 'ok';
  return (
    <div className="st-meter" title={hint}>
      <div className="st-meter-top"><span>{label}</span><b>{value}{unit}{max ? <span className="muted"> / {max}{unit}</span> : null}</b></div>
      <div className={`st-bar ${cls}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

// Один опрос на адрес для всей страницы: лампочка нагрузки и баннер Hypixel читают одни и те же данные,
// а раньше каждый спрашивал сервер сам (два одинаковых /api/status при открытии и каждые 30 с)
const polls = new Map();
function poll(path, every) {
  let p = polls.get(path);
  if (p) return p;
  p = { s: null, down: false, subs: new Set(), timer: null };
  const emit = () => p.subs.forEach(f => f(p));
  p.load = () => {
    if (document.hidden) return; // вкладка в фоне — не дёргаем сервер
    fetch(path, { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => { p.s = j; p.down = false; emit(); })
      .catch(() => { p.down = true; emit(); });
  };
  p.start = () => { p.load(); p.timer = setInterval(p.load, every); document.addEventListener('visibilitychange', p.load); };
  p.stop = () => { clearInterval(p.timer); document.removeEventListener('visibilitychange', p.load); polls.delete(path); };
  polls.set(path, p);
  return p;
}

export function useServerStatus(path = '/api/status', every = 30_000) {
  const [v, setV] = useState(() => { const p = polls.get(path); return { s: p?.s || null, down: !!p?.down }; });
  useEffect(() => {
    const p = poll(path, every);
    const on = q => setV({ s: q.s, down: q.down });
    p.subs.add(on);
    if (p.subs.size === 1) p.start(); else on(p);
    return () => { p.subs.delete(on); if (!p.subs.size) p.stop(); };
  }, [path, every]);
  return v;
}

const kb = b => b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', DEC)} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`;

export default function Status({ children }) {
  // Права ролей: состояние сайта, расход ключа Hypixel, посещения и ошибки — по отдельности
  const full = can('server.status'), keyUse = can('server.hypixel'), mon = can('server.visits') || can('server.errors');
  const { s, down } = useServerStatus(full || keyUse ? '/api/admin/status' : '/api/status', 5000);
  if (!(me.admin || me.serverView) || me.guest) return <div className="card warn-card"><h3>Это страница владельца сайта</h3><p>Здесь видно состояние сервера. Игрокам она не нужна: нагрузку показывает лампочка вверху.</p></div>;
  if (!full) return (
    <div className="grid status-page">
      {children}
      {keyUse && s?.hypixel && <div className="span-6 st-col"><KeyUsageCard h={s.hypixel} /></div>}
      {mon && <StatusMonitor />}
    </div>
  );
  if (!s) return <div className="card">{down ? 'Сервер не отвечает' : <><div className="spinner" /> Загружаю…</>}</div>;
  const [loadLabel, loadCls] = LOAD[s.load] || LOAD.low;
  const last = s.deploy.last;
  return (
    <div className="grid status-page">
      <div className="card span-12 st-hero">
        <span className={`st-light ${down ? "bad" : "ok"}`} />
        <div>
          <h2>{down ? 'Сервер не отвечает' : 'Сервер работает'}</h2>
          <div className="muted">Без перерыва {dur(s.uptimeSec)} · сборка {s.build} · Node {s.node.replace(/^v/, '')} · {s.platform}</div>
        </div>
        <span className={`st-chip ${loadCls}`} title={s.why}>Нагрузка: {loadLabel}</span>
      </div>
      {children}

      {/* Две колонки карточек друг под другом: карточки разной высоты не оставляют пустот в ряду */}
      <div className="span-6 st-col">
      <div className="card">
        <h3>Нагрузка</h3>
        <p className="muted small">{s.why[0].toUpperCase() + s.why.slice(1)}. Обновляется раз в 5 секунд.</p>
        <Meter label="Запросы к Hypixel за 5 минут" value={s.hypixel.used5m} max={s.hypixel.limit5m} hint="Лимит ключа — 300 запросов за 5 минут. Ближе к пределу чужие профили обновляются реже" />
        <Meter label="CPU сайта" value={s.cpu.process} max={100} unit="%" hint={`Доля всех ядер сервера (их ${s.cpu.cores}), которую занимает сайт`} />
        {s.cpu.server != null && <Meter label="CPU всего сервера" value={s.cpu.server} max={100} unit="%" hint={`Сайт, Caddy, автообновление и система. Средняя загрузка за 1 / 5 / 15 минут: ${s.cpu.loadavg.join(' / ')}`} />}
        <div className="st-kv">
          <span>Запросов в работе</span><b>{s.requests.inFlight}</b>
          <span>Запросов за минуту</span><b>{s.requests.perMinute}</b>
          <span title="95-й перцентиль задержки цикла событий Node: чем больше, тем медленнее отвечает сайт">Задержка ответа</span><b>{s.requests.lagMs} мс</b>
        </div>
      </div>

      {s.perf && <PerfCard p={s.perf} />}
      <ApiCard api={s.api} />
      </div>

      <div className="span-6 st-col">
      {s.stalls && <StallsCard st={s.stalls} />}
      <MemoryCard m={s.memory} disk={s.disk} />
      <KeyUsageCard h={s.hypixel} />
      <div className="card">
        <h3>Данные</h3>
        <div className="st-kv">
          <span>Свой профиль</span><b className={s.profile.status === 'ok' ? 'pos' : 'neg'}>{({ ok: 'обновляется', error: 'ошибка', loading: 'загружается', starting: 'запускается' })[s.profile.status] || s.profile.status || '—'}{s.profile.updatedAt ? ` · ${ago(s.profile.updatedAt)}` : ''}</b>
          <span>Цены Bazaar</span><b>{s.prices.bazaarAt ? ago(s.prices.bazaarAt) : 'ещё нет'}</b>
          <span>Цены аукциона</span><b>{s.prices.auctionsAt ? ago(s.prices.auctionsAt) : 'ещё нет'}</b>
          {s.history && <><span title="Графики на «Прогрессе»: последние 30 дней по часу, дальше по дню, после года по неделе">История графиков</span><b>{kb(s.history.ownBytes + s.history.friendBytes)} · {s.history.points} точек{s.history.friendFiles ? ` · друзей: ${s.history.friendFiles}` : ''}</b></>}
          {s.marketCharts && <><span title="Свечи Bazaar для «Рынка»: 1 минута за 3 суток, 5 минут за 30 суток, час за год, день — всё время">Графики рынка</span><b>{kb(s.marketCharts.bytes)} · товаров: {s.marketCharts.products}{s.marketCharts.errors ? ` · ошибок записи: ${s.marketCharts.errors}` : ''}</b></>}
        </div>
        {s.profile.error && <p className="neg small">Последняя ошибка: {s.profile.error}</p>}

        <h3 style={{ marginTop: 18 }}>Обновления сайта</h3>
        <p className="muted small">{s.deploy.autoUpdate ? 'Автообновление включено: раз в минуту сервер проверяет main и ставит новые слияния.' : 'Автообновление выключено (AUTO_UPDATE=0 в .env).'}</p>
        {last?.kind === 'rollback' && <div className="card warn-card small"><b>Последнее обновление откатилось:</b> {last.why}. Сайт работает на {last.to}, новая версия встанет после исправления в main.</div>}
        {s.deploy.events.length ? (
          <ul className="st-log">
            {s.deploy.events.map((e, i) => (
              <li key={i} className={e.kind}>
                <b>{KIND[e.kind] || e.kind}</b>
                <span>{e.kind === 'update' ? `${e.from} → ${e.to}, файлов: ${e.files}` : e.kind === 'rollback' ? `${e.why}, вернул ${e.to}` : e.kind === 'skipped' && e.why ? `${e.repo}: ${e.why}` : `код ${e.code}`}</span>
                <span className="muted">{ago(e.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted small">Пока не было: журнал ведёт контейнер автообновления (updater).</p>}
      </div>
      </div>

      {s.apiKeys && <ApiKeysCard keys={s.apiKeys} total={s.hypixel?.usage?.today?.total || 0} />}
      {mon && <StatusMonitor />}
    </div>
  );
}

const num = n => Number(n || 0).toLocaleString(LOCALE);
const sec = ms => `${(ms / 1000).toFixed(1).replace('.', DEC)} с`;
const BG = { bazaar: 'Bazaar', 'аукцион': 'аукцион', 'продажи AH': 'продажи AH', 'профиль': 'свой профиль', 'мэр': 'мэр', 'вики': 'вики' };

/** Замирания: сервер не отвечал никому (занят расчётом) — или ответы быстрые, а долго идёт сеть до посетителя */
function StallsCard({ st }) {
  const h = st.lastHour;
  const verdict = h.stalls ? `Сервер замирал ${h.stalls} раз за час, дольше всего ${sec(h.maxStallMs)}.`
    : h.slow ? `Замираний не было, но ${h.slow} запросов сервер считал дольше ${sec(st.slowMs)}.`
      : 'За час сервер не замирал и отвечал быстро. Если сайт грузится долго, время уходит в сети до сервера.';
  // Первые минуты после обновления сайта сервер грузит базу, цены и профили разом: такое в счёт не идёт
  const startup = h.startupStalls ? ` Ещё ${h.startupStalls} — при запуске после обновления сайта, в счёт не идут.` : '';
  return (
    <div className="card span-6">
      <h3>Замирания сервера</h3>
      <p className="muted small">Замирание: сервер дольше {st.stallMs} мс не отвечал ни на один запрос. Время ответа здесь серверное, без сети до посетителя.</p>
      <p className={h.stalls ? 'neg' : h.slow ? '' : 'pos'}>{verdict}{startup && <span className="muted small">{startup}</span>}</p>
      <div className="st-kv">
        <span>Запросов за час</span><b>{num(h.requests)}</b>
        <span>Самый долгий ответ</span><b>{sec(h.maxRequestMs)}</b>
      </div>
      {/* Списки меняются каждые 5 секунд: окно постоянной высоты со своей прокруткой, иначе карточка растёт и страница прыгает */}
      {(st.stalls.length > 0 || st.slow.length > 0) && <div className="st-scroll">
      {st.stalls.length > 0 && <section>
        <h4>Последние замирания</h4>
        <ul className="st-log">
          {st.stalls.slice(0, 8).map((x, i) => (
            <li key={i} className={x.startup ? 'startup' : 'crash'}>
              <b>{sec(x.ms)}</b>
              <span>{x.requests.length ? x.requests.map(r => `${r.route}${r.n > 1 ? ` ×${r.n}` : ''}`).join(', ') : 'без запросов'}{x.background.length ? ` · фон: ${x.background.map(b => BG[b] || b).join(', ')}` : ''}</span>
              <span className="muted">{ago(x.at)}{x.startup ? ' · запуск сайта' : ''}</span>
            </li>
          ))}
        </ul>
      </section>}
      {st.slow.length > 0 && <section>
        <h4>Долгие ответы</h4>
        <ul className="st-log">
          {st.slow.slice(0, 8).map((x, i) => (
            <li key={i} className={x.startup ? 'startup' : undefined}><b>{sec(x.ms)}</b><span>{x.en ? 'en ' : ''}{x.route}</span><span className="muted">{ago(x.at)}{x.startup ? ' · запуск сайта' : ''}</span></li>
          ))}
        </ul>
      </section>}
      </div>}
    </div>
  );
}

const gb = n => Number(n || 0).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
const lat = ms => (ms == null ? '—' : ms >= 10_000 ? '> 6 с' : ms < 1000 ? `${ms} мс` : sec(ms));
const WAITS = [['mojang', 'Mojang'], ['hypixel', 'Hypixel'], ['parse', 'разбор профиля'], ['analyze', 'анализ профиля'], ['ai', 'ответ модели ИИ'], ['own', 'сервер и отправка']];
// Крупная доля — первой: сразу видно, что держит ответ
const waitsLine = w => WAITS.filter(([k]) => w[k] > 0).sort((a, b) => w[b[0]] - w[a[0]]).map(([k, l]) => `${l} ${w[k]}%`).join(' · ') || '—';
// Точное время (окно 15 минут, максимум): без потолка в 6 с
const exact = ms => (ms == null ? '—' : ms < 1000 ? `${Math.round(ms)} мс` : sec(ms));
const latCls = ms => (ms == null ? '' : ms >= 3000 ? 'neg' : ms >= 800 ? '' : 'pos');

/** Скорость за сутки: время ответа по адресам (95% быстрее), кэш профилей, расход ключа Hypixel, вес первой загрузки */
function PerfCard({ p }) {
  const d = p.day, w = p.weight, wp = p.weightPrev;
  const hp = d.hypixel.limit ? Math.round(d.hypixel.peak5m / d.hypixel.limit * 100) : null;
  const total = x => x.js.gz + x.css.gz;
  return (
    <div className="card span-6">
      <h3>Скорость за сутки</h3>
      <p className="muted small">Время ответа сервера без сети до посетителя. «95%» — столько запросов уложились в это время. Тревога придёт, если за 15 минут больше 5% запросов ответили дольше {lat(p.limits.slowP95Ms)}: считается время самого сайта, без ожидания модели ИИ и без первых {p.window.startup?.minutes || 3} минут после запуска.</p>
      <div className="st-kv">
        <span>Сейчас (15 минут)</span><b className={latCls(p.window.p95)}>{num(p.window.n)} запросов · половина до {exact(p.window.p50 ?? null)} · 95% до {p.window.p50 === undefined ? lat(p.window.p95) : exact(p.window.p95)}{p.window.p99 != null ? ` · 99% до ${exact(p.window.p99)}` : ''}{p.window.max != null ? ` · самый долгий ${exact(p.window.max)}` : ''}{p.window.e5 ? ` · 5xx: ${p.window.e5}` : ''}</b>
        {p.window.over && <><span title="Сколько запросов за 15 минут ответили дольше 1, 3, 6, 10 и 30 секунд">Медленные (15 минут)</span><b className={p.window.slow ? 'neg' : 'pos'}>{p.window.over.map((n, i) => `> ${p.slowEdges[i] / 1000} с: ${num(n)}`).join(' · ')}{p.window.n ? ` (дольше 3 с — ${String(p.window.slowPct).replace('.', ',')}%)` : ''}</b></>}
        {p.window.startup && <><span title="Каждое обновление сайта перезапускает сервер: первые минуты он грузит базу предметов, цены и профиль. Эти ответы в «Сейчас» и в тревогу не идут">Запуск (первые {p.window.startup.minutes} мин)</span><b>{num(p.window.startup.n)} запросов · дольше 3 с: {num(p.window.startup.slow)} · самый долгий {exact(p.window.startup.max)} · {ago(p.window.startup.at)}</b></>}
        {p.window.waits && <><span title="Доля времени ответов за 15 минут: чего ждали запросы и сколько ушло на работу самого сервера">Куда ушло время</span><b>{waitsLine(p.window.waits)}</b></>}
        <span>За сутки</span><b>{num(d.requests)} запросов · половина до {lat(d.p50)} · 95% до {lat(d.p95)} · 5xx: {d.e5}</b>
        {d.cache.rate != null && <><span title="Чужой профиль уже был в памяти и ушёл сразу, без ожидания Hypixel">Кэш профилей</span><b className={d.cache.rate >= 70 ? 'pos' : ''}>{d.cache.rate}% сразу из памяти ({num(d.cache.hit)} из {num(d.cache.hit + d.cache.miss)})</b></>}
        <span title="Пик запросов с ключом за любые 5 минут суток против лимита ключа">Hypixel</span><b className={hp >= 85 ? 'neg' : ''}>{num(d.hypixel.calls)} запросов · пик {d.hypixel.peak5m} из {d.hypixel.limit || 300}{hp != null ? ` (${hp}%)` : ''}{d.hypixel.pausedMin ? ` · пауза ${d.hypixel.pausedMin} мин` : ''}</b>
        {d.sys.cpuAvg != null && <><span>CPU сервера</span><b>в среднем {d.sys.cpuAvg}% · пик {d.sys.cpuMax}%</b></>}
        {w && <><span title="JS и CSS, которые браузер качает при первом открытии сайта, сжатыми">Первая загрузка</span><b>{kb(total(w))}{wp ? ` (прошлая сборка ${kb(total(wp))})` : ''}</b></>}
      </div>
      {d.routes.length > 0 && <div className="st-perf-wrap">
        <table className="st-table st-perf">
          <thead><tr><th>Адрес</th><th title="Запросов за сутки">Запросы</th><th title="Половина запросов ответила быстрее">50%</th><th title="95% запросов ответили быстрее">95%</th><th title="Самый долгий ответ за сутки">Макс.</th><th title="Ответов дольше 3 секунд">&gt;3 с</th><th title="Ответов с ошибкой сервера (5xx)">5xx</th></tr></thead>
          <tbody>
            {d.routes.map(r => (
              <tr key={r.route}>
                <td><span className="st-route">{r.route}</span>{r.waits && <span className="st-waits muted small" title="Куда ушло время ответов этого адреса">{waitsLine(r.waits)}</span>}</td>
                <td data-l="Запросы">{num(r.n)}</td><td data-l="50%">{lat(r.p50)}</td><td data-l="95%" className={latCls(r.p95)}>{lat(r.p95)}</td><td data-l="Макс." className={latCls(r.max)}>{exact(r.max)}</td>
                <td data-l=">3 с" className={r.over?.[1] ? 'neg' : 'muted'}>{r.over ? num(r.over[1]) : '—'}</td><td data-l="5xx" className={r.e5 ? 'neg' : 'muted'}>{r.e5}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </div>
  );
}

/** Память и диск: сколько занимает сам сайт (у контейнера свой лимит) и сколько весь сервер — это разные вещи */
function MemoryCard({ m, disk }) {
  const used = Math.max(0, m.systemTotalMb - m.systemFreeMb);
  const serverPct = m.systemTotalMb ? Math.round(used / m.systemTotalMb * 100) : 0;
  const share = used ? Math.round(m.rssMb / used * 100) : 0;
  const diskPct = disk?.totalGb ? Math.round(disk.usedGb / disk.totalGb * 100) : 0;
  return (
    <div className="card span-6">
      <h3>Память и диск</h3>
      <Meter label="Сайт" value={m.rssMb} max={m.limitMb || m.systemTotalMb} unit=" МБ"
        hint={m.limitMb ? `Лимит контейнера сайта — ${num(m.limitMb)} МБ: дойдёт до него — Docker перезапустит сайт` : 'Сколько памяти занимает процесс сервера сайта'} />
      <Meter label="Весь сервер" value={serverPct} max={100} unit="%" hint={`Занято ${num(used)} МБ из ${num(m.systemTotalMb)} МБ`} />
      <p className="muted small">Из {num(used)} МБ, занятых на сервере, на сайт приходится {share}%. Остальное — система, Docker, Caddy и автообновление.</p>
      {disk && <Meter label="Диск сервера" value={diskPct} max={100} unit="%" hint={`Занято ${gb(disk.usedGb)} ГБ из ${gb(disk.totalGb)} ГБ, свободно ${gb(disk.freeGb)} ГБ`} />}
      <div className="st-kv">
        {disk && <><span title="Сколько ещё можно записать: данные сайта, графики, ночные копии">Свободно на диске</span><b>{gb(disk.freeGb)} ГБ</b></>}
        <span title="Объекты JavaScript: профили, анализ, цены, база предметов">Данные сервера</span><b>{num(m.heapMb)} МБ</b>
        <span title="Ответы API в обработке, картинки, файлы">Буферы и файлы</span><b>{num(m.buffersMb)} МБ</b>
        {(m.parts || []).map(p => <Fragment key={p.label}><span title={p.hint}>{p.label}</span><b>{num(p.count)} {p.unit}</b></Fragment>)}
      </div>
    </div>
  );
}

const KEY = {
  ok: ['работает', 'pos'],
  invalid: ['не принят', 'neg'],
  none: ['не задан в .env', 'neg'],
  unknown: ['ещё не проверялся', 'muted'],
};
const SRC = { ok: 'ok', error: 'bad', none: 'idle' };

const KINDS = { profiles: 'профили', garden: 'Garden', museum: 'музей', player: 'ранг игрока', guild: 'гильдия', status: 'онлайн', other: 'прочее' };

/** Ключи API по людям: кто сколько взял сегодня и за 7 дней и сколько из этого ушло в Hypixel. Счётчики те же, что на «Аккаунте» */
function ApiKeysCard({ keys, total }) {
  const [open, setOpen] = useState(null);
  const state = k => (k.revokedAt ? ['отозван', 'neg'] : k.paused ? ['пауза', 'neg'] : k.autoCut ? ['игроки отключены', 'neg'] : ['работает', 'pos']);
  const rows = [...keys].sort((a, b) => (b.today?.hypixel || 0) - (a.today?.hypixel || 0) || (b.today?.req || 0) - (a.today?.req || 0));
  return (
    <div className="card span-12">
      <h3>Расход по ключам API</h3>
      <p className="muted small">Сутки по UTC. «В Hypixel» — сколько раз сайт ходил в Hypixel ради этого ключа; доля — от всего расхода ключа Hypixel за сутки. Выдать, ограничить или отключить ключ — на странице <a href="/account">Аккаунт</a>.</p>
      {!rows.length ? <p className="muted small">Ключей пока нет.</p> : (
        <div style={{ overflowX: 'auto' }}><table className="st-table" style={{ whiteSpace: 'nowrap' }}>
          <thead><tr><th>Ключ</th><th>Сегодня</th><th>7&nbsp;дней</th><th>В&nbsp;Hypixel</th><th>Доля</th><th>Статус</th></tr></thead>
          <tbody>
            {rows.map(k => {
              const [label, cls] = state(k);
              const t = k.today || {};
              const share = total ? Math.round((t.hypixel || 0) / total * 1000) / 10 : 0;
              const near = k.players && k.hypixelCap && t.hypixel >= k.hypixelCap * 0.8;
              return (
                <Fragment key={k.id}>
                  <tr onClick={() => setOpen(open === k.id ? null : k.id)} style={{ cursor: 'pointer' }} title="Нажми: история по дням и последние запросы">
                    <td style={{ whiteSpace: 'normal', minWidth: 120 }}>{open === k.id ? '▾' : '▸'} <b>{k.name}</b>{k.who ? <span className="muted"> · {k.who}</span> : null}</td>
                    <td>{num(t.req)}{k.perDay ? <span className="muted"> / {num(k.perDay)}</span> : null}</td>
                    <td>{num(k.week?.req)}</td>
                    <td className={near ? 'neg' : ''}>{num(t.hypixel)}{k.players ? <span className="muted"> / {num(k.hypixelCap)}</span> : null}</td>
                    <td>{share ? `${String(share).replace('.', DEC)}%` : '—'}</td>
                    <td className={cls}>{label}</td>
                  </tr>
                  {open === k.id && (
                    <tr><td colSpan={6} style={{ textAlign: 'left', whiteSpace: 'normal' }}>
                      <div className="st-kv">
                        <span>Данные игроков</span><b>{k.players ? 'открыты' : 'закрыты'}</b>
                        <span>Последний запрос</span><b>{k.lastUsedAt ? ago(k.lastUsedAt) : 'ещё не было'}</b>
                        {k.autoCut && <><span>Отключено автоматически</span><b className="neg">{ago(k.autoCut.at)}: {num(k.autoCut.n)} походов в Hypixel при лимите {num(k.autoCut.cap)}</b></>}
                      </div>
                      <table className="st-table" style={{ marginTop: 8 }}>
                        <thead><tr><th>День</th><th>Запросов</th><th>В Hypixel</th></tr></thead>
                        <tbody>{(k.days || []).map(d => <tr key={d.day}><td>{d.day.slice(8, 10)}.{d.day.slice(5, 7)}</td><td>{num(d.req)}</td><td>{num(d.hypixel)}</td></tr>)}</tbody>
                      </table>
                      {k.journal?.length > 0 && (
                        <table className="st-table" style={{ marginTop: 8 }}>
                          <thead><tr><th>Последние запросы</th><th>Код</th><th>Время</th><th>Когда</th></tr></thead>
                          <tbody>{k.journal.map((j, i) => <tr key={i}><td style={{ wordBreak: 'break-all' }}>{j.path}</td><td className={j.status >= 400 ? 'neg' : ''}>{j.status}</td><td>{j.ms} мс</td><td>{ago(j.at)}</td></tr>)}</tbody>
                        </table>
                      )}
                    </td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table></div>
      )}
    </div>
  );
}

/** Расход ключа Hypixel за сутки (UTC): на что и чьё, пауза после лимита */
function KeyUsageCard({ h }) {
  const u = h?.usage;
  if (!u) return null;
  const t = u.today || {};
  const p = h.paused;
  const kinds = Object.entries(t.kind || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="card span-6">
      <h3>Расход ключа Hypixel</h3>
      {p && <p className="neg small">{p.daily ? 'Исчерпан суточный лимит ключа' : 'Hypixel просит подождать'}: запросы с ключом на паузе до {new Date(p.until).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}. Профили показаны по последним данным.</p>}
      <div className="st-kv">
        <span>Запросов за сутки (UTC)</span><b>{num(t.total)}</b>
        <span>Свой профиль / чужие</span><b>{num(t.who?.own)} / {num(t.who?.others)}</b>
        {kinds.map(([k, n]) => <Fragment key={k}><span>· {KINDS[k] || k}</span><b>{num(n)}</b></Fragment>)}
        <span title="Такой же запрос уже летел — ждали его ответ">Склеено повторов</span><b>{num(t.deduped)}</b>
        <span title="Ключ стоял на паузе после 429 — запрос не отправляли">Не отправлено из-за лимита</span><b>{num(t.limited)}</b>
      </div>
      {u.recent?.length > 1 && <p className="muted small">По дням: {u.recent.slice(1, 7).map(d => `${d.day.slice(5)} — ${num(d.total)}`).join(' · ')}</p>}
      {u.perDay?.length > 0 && <KeyPerVisitor rows={u.perDay} />}
    </div>
  );
}

/** Для заявки на Production-ключ: сколько запросов к Hypixel уходит на одного посетителя и на один открытый ник.
 *  Сутки запросов — по UTC, посетителей — по часовому поясу сайта, поэтому день к дню совпадают примерно. */
function KeyPerVisitor({ rows }) {
  const sum = rows.reduce((a, r) => ({ calls: a.calls + r.calls, visitors: a.visitors + r.visitors, nicks: a.nicks + r.nicks, en: a.en + (r.langs?.en || 0) }), { calls: 0, visitors: 0, nicks: 0, en: 0 });
  const per = (a, b) => (b ? (a / b).toFixed(1).replace('.', DEC) : '—');
  return (
    <details className="muted small key-per">
      <summary>Запросов на посетителя: {per(sum.calls, sum.visitors)} · на открытый ник: {per(sum.calls, sum.nicks)} (за {rows.length} дн.)</summary>
      <table className="st-table">
        <thead><tr><th>День</th><th>Запросов</th><th>Посетителей</th><th>из них EN</th><th>Ников</th><th>На посетителя</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.day}><td>{r.day.slice(5)}</td><td>{num(r.calls)}</td><td>{num(r.visitors)}</td><td>{num(r.langs?.en || 0)}</td><td>{num(r.nicks)}</td><td>{per(r.calls, r.visitors)}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

/** Внешние сервисы: ключ Hypixel (сам ключ никогда не показываем), лимит, последние ответы и ошибки */
function ApiCard({ api }) {
  if (!api) return null;
  const [keyLabel, keyCls] = KEY[api.key.state] || KEY.unknown;
  const r = api.rate;
  const resetIn = r?.resetSec != null ? Math.max(0, Math.round(r.resetSec - (Date.now() - r.at) / 1000)) : null;
  return (
    <div className="card span-6">
      <h3>Внешние сервисы (API)</h3>
      <div className="st-kv">
        <span>Ключ Hypixel</span><b className={keyCls}>{keyLabel}</b>
        {api.key.type && <><span>Тип ключа</span><b>{api.key.type === 'dev' ? 'ключ разработчика' : 'ключ приложения'}</b></>}
        {api.key.since && <><span>Этот ключ работает</span><b>с {new Date(api.key.since).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })}</b></>}
        {api.key.expiresAt && <><span>Истекает</span><b className={api.key.expiring ? 'neg' : ''}>примерно {new Date(api.key.expiresAt).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</b></>}
        {r && <><span title="По заголовкам ответа Hypixel">Осталось запросов</span><b>{num(r.remaining)} / {num(r.limit)}{resetIn != null ? <span className="muted"> · сброс через {resetIn} с</span> : null}</b></>}
      </div>
      {api.key.error && <p className="neg small">Hypixel ответил: {api.key.error}. Выпусти новый ключ на developer.hypixel.net и введи его в разделе <a href="#/hypixelkey">Ключ Hypixel</a>.</p>}
      {api.key.expiring && !api.key.error && <p className="neg small">Ключ разработчика скоро истечёт. Выпусти новый и введи его в разделе <a href="#/hypixelkey">Ключ Hypixel</a>: сайт переключится сразу.</p>}
      {api.key.type === 'dev' && !api.key.error && !api.key.expiring && <p className="muted small">Ключи разработчика Hypixel живут 2 суток. Заменить ключ можно в разделе <a href="#/hypixelkey">Ключ Hypixel</a>.</p>}
      {api.sources.length ? (
        <ul className="st-api">
          {api.sources.map(x => (
            <li key={x.id} className={SRC[x.state]}>
              <i />
              <span className="st-api-name">{x.name}</span>
              <span className="muted">{x.lastMs != null ? `${num(x.lastMs)} мс` : ''}</span>
              <span className="muted">{x.lastOkAt ? ago(x.lastOkAt) : 'ещё не отвечал'}</span>
              {x.state === 'error' && <span className="st-api-err neg">Ошибка {ago(x.lastErrAt)}: {x.lastError}</span>}
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Запросов наружу ещё не было.</p>}
    </div>
  );
}

const hhmm = t => new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

/** Баннер для всех: профили сейчас не обновляются из-за Hypixel (лимит запросов или нерабочий ключ) */
export function HypixelBanner({ updatedAt }) {
  const { s } = useServerStatus();
  const h = s?.hypixel;
  if (!h) return null;
  const limited = h.limitedUntil && h.limitedUntil > Date.now();
  if (!limited && !h.keyBroken) return null;
  const why = h.keyBroken ? 'ключ доступа к Hypixel перестал работать'
    : h.daily ? 'Hypixel ограничил число запросов сайта на сегодня' : 'Hypixel попросил сайт подождать';
  return (
    <div className="card warn-card hypixel-banner" role="status">
      <b>Данные профилей временно не обновляются:</b> {why}.{' '}
      Показаны сохранённые данные{updatedAt ? ` от ${hhmm(updatedAt)}` : ''}.
      {limited && !h.keyBroken ? ` Обновление примерно в ${hhmm(h.limitedUntil)}.` : ' Обновление начнётся само, как только доступ вернётся.'}
    </div>
  );
}

/** Лампочка для всех: показывает текст, только когда сервер занят */
export function LoadDot() {
  const { s, down } = useServerStatus();
  if (!s || down) return null; // «нет связи» уже показывает LiveDot
  const [label, cls] = LOAD[s.load] || LOAD.low;
  const title = s.load === 'low' ? 'Сервер не загружен — всё обновляется как обычно' : `Сервер ${label.toLowerCase()}: ${s.why}. Данные могут обновляться медленнее`;
  return (
    <span className={`load-dot ${cls}`} title={title} aria-label={title}>
      <i />{s.load !== 'low' && <span>{s.load === 'high' ? 'Высокая нагрузка' : 'Нагрузка'}</span>}
    </span>
  );
}
