import { LOCALE, DEC } from '../i18n.js';
// Посещения, ошибки и почта на странице «Сервер» (только владелец). Данные — свой учёт сайта (server/monitor),
// без внешних счётчиков: IP не хранится, уникальные посетители считаются по хешу с солью, которая меняется каждые сутки.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ago, can } from '../api.js';

const SECTIONS = {
  overview: 'Обзор', roadmap: 'Что делать', skills: 'Прогресс', gear: 'Снаряжение', accessories: 'Аксессуары', pets: 'Питомцы',
  museum: 'Музей', stash: 'Запасы', collections: 'Коллекции', minions: 'Миньоны', guides: 'Гайды', events: 'События',
  compare: 'Сравнение', top: 'Рейтинг', money: 'Заработок', market: 'Рынок', wiki: 'Вики', status: 'Сервер', item: 'Карточка предмета', other: 'Другое',
};
const PERIODS = [['today', 'Сегодня'], ['yesterday', 'Вчера'], ['week', '7 дней'], ['month', '30 дней'], ['quarter', '90 дней']];
// Сколько дней показывать на графике
const SPAN = { today: 30, yesterday: 30, week: 30, month: 30, quarter: 90 };
const VS = { today: 'просмотры — ко вчера к этому же часу', yesterday: 'к позавчера', week: 'к прошлой неделе', month: 'к прошлым 30 дням' };
const KIND = { client: 'браузер', server: 'сервер', api: 'внешний API' };
const num = n => Number(n || 0).toLocaleString(LOCALE);
const sec = ms => (ms == null ? '—' : ms >= 10_000 ? 'дольше 7 с' : `до ${(ms / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} с`);
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
// Названия стран и языков — из браузера (Intl), флаг — из кода страны
const names = type => { try { return new Intl.DisplayNames([LOCALE], { type }); } catch { return null; } };
const REGION = names('region'), LANGUAGE = names('language');
const flag = c => String.fromCodePoint(...[...c].map(ch => 0x1f1a5 + ch.charCodeAt(0)));
const countryName = c => (c === '?' ? 'не определена' : `${flag(c)} ${REGION?.of(c) || c}`);
const langName = c => (c === '?' ? 'не указан' : `${LANGUAGE?.of(c) || c} (${c})`);
const GROUPS = { search: 'Поиск', social: 'Соцсети и мессенджеры', sites: 'Другие сайты', direct: 'Прямой заход' };

/** Полоски с числом и долей в % */
function Bars({ rows, total, label = k => k }) {
  if (!rows.length) return <p className="muted small">Пока пусто.</p>;
  const max = Math.max(1, ...rows.map(r => r[1]));
  return (
    <ul className="mon-bars">
      {rows.map(([k, v]) => (
        <li key={k}>
          <span title={String(label(k))}>{label(k)}</span><i style={{ width: `${Math.max(3, v / max * 100)}%` }} />
          <b>{num(v)}{total ? <small className="muted"> · {pct(v, total)}%</small> : null}</b>
        </li>
      ))}
    </ul>
  );
}

// ---------- Подвисания ----------
const rate = v => (v == null ? '—' : String(v).replace('.', DEC));
const CAUSE_RU = { load: 'Открытие сайта', nav: 'Переход', input: 'Нажатие', data: 'Фоновое обновление', other: 'Без действия (чтение, прокрутка)' };
const CAUSE_SHORT = { load: 'открытие', nav: 'переход', input: 'нажатие', data: 'фон', other: 'без действия' };
const POWER_RU = { weak: 'Слабое (до 2 ГБ или 2 ядер)', mid: 'Среднее', strong: 'Мощное (8 ГБ и 8 ядер)' };
const DUR_RU = ['до 0,2 с', '0,2–0,5 с', '0,5–1 с', 'дольше 1 с'];
// Вкладки разделов (web telemetrySection.js TABS): как они подписаны на самих страницах
const TABS_RU = {
  'roadmap/route': 'Путь', 'roadmap/steps': 'Шаги', 'roadmap/map': 'Карта прогрессии', 'roadmap/plan': 'План покупок',
  'stash/sacks': 'Мешки', 'stash/essence': 'Essence и перки', 'stash/sell': 'Что продать',
  'money/methods': 'Методы', 'money/crops': 'Культуры', 'money/flips': 'Флипы Bazaar', 'money/crafts': 'Крафт и Forge', 'money/mine': 'Твои вещи', 'money/passive': 'Пассивное',
  'money/movers': 'Движение цен', 'money/bank': 'Пассивное (Bank)', 'money/bits': 'Пассивное (Bits)',
  'museum/cheap': 'Дешевле всего', 'museum/value': 'XP за монету', 'museum/sets': 'Неполные сеты', 'museum/borrowed': 'Одолжено', 'museum/special': 'Особые',
  'news/hypixel': 'Патчноуты SkyBlock', 'news/site': 'Обновления сайта', 'market/mine': 'Мои лоты',
  'top/networth': 'Networth', 'top/level': 'Уровень SkyBlock', 'top/catacombs': 'Catacombs', 'top/slayer': 'Slayers', 'top/skills': 'Skills',
};
const subName = key => {
  const [sec, sub] = key.split('/');
  if (!sub) return SECTIONS[sec] || sec;
  const tab = TABS_RU[key] || (sec === 'guides' ? sub.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase()) : sub);
  return `${SECTIONS[sec] || sec} → ${tab}`;
};

