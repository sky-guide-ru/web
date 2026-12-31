import { closeOnEscape } from '../dialogs.js';
import { BootText, onBootPage } from '../seoBoot.jsx';
import { EN, LOCALE } from '../i18n.js';
import { MuseumBadge } from '../components/MuseumBadge.jsx';
import { useState, useEffect, useRef, lazy, Suspense, Component } from 'react';
import { Card, Empty, Sparkline, Badge } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { McTooltipBox } from '../components/Tooltip.jsx';
import { coins, num, api, useApi, RARITY_COLOR, RARITY_RU, getRecent, pushRecent, variantLabel } from '../api.js';
import { useApp } from '../App.jsx';
import { usePurchaseCart } from '../purchaseCart.js';
import { UpgradePlan } from '../components/UpgradePlan.jsx';
import { ObtainGuide } from '../components/ObtainGuide.jsx';
import { ArmorSet } from '../components/ArmorSet.jsx';
import { useItemApi } from '../itemCache.js';
import { RefsProvider, Rich } from '../guides/Rich.jsx';
import { openNewsLink } from '../newsLinks.jsx';
import { AbiphoneContacts } from '../guides/Collectibles.jsx';
import { PriceDuo, LivePrice } from '../components/PriceDuo.jsx';
import { chunk } from '../update.js';
import { useWikiMe } from '../components/WikiMe.jsx';
import { useWikiItem, WikiStatsExtra, wikiSub } from '../components/WikiItem.jsx';
import { Kings } from '../components/Kings.jsx';
import { PropChips, HowCard, Cols, UpgradeCard, Purpose } from '../components/WikiCard.jsx';
import { WikiHome, WikiSection, WikiMobs, WikiNpcs, WikiIslands, WikiMob, WikiNpc, WikiIsland, parseWikiView } from '../components/WikiWorld.jsx';
import { isNoMarket } from '../noMarket.js';

// Мини-график цены Bazaar (библиотека графиков грузится только когда карточка товара Bazaar открыта)
const MiniChart = lazy(chunk(() => import('../components/chart/MiniChart.jsx')));

/** Закрыть карточку предмета и открыть товар на «Рынке» (полный биржевой график). */
export function openOnMarket(id) {
  const target = `#/market/${encodeURIComponent(id)}`;
  if (history.state?.item) { addEventListener('popstate', () => { location.hash = target; }, { once: true }); history.back(); }
  else location.hash = target;
}

// Карточка телефона: контакты игрока прямо здесь, подробности о каждом — по нажатию
function PhoneContacts() {
  const { data } = useApi('/guides/collectibles', []);
  const a = data?.collect?.abiphone;
  if (!a) return null;
  const close = () => { if (history.state?.item) { addEventListener('popstate', () => openNewsLink('guides/collectibles', 'abiphone'), { once: true }); history.back(); } else openNewsLink('guides/collectibles', 'abiphone'); };
  return (
    <section className="phone-contacts">
      <h4 className="sub-h">{a.available ? `Контакты в телефоне: ${a.have} из ${a.total}` : 'Контакты Abiphone'}
        {a.phone && <span className="muted small"> · {a.phone.name}{a.phone.max ? `, до ${a.phone.max} контактов` : ''}</span>}</h4>
      <AbiphoneContacts a={a} compact />
      <a className="link small" href="#/guides/collectibles" onClick={e => { e.preventDefault(); close(); }}><Rich text="Все контакты подробно — в гайде «Души и коллекции» →" /></a>
    </section>
  );
}

// Понятная ошибка вместо «Ошибка 404»: что случилось и куда идти дальше
function ItemError({ id, error }) {
  const missing = /404/.test(error);
  const q = String(id).split(';')[0].toLowerCase().replace(/_/g, ' ');
  // Карточку открыли по адресу /item/ID, а данные не пришли: показываем её готовый текст от сервера, а не ошибку
  if (!missing && onBootPage()) return <BootText />;
  return (
    <Empty>
      {missing
        ? <>Такого предмета нет в базе: <code>{id}</code>. Возможно, его убрали из игры или переименовали.</>
        : /fetch|network|failed/i.test(error) ? 'Сервер трекера не отвечает. Карточка откроется, когда связь вернётся.' : `Не удалось открыть карточку: ${error}`}
      {missing && <div style={{ marginTop: 10 }}><a className="link" href={`#/wiki/${encodeURIComponent(q)}`}>Поискать похожие в вики →</a></div>}
    </Empty>
  );
}

// «+ В план покупок»: своя вещь в план покупок раздела «Что делать» (только в своём плане или у гостя).
// План покупок считает по цене Bazaar/аукциона: вещь, которую там не купить (мутации, soulbound, награды), в него не кладём.
// В «Плане добычи» (Ironman, Stranded, Bingo) кнопка остаётся: там вещи добывают сами.
function CartButton({ id, buyable = true }) {
  const { state } = useApp() || {};
  const { data, mode, change } = usePurchaseCart(state);
  if (mode === 'none' || !state?.analysis || !data) return null;
  if (!data.farm && !buyable) return null;
  const has = [...(data.rows || []), ...(data.bought || []), ...(data.done || [])].some(r => r.kind === 'item' && r.id === id);
  // Ironman, Stranded, Bingo: тот же список, но это «План добычи»
  const name = data.farm ? 'План добычи' : 'План покупок';
  return (
    <div className="item-cart">
      {has
        ? <span className="small green">✔ {data.farm ? 'В плане добычи' : 'В плане покупок'} («Что делать» → «{name}»)</span>
        : <button className="btn small" onClick={() => change({ add: id, qty: 1 })}>{data.farm ? '+ В план добычи' : '+ В план покупок'}</button>}
    </div>
  );
}