/** Строки «значение — в минуту · минут»: мощность, версия сайта, облегчённый режим */
function Rated({ rows, label = k => k }) {
  return <div className="st-kv">{rows.map(([k, v, min, n]) => <Fragment key={k}><span title={`Наблюдали ${num(min)} мин, подвисаний ${num(n)}`}>{label(k)}</span><b>{rate(v)} в мин<span className="muted"> · {num(min)} мин</span></b></Fragment>)}</div>;
}

/** Один посетитель или многие: по хешу дня, итогами за день */
function visText(v) {
  if (!v?.all) return null;
  if (v.days > 1) return `За ${num(v.days)} дн.: у самого подвисающего посетителя дня — ${v.topShare}% подвисаний; с подвисаниями ${num(v.hit)} из ${num(v.all)} посетителей с замером (по дням).`;
  if (!v.hit) return `Замер прислали ${num(v.all)}, подвисаний ни у кого.`;
  if (v.hit === 1) return `Все подвисания — у одного посетителя: ${num(v.topN)} за ${num(v.topMin)} мин (замер прислали ${num(v.all)}).`;
  return `Подвисания у ${num(v.hit)} из ${num(v.all)} посетителей с замером; у самого подвисающего — ${v.topShare}%: ${num(v.topN)} за ${num(v.topMin)} мин.`;
}

/** Подвисания одного устройства: где, что было перед ними, сколько длились, мощность, версия, облегчённый режим, кто */
function JankDevice({ name, j }) {
  if (!j?.minutes) return <div><h4>{name}</h4><p className="muted small">Замеров нет.</p></div>;
  const where = j.subs?.length ? j.subs : j.sections || [];
  const causeRows = Object.entries(j.causes || {}).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]);
  const causeTotal = causeRows.reduce((a, r) => a + r[1], 0);
  const durRows = (j.dur || []).map((v, i) => [DUR_RU[i], v]).filter(r => r[1] > 0);
  const vis = visText(j.vis);
  return (
    <div>
      <h4>{name}: {rate(j.perMin)} в минуту</h4>
      <p className="muted small">Наблюдали {num(j.minutes)} мин, подвисаний {num(j.n)}{j.avgMs ? `, в среднем по ${j.avgMs} мс` : ''}. Дольше 0,5 с — в {num(j.over500)} из {num(j.reports)} открытий раздела.</p>
      {where.length > 0 && <>
        <h5>Где</h5>
        <div className="st-kv">{where.slice(0, 6).map(([key, v, min, n, cause, share]) => <Fragment key={key}>
          <span title={`Открыт ${num(min)} мин, подвисаний ${num(n)}`}>{subName(key)}</span>
          <b>{rate(v)} в мин{cause ? <span className="muted"> · {CAUSE_SHORT[cause]} {share}%</span> : null}</b>
        </Fragment>)}</div>
      </>}
      {causeTotal > 0 && <><h5>Что было перед подвисанием</h5><Bars rows={causeRows} total={causeTotal} label={k => CAUSE_RU[k] || k} /></>}
      {durRows.length > 0 && <><h5>Сколько длилось</h5><Bars rows={durRows} total={durRows.reduce((a, r) => a + r[1], 0)} /></>}
      {j.power?.length > 0 && <><h5>Мощность устройства</h5><Rated rows={j.power} label={k => POWER_RU[k] || k} /></>}
      {j.builds?.length > 0 && <><h5>Версия сайта</h5><Rated rows={j.builds} /></>}
      {j.lite?.length > 0 && <><h5>Облегчённый режим</h5><Rated rows={j.lite} label={k => (k === 'on' ? 'Включён' : 'Выключен')} /></>}
      {vis && <><h5>Один посетитель или многие</h5><p className="small">{vis}</p></>}
    </div>
  );
}