export function ItemView({ id, uuid, onOpen }) {
  const { data, error } = useItemApi(`/item/${encodeURIComponent(id)}`);
  const { data: inv } = useApi('/inventory', [], { keep: true });
  // Свои экземпляры предмета: вместо «где взять» показываем, как прокачать до максимума
  const { data: up } = useItemApi(`/item/${encodeURIComponent(id)}/upgrades`);
  // «Как получить» грузим здесь один раз: из него же блок «Весь сет» у кусков брони
  const obtain = useItemApi(`/item/${encodeURIComponent(id)}/obtain`);
  // Новая страница вики на справочнике; пока он собирается (или вещи в нём нет) — прежняя карточка
  const wk = useWikiItem(id);
  // Ironman, Stranded, Bingo: Bazaar и аукциона нет — эти способы не показываем
  const appState = useApp()?.state;
  const noMarket = isNoMarket(appState?.member?.mode);
  // Личный слой: уровни игрока для отметок ✓/✕ у требований
  const me = useWikiMe(appState);
  const [sel, setSel] = useState(uuid || null);
  useEffect(() => setSel(uuid || null), [id, uuid]);
  const copies = up?.copies || [];
  const copy = copies.find(c => c.uuid === sel) || copies[0] || null;
  const owned = whereOwned(inv, id);
  const open = onOpen;
  useEffect(() => { if (data) pushRecent(data); }, [data]);
  // Без мелькания: ждём и страницу вики, и «Как получить», иначе сначала рисуется прежняя карточка и потом перестраивается.
  // Если что-то из них не пришло за 3 с — показываем, что есть
  const [late, setLate] = useState(false);
  useEffect(() => { setLate(false); const t = setTimeout(() => setLate(true), 3000); return () => clearTimeout(t); }, [id]);
  const waiting = !late && ((!wk.data && !wk.error) || (!obtain.data && !obtain.error));
  if (error) return <ItemError id={id} error={error} />;
  if (!data || waiting) return <div className="loader"><div className="spinner" /></div>;
  if (data.gui) return <GuiItemView data={data} />;
  const bz = data.prices.bazaar, q = data.prices.quote;
  const hist = data.prices.history?.map(p => [p[0], p[2] || p[1]]) || data.prices.binHistory;
  const wiki = (data.info || []).filter(u => /^https?:/.test(u));
  // «Рынок»: товар Bazaar по своему ID, предмет аукциона — по ключу ah:ID
  const marketKey = bz ? data.priceId || data.id : `ah:${data.id}`;
  const goMarket = q ? () => openOnMarket(marketKey) : null;
  const rarity = copy?.rarity || data.rarity;
  const chart = q ? <>
    <h4 className="sub-h">{bz ? 'График цены на Bazaar' : 'График цены на аукционе'}</h4>
    <Suspense fallback={<div className="mc-stage" />}><MiniChart id={bz ? data.priceId || data.id : data.id} market={bz ? 'bazaar' : 'ah'} quote={q} onOpenMarket={goMarket} link={!!wk.data} /></Suspense>
  </> : hist?.length > 1 ? <>
    <h4 className="sub-h">История цены (14 дней)</h4>
    <Sparkline points={hist} color="#62d14b" format={coins} />
  </> : null;
  if (wk.data) {
    const w = wk.data;
    // «Как получить — пошагово» (крафт, Forge, NPC, обмен, Kat, рынок: путь, цены, дерево ингредиентов) — прежний блок;
    // из нового остаются способы, которых в нём нет: дроп с шагами (как найти моба), сундуки, Prestige, «Где взять»
    const guided = obtain.data?.methods?.length > 0;
    const GUIDE_KINDS = ['craft', 'forge', 'npc_shop', 'trade', 'kat', 'auction', 'bazaar'];
    const ways0 = noMarket ? { ...w, noMarket: true, ways: (w.ways || []).filter(x => x.kind !== 'auction' && x.kind !== 'bazaar') } : w;
    const ways = guided ? { ...ways0, ways: (ways0.ways || []).filter(x => !GUIDE_KINDS.includes(x.kind)) } : ways0;
    const dropSteps = ways.ways?.some(x => x.kind === 'drop');
    const lore = <div className="wk-card">
      <h4 className="sub-h">{copy?.loreRu?.length ? 'Твой предмет (как в игре)' : 'Описание как в игре'}</h4>
      {/* целиком, без «показать ещё»: это главное о предмете, остальные блоки дополняют его */}
      {copy?.loreRu?.length ? <McTooltipBox name={copy.rawName || data.name} lore={copy.loreRu} /> : <McTooltipBox name={data.name} lore={data.loreRu || []} />}
      <WikiStatsExtra p={w} me={me} />
    </div>;
    const extra = data.obtainment && !data.variable?.obtain && !(w.ways || []).some(x => x.kind === 'obtainment') ? [{ kind: 'other', textRu: `По данным Hypixel: ${data.obtainment}` }] : [];
    const how = <HowCard id={data.id} p={w} ways={guided ? ways.ways : ways0.ways} guided={guided} obtain={obtain} open={open} skip={dropSteps ? ['drop'] : []} extra={extra}
      top={w.kings ? <Kings kings={w.kings} state={appState} have={owned.length > 0 || !!me?.owned?.includes(data.id)} /> : null} />;
    return (
      <div className="item-view wk-view">
        <div className="item-view-head">
          <ItemIcon id={data.id} size={80} />
          <div>
            <h2 style={{ color: RARITY_COLOR[rarity] }}>{w.name || data.name}</h2>
            <div className="muted">{wikiSub(w)}</div>
            {copy && (copy.recomb || (copy.baseRarity && copy.rarity && copy.rarity !== copy.baseRarity)) && (
              <div className="small item-mine-rarity">
                У тебя: <b style={{ color: RARITY_COLOR[copy.rarity] }}>{RARITY_RU[copy.rarity] || copy.rarity}</b>
                {copy.recomb && <span className="green"> · <Rich text="Recombobulator 3000" /> ✓</span>}
              </div>
            )}
            <div className="price-tags">
              {q && <PriceDuo q={q} onOpen={goMarket} trend />}
              {!q && !w.soulbound && !noMarket && <span className="muted small">Не продаётся на Bazaar и аукционе</span>}
            </div>
            <PropChips p={data.props} id={data.id} wiki={w.wiki || wiki[0]} />
            <Purpose p={w} open={open} />
            <CartButton id={data.id} buyable={!!q && !w.soulbound} />
            {copy && <MyCopyPrice copy={copy} />}
            <MuseumBadge id={data.id} onOpen={open} personalOnly />
            {copy?.sellable === false && <div className="small muted">Твой экземпляр {copy.museum ? 'сдан в Museum' : 'Soulbound'}: продать или передать его нельзя.</div>}
            {owned.length > 0 && <div className="owned small">✔ У тебя: {owned.map(([p, n]) => `${p}${n > 1 ? ` ×${num(n)}` : ''}`).join(' · ')}</div>}
          </div>
        </div>
        {data.variable && <VariableBonus v={data.variable} bonus={copy?.bonus} />}
        {/^ABIPHONE_/.test(data.id) && <PhoneContacts />}
        {copy && <div className="wk-card wk-mine wc-wide">
          <h4 className="sub-h">{copy.plan?.type === 'DRILL' ? 'Улучшения выбранного бура' : 'Как улучшить твой экземпляр до максимума'}</h4>
          <UpgradePlan copies={copies} sel={copy.uuid} setSel={setSel} open={open} />
          {copy.family && <AccFamily f={copy.family} id={data.id} open={open} sellable={copy.sellable !== false} />}
        </div>}
        {/* две колонки-стопки: описание (и сет) слева, «Как получить» справа, «Улучшить» — в ту, что короче */}
        <Cols key={data.id} left={<>{lore}{obtain.data?.set && <ArmorSet set={obtain.data.set} open={open} />}</>} right={how} float={<UpgradeCard p={w} open={open} mine={copy?.wiki || null} />} />
        {/* график смотрят в последнюю очередь — всегда внизу во всю ширину */}
        {chart && <div className="wk-card wk-mine wc-wide">{chart}</div>}
      </div>
    );
  }
  return (
    <div className="item-view">
      <div className="item-view-head">
        <ItemIcon id={data.id} size={96} />
        <div>
          <h2 style={{ color: RARITY_COLOR[rarity] }}>{data.name}</h2>
          <div className="muted">{[...new Set([RARITY_RU[data.rarity], data.ru?.typeRu || data.type || data.ru?.categoryRu].filter(Boolean))].join(' · ')}</div>
          {copy && (copy.recomb || (copy.baseRarity && copy.rarity && copy.rarity !== copy.baseRarity)) && (
            <div className="small item-mine-rarity">
              У тебя: <b style={{ color: RARITY_COLOR[copy.rarity] }}>{RARITY_RU[copy.rarity] || copy.rarity}</b>
              {copy.recomb && <span className="green"> · <Rich text="Recombobulator 3000" /> ✓</span>}
            </div>
          )}
          <div className="price-tags">
            {q && <PriceDuo q={q} onOpen={goMarket} trend />}
            {data.npc && <Badge color="#aaa">NPC: {coins(data.npc)}</Badge>}
            {!q && !noMarket && <span className="muted small">На Bazaar и аукционе сейчас не продаётся — где взять, смотри в блоке «Как получить».</span>}
          </div>
          <CartButton id={data.id} buyable={!!q} />
          {copy && <MyCopyPrice copy={copy} />}
          <MuseumBadge id={data.id} onOpen={open} />
          {owned.length > 0 && <div className="owned small">✔ У тебя: {owned.map(([p, n]) => `${p}${n > 1 ? ` ×${num(n)}` : ''}`).join(' · ')}</div>}
          {wiki.length > 0 && <div className="small">Вики: {wiki.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" className="link">{u.includes('fandom') ? 'Fandom' : 'hypixelskyblock.minecraft.wiki'}</a>).reduce((a, b) => [a, ' · ', b])}</div>}
        </div>
      </div>
      {data.variable && <VariableBonus v={data.variable} bonus={copy?.bonus} />}
      {data.ru?.descriptionRu && <p className="desc-ru"><Rich text={data.ru.descriptionRu} /></p>}
      {data.props && <ItemProps p={data.props} copy={copy} />}
      {/^ABIPHONE_/.test(data.id) && <PhoneContacts />}
      {obtain.data?.set && <ArmorSet set={obtain.data.set} open={open} />}
      <div className="item-view-body">
        <div>
          <h4 className="sub-h">{copy?.loreRu?.length ? 'Твой предмет (как в игре)' : 'Описание (характеристики на русском)'}</h4>
          {copy?.loreRu?.length ? <LoreBox name={copy.rawName || data.name} lore={copy.loreRu} /> : <LoreBox name={data.name} lore={data.loreRu} />}
        </div>
        <div>
          {copy && <>
            <h4 className="sub-h">{copy.plan?.type === 'DRILL' ? 'Улучшения выбранного бура' : 'Как улучшить до максимума'}</h4>
            <UpgradePlan copies={copies} sel={copy.uuid} setSel={setSel} open={open} />
            {copy.family && <AccFamily f={copy.family} id={data.id} open={open} sellable={copy.sellable !== false} />}
          </>}
          <ObtainSection collapsed={!!copy}>
          <h4 className="sub-h">Как получить — пошагово</h4>
          <ObtainGuide id={data.id} open={open} fallbackText={data.crafttext} guide={obtain}
            extra={[...(data.ru?.whereToGet || []).filter(w => (w.kind === 'other' || w.kind === 'shop') && !['BAZAAR', 'AUCTION', 'KAT_NPC', 'WIKI'].includes(w.source) && w.subkind !== 'kat' && w.subkind !== 'unknown'),
              ...(data.obtainment && !data.variable?.obtain ? [{ kind: 'other', textRu: `По данным Hypixel: ${data.obtainment}` }] : [])]} />
          </ObtainSection>
          {chart}
          {data.usedIn?.length > 0 && (
            <>
              <h4 className="sub-h">Используется в крафтах</h4>
              <div className="item-row wrap">{data.usedIn.map(u => <ItemIcon key={u.id} id={u.id} size={38} slot onClick={() => open(u.id)} title={u.name} />)}</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Свойства предмета, как «Item Properties» на вики: продажа NPC, передача, аукцион, музей
function ItemProps({ p, copy }) {
  const cell = (ok, label, note) => <div className={`ip-cell ${ok ? 'yes' : 'no'}`}><div className="ip-label"><Rich text={label} /></div><div className="ip-val">{ok ? '✓ да' : '✕ нет'}{note ? <span className="muted tiny"> · {note}</span> : null}</div></div>;
  return (
    <div className="item-props">
      {cell(p.salable, 'Продажа NPC', p.salable ? coins(p.npc) : null)}
      {cell(p.tradeable, 'Обмен с игроками', p.soulbound ? (p.soulbound === 'COOP' ? 'Co-op Soulbound' : 'Soulbound') : null)}
      {cell(p.auctionable, 'Auction House', p.bazaar ? 'торгуется на Bazaar' : null)}
      {cell(p.museum, 'Museum')}
      {copy?.sellable === false && <div className="ip-note small muted">Твой экземпляр {copy.museum ? 'сдан в Museum' : 'Soulbound'}: продать или передать его нельзя.</div>}
    </div>
  );
}

// Цена своего экземпляра: похожие лоты аукциона (те же звёзды и Recombobulator) и оценка с улучшениями
function MyCopyPrice({ copy }) {
  const m = copy.market;
  if (!m && !(copy.value > 0)) return null;
  const what = [m?.recomb && 'с Recombobulator', m?.stars > 0 && `${m.stars}✪`].filter(Boolean).join(', ');
  return (
    <div className="small my-copy-price">
      Твой экземпляр: {m ? <>такие{what ? ` (${what})` : ''} на аукционе от <b className="gold">{coins(m.price)}</b>{m.count ? <span className="muted"> · лотов {m.count}</span> : null}</> : null}
      {copy.value > 0 && <span className="muted">{m ? ' · ' : ''}оценка с улучшениями ≈ {coins(copy.value)}</span>}
    </div>
  );
}

// Предмет с меняющимися статами: что он даёт прямо сейчас и что будет дальше
function VariableBonus({ v, bonus }) {
  const s = v.season;
  const left = s?.nextAt ? Math.max(0, s.nextAt - Date.now()) : 0;
  const h = Math.floor(left / 3_600_000), m = Math.round((left % 3_600_000) / 60_000);
  if (!bonus && !s?.nowStats && v.kind !== 'season') return null;
  return (
    <div className="var-bonus">
      {bonus && <div className="var-now"><span className="muted small">Сейчас даёт</span><b><Rich text={bonus.stats} /></b>{bonus.answer && <span className="muted small">«{bonus.answer}»</span>}</div>}
      {!bonus && s?.nowStats && <div className="var-now"><span className="muted small">Сейчас ({s.now})</span><b><Rich text={s.nowStats} /></b></div>}
      {v.options?.length > 0 && (
        <table className="var-table small">
          <thead><tr><th>{v.options[0].answer ? 'Фраза шара' : 'Сезон'}</th><th>Бонус</th></tr></thead>
          <tbody>{v.options.map(o => {
            const on = o.answer ? bonus?.answer === o.answer : s?.now === o.season;
            return <tr key={o.answer || o.season} className={on ? 'on' : ''}><td>{on ? '▶ ' : ''}{o.answer ? `«${o.answer}»` : o.season}</td><td><Rich text={o.stats} /></td></tr>;
          })}</tbody>
        </table>
      )}
      {v.options?.[0]?.answer && <div className="muted tiny">Каждый новый сезон шар «отвечает» случайной фразой, и от неё зависит бонус до конца сезона.</div>}
      {s && <div className="muted small">
        Сезон SkyBlock: {s.now}, через {h ? `${h} ч ` : ''}{m} мин — {s.next}.{' '}
        {v.random ? 'В новом сезоне бонус снова выпадет случайно.' : s.nextStats ? <>Тогда: <Rich text={s.nextStats} />.</> : null}
      </div>}
    </div>
  );
}

// Линейка аксессуара: младшие и старшие версии; из одной линейки Accessory Power даёт только старший в сумке.
// Ступени собраны в группы по названию (Initiate I–V, Adept I–V…): цвет — редкость, внутри — римские номера,
// у группы — Accessory Power и что прибавляет каждая ступень.
const ROMAN_TAIL = /\s+([IVXL]+)$/;
const fmtStat = v => (Number.isInteger(v) ? v : +v.toFixed(1)).toLocaleString(LOCALE);
function statDiff(a = {}, b = {}) {
  return Object.entries(b).map(([k, v]) => [k, v - (a[k] || 0), a[k] == null]).filter(([, d]) => d > 0);
}
const diffText = ds => ds.map(([k, d, isNew]) => `+${fmtStat(d)} ${k}${isNew ? ' (новое)' : ''}`).join(', ');

export function familyGroups(steps) {
  const groups = [];
  steps.forEach((st, i) => {
    const m = ROMAN_TAIL.exec(st.name || '');
    const base = m ? st.name.slice(0, m.index) : st.name;
    const prev = steps[i - 1];
    const step = { ...st, n: i + 1, tier: m?.[1] || null, gain: prev ? statDiff(prev.stats, st.stats) : [] };
    const g = groups[groups.length - 1];
    if (g && m && g.base === base && g.rarity === st.rarity) g.items.push(step);
    else groups.push({ base, rarity: st.rarity, mp: st.mp || 0, items: [step], mpGain: prev ? (st.mp || 0) - (prev.mp || 0) : 0 });
  });
  for (const g of groups) {
    // одинаковый прирост внутри группы («каждая ступень +1 Defense») пишем одной строкой
    const inner = g.items.slice(1).map(x => diffText(x.gain));
    g.each = inner.length && inner.every(t => t && t === inner[0]) ? inner[0] : null;
    g.entry = diffText(g.items[0].gain);
    if (g.entry === g.each) g.entry = ''; // переход такой же, как каждая ступень — не повторяем
  }
  return groups;
}

export function AccFamily({ f, id, open, sellable }) {
  const steps = f.steps?.length ? f.steps
    : [...f.lower, { id, inBag: false }, ...f.higher].map(x => ({ id: x.id, name: x.id, inBag: x.inBag, stats: {} }));
  const groups = familyGroups(steps);
  // видна только группа текущей ступени; младшие и старшие раскрываются кнопками
  const meG = Math.max(0, groups.findIndex(g => g.items.some(x => x.id === id)));
  const [showLow, setShowLow] = useState(false);
  const [showHigh, setShowHigh] = useState(false);
  useEffect(() => { setShowLow(false); setShowHigh(false); }, [id]);
  const lowN = groups.slice(0, meG).reduce((n, g) => n + g.items.length, 0);
  const highN = groups.slice(meG + 1).reduce((n, g) => n + g.items.length, 0);
  // «Soul Campfire Scion Badge» → «Scion»: общие для всех групп слова в начале и в конце не повторяем
  const words = groups.map(g => String(g.base || '').split(' '));
  let pre = 0, suf = 0;
  if (groups.length > 1) {
    while (words.every(w => w.length > pre + 1 && w[pre] === words[0][pre])) pre++;
    while (words.every(w => w.length > pre + suf + 1 && w[w.length - 1 - suf] === words[0][words[0].length - 1 - suf])) suf++;
  }
  const shortName = base => { const w = String(base || '').split(' '); return w.slice(pre, w.length - suf).join(' ') || base; };
  const family = pre || suf ? [...words[0].slice(0, pre), '…', ...words[0].slice(words[0].length - suf)].join(' ') : null;
  const all = groups.flatMap(g => g.items);
  const meIdx = all.findIndex(x => x.id === id);
  const next = all[meIdx + 1];
  const top = all[all.length - 1];
  const tipOf = x => [x.name, x.rarity && `${RARITY_RU[x.rarity] || x.rarity}`, x.mp && `${x.mp} Accessory Power`,
    ...Object.entries(x.stats || {}).map(([k, v]) => `+${fmtStat(v)} ${k}`)].filter(Boolean).join(' · ');
  return (
    <div className="acc-family" data-news="acc-family">
      <div className="acc-fam-top">
        <h4 className="sub-h">Линейка аксессуара</h4>
        {family && <span className="small">{family}</span>}
        <span className="muted small">ступень {meIdx + 1} из {all.length}</span>
      </div>
      {groups.every(g => g.items.length === 1 && !g.items[0].tier) ? (
        // короткая линейка из разных предметов (Talisman → Ring → Artifact): карточки в ряд
        <div className="acc-fam-chain">
          {groups.map((g, gi) => {
            const x = g.items[0], color = RARITY_COLOR[g.rarity] || 'var(--muted)';
            return (
              <button type="button" key={x.id} style={{ '--rar': color }} className={`acc-fam-card${x.id === id ? ' me' : ''}`}
                title={tipOf(x)} onClick={x.id === id ? undefined : () => open(x.id)} aria-current={x.id === id ? 'true' : undefined}>
                <span className="acc-fam-icon"><ItemIcon id={x.id} size={32} />{x.inBag && <span className="acc-fam-have" title="Лежит в Accessory Bag">✓</span>}</span>
                <span className="acc-fam-card-text">
                  <b style={{ color }}>{x.name}</b>
                  <span className="muted tiny">{[RARITY_RU[g.rarity] || g.rarity, x.mp ? `${x.mp} AP` : null].filter(Boolean).join(' · ')}</span>
                  {gi > 0 && (g.mpGain > 0 || g.entry) && <span className="green tiny">{[g.mpGain > 0 && `+${g.mpGain} AP`, g.entry].filter(Boolean).join(', ')}</span>}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
      <>
      {meG > 0 && (
        <button type="button" className="acc-fam-more" aria-expanded={showLow} onClick={() => setShowLow(v => !v)}>
          {showLow ? '▾ Скрыть младшие ступени' : `▴ Младшие ступени (${lowN}): ${groups.slice(0, meG).map(g => shortName(g.base)).join(', ')}`}
        </button>
      )}
      <div className="acc-fam-groups">
        {groups.map((g, gi) => (gi < meG && !showLow) || (gi > meG && !showHigh) ? null : (() => {
          const color = RARITY_COLOR[g.rarity] || 'var(--muted)';
          const gain = [gi > 0 && g.mpGain > 0 && `+${g.mpGain} AP`, gi > 0 && g.entry].filter(Boolean).join(', ');
          return (
            <div key={gi} className="acc-fam-row" style={{ '--rar': color }}>
              <div className="acc-fam-label">
                <b style={{ color }} title={g.base}>{shortName(g.base)}</b>
                <span className="muted tiny">{[RARITY_RU[g.rarity] || g.rarity, g.mp ? `${g.mp} AP` : null].filter(Boolean).join(' · ')}</span>
              </div>
              <div className="acc-fam-right">
                <div className="acc-fam-tiles">
                  {g.items.map(x => (
                    <button type="button" key={x.id} className={`acc-fam-tile${x.id === id ? ' me' : ''}`}
                      title={tipOf(x)} aria-label={tipOf(x)} onClick={x.id === id ? undefined : () => open(x.id)} aria-current={x.id === id ? 'true' : undefined}>
                      <ItemIcon id={x.id} size={22} />
                      <span className="acc-fam-num">{x.tier || x.n}</span>
                      {x.inBag && <span className="acc-fam-have" title="Лежит в Accessory Bag">✓</span>}
                    </button>
                  ))}
                </div>
                {(gain || g.each) && <div className="acc-fam-gain tiny">
                  {gain && <span className="green">{gain}</span>}
                  {gain && g.each && <span className="muted"> · </span>}
                  {g.each && <span className="muted"><span className="green">{g.each}</span> за ступень</span>}
                </div>}
              </div>
            </div>
          );
        })())}
      </div>
      {highN > 0 && (
        <button type="button" className="acc-fam-more" aria-expanded={showHigh} onClick={() => setShowHigh(v => !v)}>
          {showHigh ? '▴ Скрыть старшие ступени' : `▾ Старшие ступени (${highN}): ${groups.slice(meG + 1).map(g => shortName(g.base)).join(', ')}`}
        </button>
      )}
      </>
      )}
      {next ? (
        <div className="acc-fam-next small">
          Следующая ступень: <button type="button" className="link" style={{ color: RARITY_COLOR[next.rarity] }} onClick={() => open(next.id)}>{next.name}</button>
          {(next.mp > (all[meIdx]?.mp || 0) || next.gain.length > 0) && <> — <span className="green">{[next.mp > (all[meIdx]?.mp || 0) && `+${next.mp - all[meIdx].mp} Accessory Power`, diffText(next.gain)].filter(Boolean).join(', ')}</span></>}
          {top && top !== next && <span className="muted"> · до последней ещё {all.length - meIdx - 1}</span>}
        </div>
      ) : <div className="acc-fam-next small green">Это последняя ступень линейки.</div>}
      {!f.active && f.coveredBy && <div className="red small">Этот аксессуар не даёт Accessory Power: в сумке есть старшая версия.{sellable ? ' Его можно продать.' : ''}</div>}
      {f.active && f.duplicates.length > 0 && <div className="gold small">В сумке лежит и младшая версия ({f.duplicates.length} шт.) — она не даёт Accessory Power, её можно продать.</div>}
    </div>
  );
}

// Длинное игровое описание сворачиваем: на первом экране — главное
function LoreBox({ name, lore = [] }) {
  const [all, setAll] = useState(false);
  const LIMIT = 14;
  if (lore.length <= LIMIT + 3 || all) return <McTooltipBox name={name} lore={lore} />;
  return <>
    <McTooltipBox name={name} lore={lore.slice(0, LIMIT)} />
    <button type="button" className="link small lore-more" onClick={() => setAll(true)}>Показать описание целиком (ещё {lore.length - LIMIT} строк)</button>
  </>;
}

// Служебный предмет интерфейса (меню SkyBlock): не вещь, а кнопка в 9-м слоте. Вместо «как улучшить»,
// цены и рецептов — короткая карточка-пасхалка по-русски.
function GuiItemView({ data }) {
  return (
    <div className="item-view gui-item">
      <div className="item-view-head">
        <ItemIcon id={data.id} size={96} />
        <div>
          <h2>{EN ? data.name.replace(/\s*\(Click\)$/, '') : data.gui.nameRu}</h2>
          {!EN && <div className="name-ru">{data.name.replace(/\s*\(Click\)$/, '')}</div>}
          <div className="muted">Кнопка интерфейса · <code>{data.id}</code></div>
          <div className="owned small">✔ Прокачано на 100%</div>
        </div>
      </div>
      <RefsProvider refs={data.gui.refs}>
        <p className="desc-ru"><Rich text={data.gui.textRu} /></p>
      </RefsProvider>
      {data.loreRu?.length > 0 && <McTooltipBox name={`§a${EN ? data.name : data.gui.nameRu}`} lore={data.loreRu} />}
    </div>
  );
}

// Если предмет уже есть, «где взять» и рецепты сворачиваются: главное — как его улучшить
function ObtainSection({ collapsed, children }) {
  if (!collapsed) return children;
  return <details className="obtain-more"><summary className="sub-h">Как получить ещё один</summary>{children}</details>;
}

export function ItemModal({ id, uuid, onClose }) {
  // Стек просмотренных предметов: переходы по ингредиентам можно отменить кнопкой «Назад»
  const [stack, setStack] = useState([id]);
  useEffect(() => setStack([id]), [id]);
  const cur = stack[stack.length - 1];
  const setCur = next => next !== cur && setStack(s => [...s, next]);
  const back = () => setStack(s => s.slice(0, -1));
  // Фокус в карточку при открытии (Tab ходит по её содержимому), при закрытии — обратно, откуда открыли
  const box = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.focus();
    return () => prev?.focus?.();
  }, []);
  // Tab и Shift+Tab ходят по кругу внутри карточки, а не уходят на страницу под ней
  useEffect(() => {
    const f = e => {
      if (e.key !== 'Tab' || !box.current) return;
      const els = [...box.current.querySelectorAll('button, a[href], input, select, textarea, [tabindex="0"]')].filter(el => !el.disabled && el.offsetParent !== null);
      if (!els.length) { e.preventDefault(); box.current.focus(); return; }
      const first = els[0], last = els[els.length - 1];
      const inside = box.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => { const f = e => closeOnEscape(e, box.current, onClose); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal card" role="dialog" aria-modal="true" tabIndex={-1} ref={box} onClick={e => e.stopPropagation()}>
        <div className="modal-tools">
          {stack.length > 1 && <button className="modal-back" onClick={back} aria-label="Назад" title="Назад">←<span className="modal-back-t">{stack.length > 2 ? `Назад (${stack.length - 1})` : 'Назад'}</span></button>}
          <button className="x-btn modal-x" onClick={onClose} aria-label="Закрыть">×</button>
        </div>
        <ItemBoundary key={cur} id={cur}><ItemView id={cur} uuid={stack.length === 1 ? uuid : null} onOpen={setCur} /></ItemBoundary>
      </div>
    </div>
  );
}

// Сбой в карточке не должен ронять весь сайт: показываем ошибку внутри окна, его можно закрыть
class ItemBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('[карточка]', this.props.id, error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="empty" role="alert"><Rich text="Карточку этого предмета не удалось показать. Закрой окно или открой другой предмет." /></div>;
  }
}

const PLACES = {
  inventory: 'инвентарь', armor: 'надето', equipment: 'экипировка', wardrobe: 'гардероб', enderChest: 'эндер-сундук',
  vault: 'личное хранилище', talismans: 'Accessory Bag', quiver: 'колчан', potions: 'Potion Bag', fishingBag: 'Fishing Bag', toolkit: 'Toolkit',
};
// Где этот предмет лежит у игрока: «инвентарь ×1 · рюкзак 3 ×2 · мешки ×120»
export function whereOwned(inv, id) {
  if (!inv || !id) return [];
  const out = [];
  const count = list => (Array.isArray(list) ? list : []).reduce((n, it) => n + (it?.id === id ? it.count || 1 : 0), 0);
  for (const [k, label] of Object.entries(PLACES)) { const n = count(inv[k]); if (n) out.push([label, n]); }
  for (const [k, list] of Object.entries(inv.backpacks || {})) { const n = count(list); if (n) out.push([`рюкзак ${Number(k) + 1}`, n]); }
  if (inv.sacks?.[id]) out.push(['мешки', inv.sacks[id]]);
  return out;
}

// [запрос, предмет для иконки]
const EXAMPLES = [['гиперион', 'HYPERION'], ['терма', 'TERMINATOR'], ['рекомб', 'RECOMBOBULATOR_3000'], ['печенька', 'BOOSTER_COOKIE'], ['зачарованный алмаз', 'ENCHANTED_DIAMOND'], ['питомец дракон', 'DRAGON_EGG'], ['меч', 'ASPECT_OF_THE_END'], ['аксессуары', 'SPEED_TALISMAN'], ['fpb', 'FUMING_POTATO_BOOK']];

// Пустая вики: недавно открытые и примеры запросов, чтобы не гадать, что можно искать
// Пустой результат с подсказкой, что попробовать: отдельные слова запроса и пару примеров
function NotFound({ q, setQ }) {
  const words = q.trim().split(/\s+/).filter(w => w.length >= 3);
  return (
    <Empty>
      Ничего не нашлось по «{q}». Попробуй короче, по-английски или жаргоном игроков.
      <div className="chips" style={{ justifyContent: 'center', marginTop: 10 }}>
        {(words.length > 1 ? words : ['терма', 'аоте', 'fpb']).map(w => <button key={w} className="chip" onClick={() => setQ(w)}>{w}</button>)}
      </div>
    </Empty>
  );
}

function WikiStart({ setQ }) {
  return (
    <div className="wiki-start">
      <div className="chips">{EXAMPLES.map(([e, id]) => <button key={e} className="chip chip-ico" onClick={() => setQ(e)}><ItemIcon id={id} size={22} />{e}</button>)}</div>
      <p className="muted small">Понимает транслит, жаргон и падежи. Искать можно с любой страницы: Ctrl+K.</p>
    </div>
  );
}

// На телефоне не открываем клавиатуру сама: она закрывает полэкрана, а человек мог прийти просто полистать
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const decode = s => { try { return decodeURIComponent(s || ''); } catch { return s || ''; } };

// #/wiki/list/weapon, #/wiki/mob/ID, #/wiki/mobs… — экраны вики; всё остальное после #/wiki/ — поисковый запрос
export default function Wiki({ state }) {
  const { openItem } = useApp();
  // в sub от App только первая часть адреса, поэтому полный путь берём из location (страница перерисовывается на каждую смену адреса)
  const v = parseWikiView(decode(location.hash.replace(/^#\/wiki\/?/, '')));
  if (!v) return <WikiSearch state={state} />;
  const View = { list: WikiSection, mobs: WikiMobs, npcs: WikiNpcs, islands: WikiIslands, mob: WikiMob, npc: WikiNpc, island: WikiIsland }[v.view];
  return <div className="grid"><Card className="span-12"><View key={v.view + (v.id || '')} id={v.id} open={openItem} state={state} /></Card></div>;
}

function WikiSearch({ state }) {
  const { openItem, sub } = useApp();
  const [q, setQ] = useState(() => decode(sub));
  // Запрос живёт в адресе (#/wiki/гиперион): ссылкой можно поделиться, «Назад» возвращает к поиску
  useEffect(() => { const s = decode(sub); if (s !== q) setQ(s); }, [sub]);
  useEffect(() => {
    const t = setTimeout(() => {
      const want = q.trim() ? `#/wiki/${encodeURIComponent(q.trim())}` : '#/wiki';
      if (location.hash !== want) history.replaceState(history.state, '', want);
    }, 400);
    return () => clearTimeout(t);
  }, [q]);
  const [res, setRes] = useState([]);
  // пока идёт поиск, не показываем «Ничего не найдено» — оно мелькало после каждой буквы
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false); // нет связи — это не «ничего не нашлось»
  const [retry, setRetry] = useState(0);
  // Прямая ссылка #/wiki/HYPERION: если в адресе ID предмета и он нашёлся — сразу открываем карточку (один раз)
  const idLink = useRef(/^[A-Z0-9_]+(;\d+)?$/.test(decode(sub)) ? decode(sub) : null);
  useEffect(() => {
    const id = idLink.current;
    if (id && res.some(r => r.id === id)) { idLink.current = null; openItem(id); }
  }, [res]);
  useEffect(() => {
    let alive = true;
    setSearching(q.length >= 2);
    const t = setTimeout(() => (q.length >= 2 ? api(`/search?q=${encodeURIComponent(q)}`).then(r => { if (alive) { setRes(r); setFailed(false); } }).catch(() => { if (alive) { setRes([]); setFailed(true); } }).finally(() => alive && setSearching(false)) : setRes([])), 200);
    return () => { alive = false; clearTimeout(t); };
  }, [q, retry]);
  return (
    <div className="grid">
      <Card className="span-12" title="Вики">
        <input className="search big" autoFocus={!TOUCH} placeholder="Найди предмет по-русски или по-английски: гиперион, терма, аоте, меч, питомец дракон…" value={q} onChange={e => setQ(e.target.value)} />
        <div className="search-results">
          {res.map(r => (
            <div key={r.id} className="search-item" onClick={() => openItem(r.id)}>
              <ItemIcon id={r.id} size={40} />
              <div className="grow"><div style={{ color: RARITY_COLOR[r.rarity] }}>{r.name}</div><div className="muted tiny">{[RARITY_RU[r.rarity], r.type,
                // два предмета с одним названием и редкостью (Rift Necklace) различаем по ID
                res.some(x => x !== r && x.name === r.name && x.rarity === r.rarity) && variantLabel(r.id)].filter(Boolean).join(' · ')}</div>
                {/* цена — своей строкой под названием: справа она сжимала название в узкий столбик */}
                {r.price ? <div className="sr-price"><LivePrice id={r.id} fallback={coins(r.price)} /></div> : null}</div>
            </div>
          ))}
          {q.length >= 2 && !res.length && (searching ? <div className="loader"><div className="spinner" /></div> : failed ? (
            <Empty>Нет связи с сервером, поиск не сработал. <button className="btn ghost" onClick={() => setRetry(x => x + 1)}>Ещё раз</button></Empty>
          ) : <NotFound q={q} setQ={setQ} />)}
          {q.length < 2 && <WikiStart setQ={setQ} />}
          {q.length < 2 && <WikiHome open={openItem} state={state} />}
        </div>
      </Card>
    </div>
  );
}