/** Изменение к прошлому такому же периоду: ▲ 12% / ▼ 5% */
function Delta({ now, before }) {
  if (before == null) return null;
  if (!before) return now ? <em className="mon-delta up">новое</em> : null;
  const d = Math.round((now - before) / before * 100);
  return <em className={`mon-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {Math.abs(d)}%</em>;
}

const dmy = k => k.split('-').reverse().slice(0, 2).join('.');
const cap = w => `${w.charAt(0).toUpperCase()}${w.slice(1)}`;
const weekday = (k, form = 'short') => { try { return cap(new Date(`${k}T12:00:00Z`).toLocaleDateString(LOCALE, { weekday: form, timeZone: 'UTC' })); } catch { return ''; } };
const dayTitle = k => `${weekday(k, 'long')}, ${dmy(k)}`;
// Какие дни графика входят в выбранный период (считая от сегодня)
const RANGE = { today: [0, 1], yesterday: [1, 2], week: [0, 7], month: [0, 30], quarter: [0, 90] };

/** Подсказка над столбиком: всё про день и что будет по клику */
function DayTip({ d, prev, at, touch }) {
  const flags = (d.countries || []).map(([c, n]) => `${c === '?' ? '?' : flag(c)} ${n}`).join(' · ');
  return (
    <div className="mon-tip" style={{ left: `clamp(0px, calc(${at}% - 125px), calc(100% - 250px))` }} role="tooltip">
      <h4>{dayTitle(d.day)}</h4>
      <p><span>Посетителей</span><b>{num(d.visitors)}{prev && <Delta now={d.visitors} before={prev.visitors} />}</b></p>
      {d.en > 0 && <p><span>из них /en/</span><b>{num(d.en)} · {pct(d.en, d.visitors)}%</b></p>}
      <p><span>Просмотров</span><b>{num(d.views)}</b></p>
      {d.visitors > 0 && d.mobile != null && <p><span>С телефона</span><b>{pct(d.mobile, d.visitors)}%</b></p>}
      {flags && <p><span>Страны</span><b>{flags}</b></p>}
      {d.errors > 0 && <p className="neg"><span>Ошибок</span><b>{num(d.errors)}</b></p>}
      <em>{touch ? 'Ещё раз тапни — весь блок за этот день' : 'Клик — показать весь блок за этот день'}</em>
    </div>
  );
}

/** Столбики по дням: русская версия снизу, английская сверху; красная точка — день с ошибками.
 *  Наведение или тап — подсказка, клик (на телефоне второй тап) — весь блок за этот день */
function Days({ days, period, picked, onPick }) {
  const [tip, setTip] = useState(null);
  const touch = useRef(false);
  const box = useRef(null);
  useEffect(() => {
    if (!tip) return undefined;
    const off = e => { if (!box.current?.contains(e.target)) setTip(null); };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [tip]);
  // Пустые дни до начала учёта не рисуем
  const first = days.findIndex(d => d.visitors > 0 || d.views > 0);
  const shown = first > 0 ? days.slice(first) : days;
  const max = Math.max(1, ...shown.map(d => d.visitors));
  const [from, to] = RANGE[period] || [0, 0];
  const inRange = i => { const back = shown.length - 1 - i; return back >= from && back < to; };
  const click = d => {
    if (touch.current && tip !== d.day) { setTip(d.day); return; }
    setTip(null); onPick(picked === d.day ? null : d.day);
  };
  const ti = shown.findIndex(d => d.day === tip);
  return (
    <>
      <div className="mon-days mon-chart" ref={box} role="group" aria-label={`Посетители по дням за ${shown.length} дн.`} onMouseLeave={() => !touch.current && setTip(null)}>
        {shown.map((d, i) => (
          <button type="button" key={d.day} className={picked ? (picked === d.day ? 'sel' : '') : inRange(i) ? 'in' : ''}
            aria-label={`${dayTitle(d.day)}: посетителей ${d.visitors}`} aria-pressed={picked === d.day}
            onPointerDown={e => { touch.current = e.pointerType !== 'mouse'; }}
            onPointerEnter={e => { if (e.pointerType === 'mouse') { touch.current = false; setTip(d.day); } }}
            onFocus={() => { if (!touch.current) setTip(d.day); }} onClick={() => click(d)}>
            {d.en > 0 && <i className="en" style={{ height: `${d.en / max * 100}%` }} />}
            <i style={{ height: `${Math.max(2, (d.visitors - d.en) / max * 100)}%` }} />{d.errors > 0 && <em />}
          </button>
        ))}
        {ti >= 0 && <DayTip d={shown[ti]} prev={shown[ti - 1]} at={(ti + 0.5) / shown.length * 100} touch={touch.current} />}
      </div>
      <div className="mon-axis muted"><span>{shown[0] && dmy(shown[0].day)}</span>
        <span><i className="mon-key" /> русская <i className="mon-key en" /> /en/ <i className="mon-key err" /> были ошибки</span><span>сегодня</span></div>
    </>
  );
}

/** Просмотры по часам за день (или сумма за период); для одного дня — сравнение с тем же часом накануне */
function DayHours({ hours, prev, label, prevLabel, tz }) {
  const [tip, setTip] = useState(null);
  const total = (hours || []).reduce((a, b) => a + b, 0);
  if (!total) return <p className="muted small" style={{ marginTop: 12 }}>По часам за этот период пока пусто.</p>;
  const max = Math.max(1, ...hours);
  return (
    <>
      <div className="mon-days mon-chart mon-chart-h" role="group" aria-label="Просмотры по часам" onMouseLeave={() => setTip(null)}>
        {hours.map((v, h) => (
          <button type="button" key={h} className={tip === h ? 'sel' : 'in'} aria-label={`${h}:00 — просмотров ${v}`}
            onPointerEnter={() => setTip(h)} onFocus={() => setTip(h)} onClick={() => setTip(tip === h ? null : h)}>
            <i style={{ height: `${Math.max(2, v / max * 100)}%` }} />
          </button>
        ))}
        {tip != null && (
          <div className="mon-tip" style={{ left: `clamp(0px, calc(${(tip + 0.5) / 24 * 100}% - 125px), calc(100% - 250px))` }} role="tooltip">
            <h4>{label}, {tip}:00–{tip}:59</h4>
            <p><span>Просмотров</span><b>{num(hours[tip])} · {pct(hours[tip], total)}%</b></p>
            {prev && <p><span>{prevLabel} в это время</span><b>{num(prev[tip])}</b></p>}
          </div>
        )}
      </div>
      <div className="mon-axis muted"><span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
      <p className="muted small">Время: {tz}.</p>
    </>
  );
}

/** Просмотры по часам суток (время сервера LIVE_TZ) */
function Hours({ hours, tz }) {
  const max = Math.max(1, ...hours);
  const total = hours.reduce((a, b) => a + b, 0);
  if (!total) return <p className="muted small">Пока пусто.</p>;
  return (
    <>
      <div className="mon-days mon-hours" role="img" aria-label="Просмотры по часам">
        {hours.map((v, h) => <span key={h} title={`${h}:00–${h}:59 — просмотров ${v} (${pct(v, total)}%)`}><i style={{ height: `${Math.max(2, v / max * 100)}%` }} /></span>)}
      </div>
      <div className="mon-axis muted"><span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
      <p className="muted small">Время: {tz}.</p>
    </>
  );
}

const VIA = { direct: 'напрямую со своего сервера', resend: 'через Resend', smtp: 'через SMTP' };

// Нужные DNS-записи для прямой отправки и что в DNS сейчас (docs/mail.md)
function MailDns({ d }) {
  if (d.loading) return <p className="muted small"><span className="spinner" /> Проверяю DNS…</p>;
  if (!d.ok) return <p className="neg small">{d.error}</p>;
  return (
    <div className="small">
      <p><b className={d.port25.ok ? 'pos' : 'neg'}>{d.port25.ok ? '✓ Порт 25 открыт' : '✗ Порт 25 закрыт'}</b> <span className="muted">{d.port25.note}</span></p>
      <ul className="st-log">
        {d.records.map(r => (
          <li key={r.id}>
            <b className={r.ok ? 'pos' : r.id === 'dmarc' ? 'muted' : 'neg'}>{r.ok ? '✓' : r.id === 'dmarc' ? '○' : '✗'} {r.type}</b>
            <span><code>{r.name}</code> → <code style={{ wordBreak: 'break-all' }}>{r.want}</code>
              {!r.ok && <span className="muted"> · сейчас: {r.have || 'нет'}</span>}</span>
          </li>
        ))}
      </ul>
      <p className="muted">{d.ready ? 'Всё готово: письма уходят напрямую. DMARC — по желанию, но лучше добавить.' : 'Пока не всё настроено, письма уходят запасным способом. DNS обновляется от 5 минут до нескольких часов.'}</p>
    </div>
  );
}

export default function StatusMonitor() {
  const [m, setM] = useState(null);
  const [fail, setFail] = useState(false);
  const [period, setPeriod] = useState('today');
  const [picked, setPicked] = useState(null); // день, выбранный кликом по столбику
  const [pickedData, setPickedData] = useState(null);
  const [chartMode, setChartMode] = useState('days');
  const [mailMsg, setMailMsg] = useState(null);
  const [discordMsg, setDiscordMsg] = useState(null);
  const [dnsCheck, setDnsCheck] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(() => {
    if (document.hidden) return;
    fetch('/api/admin/monitor', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => { setM(j); setFail(false); }).catch(() => setFail(true));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    setPickedData(null);
    if (!picked) return undefined;
    let live = true;
    fetch(`/api/admin/monitor/day/${picked}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(j => { if (live) setPickedData(j); }).catch(() => { if (live) setPicked(null); });
    return () => { live = false; };
  }, [picked]);

  if (!m) return <div className="card span-12">{fail ? 'Не удалось загрузить статистику' : <><div className="spinner" /> Загружаю статистику…</>}</div>;
  const one = picked && pickedData?.day === picked ? pickedData : null;
  const s = one ? one.stats : m[period];
  // Без права «Посещения» сервер их не присылает: остаются только ошибки
  const devTotal = s ? s.devices.mobile + s.devices.desktop : 0;
  const p = one ? one.prev : m.prev?.[period];
  const prevKey = k => new Date(Date.parse(`${k}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const isToday = one ? one.day === m.days?.at(-1)?.day : period === 'today';
  const vs = isToday ? VS.today : one ? `к предыдущему дню (${weekday(prevKey(one.day)).toLowerCase()}, ${dmy(prevKey(one.day))})` : VS[period];
  // По часам: для одного дня — с днём раньше, для периода — сумма без сравнения
  const dayAt = back => m.days?.[m.days.length - 1 - back];
  const hrs = one ? { hours: one.hours, prev: one.prevHours, label: `${weekday(one.day)} ${dmy(one.day)}`, prevLabel: dmy(prevKey(one.day)) }
    : period === 'today' ? { hours: dayAt(0)?.hours, prev: dayAt(1)?.hours, label: 'Сегодня', prevLabel: 'Вчера' }
      : period === 'yesterday' ? { hours: dayAt(1)?.hours, prev: dayAt(2)?.hours, label: 'Вчера', prevLabel: 'Позавчера' }
        : { hours: s?.hours, prev: null, label: PERIODS.find(x => x[0] === period)?.[1] || '', prevLabel: '' };

  const resolve = fp => fetch('/api/admin/monitor/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fp }) }).then(load);
  const testMail = () => {
    setMailMsg('Отправляю…');
    fetch('/api/admin/monitor/test-mail', { method: 'POST' }).then(r => r.json())
      .then(j => setMailMsg(!j.ok ? j.error || 'Не получилось отправить'
        : `Письмо ушло ${VIA[j.via] || ''}, проверь почту (и папку «Спам»).${j.failed?.length ? ` Напрямую не получилось: ${j.failed[0]}` : ''}`))
      .catch(() => setMailMsg('Сервер не ответил'));
  };
  const testDiscord = () => {
    setDiscordMsg('Отправляю…');
    fetch('/api/admin/monitor/test-discord', { method: 'POST' }).then(r => r.json())
      .then(j => setDiscordMsg(j.ok ? 'Сообщение ушло, проверь канал' : j.error || 'Не получилось отправить'))
      .catch(() => setDiscordMsg('Сервер не ответил'));
  };
  const checkDns = () => {
    setDnsCheck({ loading: true });
    fetch('/api/admin/mail/check', { cache: 'no-store' }).then(r => r.json()).then(setDnsCheck).catch(() => setDnsCheck({ ok: false, error: 'Сервер не ответил' }));
  };


  return (
    <>
      {s && <>
      <div className="card span-12">
        <div className="mon-head">
          <h3>Посещения</h3>
          <div className="tabs" role="tablist">
            {picked && <button className="active mon-picked" onClick={() => setPicked(null)} title="Вернуться к периоду">{weekday(picked)}, {dmy(picked)} <b aria-label="убрать">✕</b></button>}
            {PERIODS.map(([k, l]) => <button key={k} className={!picked && period === k ? "active" : ""} role="tab" aria-selected={!picked && period === k} onClick={() => { setPicked(null); setPeriod(k); }}>{l}</button>)}
          </div>
        </div>
        <p className="muted small">Свой счётчик сайта: без cookie и сторонних сервисов, IP не сохраняется, хранятся только суммы за день. Ты сам, боты и браузеры с «Не отслеживать» не считаются.</p>
        <div className="mon-stats">
          <div><b>{num(s.visitors)}</b><span>посетителей <Delta now={s.visitors} before={p?.visitors} /></span></div>
          <div><b>{num(s.views)}</b><span>просмотров разделов <Delta now={s.views} before={p?.views} /></span></div>
          <div title="Сколько разделов в среднем открыл один посетитель"><b>{s.visitors ? (s.views / s.visitors).toLocaleString(LOCALE, { maximumFractionDigits: 1 }) : '—'}</b><span>разделов на человека</span></div>
          <div><b>{pct(s.devices.mobile, devTotal)}%</b><span>с телефона</span></div>
          <div><b>{pct(s.langs.en, s.visitors)}%</b><span>на /en/ ({num(s.langs.en)}) <Delta now={s.langs.en} before={p?.en} /></span></div>
          <div title="Сколько разных ников открыли гости. За несколько дней — сумма по дням. Сами ники не сохраняются; твой профиль, кооп, друзья и скрытые игроки не считаются"><b>{num(s.nicks.distinct)}</b><span>{period === 'today' || period === 'yesterday' ? 'разных ников' : 'ников (сумма по дням)'} <Delta now={s.nicks.distinct} before={p?.nicks} /></span></div>
        </div>
        {picked && !one && <p className="muted small"><span className="spinner" /> Загружаю {dmy(picked)}…</p>}
        {vs && <p className="muted small">▲▼ — {vs}.{one && <> Блоки ниже («Страны», «Разделы», «Откуда пришли»…) тоже за {dmy(one.day)}.</>}</p>}
        <div className="mon-ctl">
          <div className="mon-seg" role="tablist">
            <button className={chartMode === 'days' ? 'on' : ''} role="tab" aria-selected={chartMode === 'days'} onClick={() => setChartMode('days')}>По дням</button>
            <button className={chartMode === 'hours' ? 'on' : ''} role="tab" aria-selected={chartMode === 'hours'} onClick={() => setChartMode('hours')}>По часам</button>
          </div>
          <span className="muted small">{chartMode === 'days' ? 'Наведи или тапни столбик' : 'Просмотры по часам'}</span>
        </div>
        {chartMode === 'days'
          ? <Days days={m.days.slice(-SPAN[period])} period={period} picked={picked} onPick={setPicked} />
          : <DayHours {...hrs} tz={m.tz} />}
      </div>

      <div className="card span-6">
        <h3>Страны</h3>
        <p className="muted small">По офлайн-базе <a href="https://db-ip.com" target="_blank" rel="noreferrer">DB-IP</a> на нашем сервере: адрес сверяется и сразу забывается, хранится только «страна +1».
          {!m.geo?.ready && <> {m.geo?.off ? 'Определение стран выключено (GEO_OFF).' : `База стран ещё не скачалась${m.geo?.lastError ? ` (${m.geo.lastError})` : ''}, пока страна «не определена».`}</>}</p>
        <Bars rows={s.countries} total={s.visitors} label={countryName} />
      </div>
      <div className="card span-6">
        <h3>Язык и версия сайта</h3>
        <Bars rows={[['ru', s.langs.ru], ['en', s.langs.en]].filter(r => r[1] > 0)} total={s.visitors} label={k => (k === 'en' ? 'Английская (/en/)' : 'Русская')} />
        <h3 style={{ marginTop: 18 }}>Язык браузера</h3>
        <p className="muted small">Основной язык, который браузер сообщает сайту: кому может пригодиться английская версия.</p>
        <Bars rows={s.blangs} total={s.visitors} label={langName} />
      </div>

      <div className="card span-6">
        <h3>Откуда пришли</h3>
        <Bars rows={Object.entries(s.refGroups || {}).filter(r => r[1] > 0).sort((a, b) => b[1] - a[1])} total={s.visitors} label={k => GROUPS[k] || k} />
        <h3 style={{ marginTop: 18 }}>Сайты</h3>
        <Bars rows={s.refs.filter(([k]) => k !== 'прямой заход')} total={s.visitors} />
        <h3 style={{ marginTop: 18 }}>Метки utm</h3>
        <p className="muted small">Чтобы видеть, какая ссылка привела людей, добавь к ней метку: <code>sky-guide.ru/?utm_source=discord&amp;utm_campaign=guide</code>.</p>
        <Bars rows={s.utm} total={s.visitors} />
      </div>
      <div className="card span-6">
        <h3>Когда заходят</h3>
        <Hours hours={s.hours || []} tz={m.tz} />
        <h3 style={{ marginTop: 18 }}>Устройства</h3>
        <Bars rows={[['desktop', s.devices.desktop], ['mobile', s.devices.mobile]].filter(r => r[1] > 0)} total={devTotal} label={k => (k === 'mobile' ? 'Телефон и планшет' : 'Компьютер')} />
        <div className="mon-two">
          <div><h4>Система</h4><Bars rows={s.oses || []} total={s.visitors} /></div>
          <div><h4>Браузер</h4><Bars rows={s.browsers || []} total={s.visitors} /></div>
        </div>
      </div>

      <div className="card span-6">
        <h3>Разделы</h3>
        <Bars rows={s.sections.slice(0, 12)} total={s.views} label={k => SECTIONS[k] || k} />
      </div>
      <div className="card span-6">
        <h3>С чего начинают</h3>
        <p className="muted small">Первый раздел, который человек открыл за день: куда ведут ссылки и поиск.</p>
        <Bars rows={s.entries || []} total={s.visitors} label={k => SECTIONS[k] || k} />
        <h3 style={{ marginTop: 18 }}>Скорость загрузки</h3>
        <div className="st-kv">
          <span title="Медиана и 75-й перцентиль: у половины и у трёх четвертей посетителей страница загрузилась быстрее">Компьютер (половина / ¾)</span><b>{sec(s.load.desktop.p50)} / {sec(s.load.desktop.p75)}</b>
          <span>Телефон (половина / ¾)</span><b>{sec(s.load.mobile.p50)} / {sec(s.load.mobile.p75)}</b>
          <span>Вошедших на сайт</span><b>{num(s.who.user)}</b>
        </div>
      </div>

      {s.jank && (s.jank.desktop.minutes > 0 || s.jank.mobile.minutes > 0) && <div className="card span-12 mon-jank">
        <h3>Подвисания</h3>
        <p className="muted small">Сколько раз страница не отвечала на клики дольше 0,1 с. Только Chrome, Edge, Opera и Android: Safari и Firefox такого не сообщают.
          С 24.12.2026 — ещё вкладка, что было перед подвисанием, сколько длилось, мощность устройства, версия сайта и облегчённый режим.</p>
        <div className="mon-two">
          {/* Разделы у каждого устройства свои: в общем списке телефон тонул в минутах компьютера */}
          {['mobile', 'desktop'].map(k => <JankDevice key={k} name={k === 'desktop' ? 'Компьютер' : 'Телефон'} j={s.jank[k]} />)}
        </div>
        {/* Дни до 24.12.2026 (и старый сервер) знают только общий список ПК и телефона */}
        {!(s.jank.desktop.sections?.length || s.jank.mobile.sections?.length) && s.jank.sections.length > 0 && <>
          <h5>Разделы (компьютер и телефон вместе)</h5>
          <div className="st-kv">{s.jank.sections.slice(0, 5).map(([k, v, min]) => <Fragment key={k}><span title={`Открыт ${num(min)} мин`}>{SECTIONS[k] || k}</span><b>{rate(v)} в мин</b></Fragment>)}</div>
        </>}
      </div>}

      </>}

      {can('server.errors') &&       <div className="card span-12">
        <div className="mon-head">
          <h3>Ошибки</h3>
          {s && <span className="muted small">за выбранный период: браузер {num(s.errors.client)}, сервер {num(s.errors.server)}, сбои внешних API {num(s.errors.api)}, ответов с ошибкой 5xx {num(s.s5xx)}</span>}
        </div>
        {m.errors.length ? (
          <ul className="mon-errs">
            {m.errors.map(g => (
              <li key={g.fp} className={g.last10m ? 'hot' : ''}>
                <button className="mon-err-top" onClick={() => setOpen(open === g.fp ? null : g.fp)} aria-expanded={open === g.fp}>
                  <span className={`mon-kind ${g.kind}`}>{KIND[g.kind] || g.kind}</span>
                  <span className="mon-err-msg">{g.msg}{g.where && <span className="muted"> · {g.where}</span>}</span>
                  <b>{num(g.count)}×</b>
                  <span className="muted">{ago(g.last)}</span>
                </button>
                {open === g.fp && (
                  <div className="mon-err-body small">
                    {g.where && <div><span className="muted">Где:</span> <code>{g.where}</code></div>}
                    {g.sections.length > 0 && <div><span className="muted">Раздел:</span> {g.sections.map(k => SECTIONS[k] || k).join(', ')}</div>}
                    <div className="muted">Впервые {ago(g.first)}{g.mobile ? ` · с телефона ${g.mobile} раз` : ''}{g.build ? ` · сборка ${g.build}` : ''}{g.last10m ? ` · за 10 минут ${g.last10m} раз` : ''}</div>
                    {g.stack && <pre>{g.stack}</pre>}
                    {(m.canResolve ?? !m.viewer) && <button className="btn ghost small" onClick={() => resolve(g.fp)}>Исправлено — убрать из списка</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="muted small">Ошибок нет. Если появятся, здесь будет текст, место и сколько раз повторилась.</p>}
      </div>}

      {m.mail && <div className="card span-12">
        <h3>Почта, Discord и тревоги</h3>
        <div className="st-kv">
          <span>Почта</span><b className={m.mail.configured ? 'pos' : 'neg'}>{m.mail.configured ? `шлёт на ${m.mail.to}` : 'не настроена'}</b>
          {m.mail.configured && <><span>Способ</span><b>{VIA[m.mail.transport] || m.mail.transport}{m.mail.from ? ` с ${m.mail.from}` : ''}{m.mail.fallback ? `, запасной — ${VIA[m.mail.fallback]}` : ''}</b></>}
          <span>Discord</span><b className={m.discord?.configured ? 'pos' : 'neg'}>{m.discord?.configured ? 'тревоги о сбоях' : 'не настроен'}</b>
          <span>Сводка за сутки</span><b>{m.mail.configured ? `на почту каждый день в 9:00${m.mail.digestDay ? `, последняя ${m.mail.digestDay.split('-').reverse().join('.')}` : ''}` : '—'}</b>
        </div>
        {!m.mail.configured && <p className="muted small">Чтобы письма приходили, впиши в .env на сервере MAIL_DOMAIN (домен сайта) и MAIL_TO (куда слать) — письма пойдут напрямую с сервера, инструкция в docs/mail.md. Или SMTP_USER и SMTP_PASS (Gmail и пароль приложения). Без почты тревоги всё равно видны здесь.</p>}
        {!m.discord?.configured && <p className="muted small">Тревоги в Discord шлёт бот Sky Guide в личные сообщения, когда твой Discord привязан к нику в #verify. Можно вместо этого указать канал в .env: DISCORD_ALERTS_CHANNEL_ID (или webhook DISCORD_ALERTS_WEBHOOK).</p>}
        <details className="muted small key-per"><summary>Когда приходят тревоги</summary><p>Сразу пишу, если: сервер упал или откатил обновление, ключ Hypixel перестал работать, Hypixel молчит больше 15 минут или поставил ключ на паузу, новая ошибка повторилась 5 раз за 10 минут, сервер ответил ошибкой 20 раз за 10 минут, у 5% запросов ответ дольше 3 с, память почти кончилась, процессор на пределе 15 минут, сервер почти не отвечает, кончается диск, кончился дневной лимит ИИ-советчика (только письмом). Одна и та же тревога — не чаще раза в 3 часа.</p></details>
        {m.mail.configured && <p><button className="btn ghost small" onClick={testMail}>Отправить проверочное письмо</button>{mailMsg && <span className="muted small" style={{ marginLeft: 10 }}>{mailMsg}</span>}</p>}
        {m.discord?.configured && <p><button className="btn ghost small" onClick={testDiscord}>Отправить проверку в Discord</button>{discordMsg && <span className="muted small" style={{ marginLeft: 10 }}>{discordMsg}</span>}</p>}
        {m.mail.transport === 'direct' && <p><button className="btn ghost small" onClick={checkDns}>Проверить DNS для прямой отправки</button></p>}
        {dnsCheck && <MailDns d={dnsCheck} />}
        {m.alerts.length > 0 && <AlertLog alerts={m.alerts} />}
      </div>}
    </>
  );
}

// Журнал тревог: последние ALERTS_SHOWN, остальное — по кнопке; сводка над списком видна всегда
const ALERTS_SHOWN = 10;
function AlertLog({ alerts }) {
  const [all, setAll] = useState(false);
  const list = all ? alerts : alerts.slice(0, ALERTS_SHOWN);
  const mailed = alerts.filter(a => a.mailed).length;
  const toDiscord = alerts.some(a => 'discord' in a) ? `, в Discord ${num(alerts.filter(a => a.discord).length)}` : '';
  return (
    <>
      <p className="muted small">Последние тревоги: {num(alerts.length)}, письмом ушло {num(mailed)}{toDiscord}.</p>
      <ul className="st-log st-alerts">
        {list.map(a => (
          <li key={`${a.key}${a.at}`} className="crash">
            <b>{a.mailed ? 'Письмо ушло' : 'Без письма'}</b><span>{a.title}</span><span className="muted">{ago(a.at)}</span>
          </li>
        ))}
      </ul>
      {alerts.length > ALERTS_SHOWN && <p><button className="btn ghost small" onClick={() => setAll(v => !v)} aria-expanded={all}>{all ? 'Свернуть' : `Показать все (${alerts.length})`}</button></p>}
    </>
  );
}
