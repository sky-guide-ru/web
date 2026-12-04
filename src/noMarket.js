// Профили без рынка (Ironman, Stranded, Bingo): в готовых текстах сервера («Заработок»: описание, шаги, риски)
// убираем предложения с советами купить или продать на Bazaar и аукционе. Режем уже переведённый текст,
// поэтому выражения — на обоих языках. Booster Cookie Ironman покупает на Bazaar, Dark Auction у Ironman есть.

const MARKET = /\b(Bazaar|AH|Auction House|BIN|Sell Instantly|Instant (Buy|Sell)|Buy Order|Sell Offer|bazaar)\b|аукцион|auction|ордер|\b(buy|sell) orders?\b|(^|[^а-яё])лот(ы|ов|ам|ами|а)?(?![а-яё])|\blots?\b|перепрод|resell|флип|\bflip/i;
// Не совет, а место или исключение: «Museum рядом с Bazaar», Booster Cookie
const KEEP = /Booster Cookie|рядом с Bazaar|у Bazaar\b|next to the Bazaar|near the Bazaar/i;
const DARK = /Dark Auction|Darker Auctions/gi;
const SELL = /прода|sell/i;

/** Режим профиля из state.member.mode: true — Bazaar и аукциона нет */
export const isNoMarket = mode => !!mode && mode.market === false;

function markety(sentence, mode) {
  if (KEEP.test(sentence)) return false;
  const s = mode?.darkAuction ? sentence.replace(DARK, '') : sentence;
  return MARKET.test(s);
}

/**
 * Текст без предложений про Bazaar и аукцион. '' — если в тексте только они.
 * @returns {{ text: string, sold: boolean }} sold — убран совет что-то продать (тогда карточка добавит «продавай NPC»)
 */
export function stripMarket(text, mode) {
  if (typeof text !== 'string' || !text) return { text, sold: false };
  const parts = text.split(/(?<=[.!?…])\s+(?=[^\s])/);
  let sold = false;
  const kept = parts.filter(p => {
    if (!markety(p, mode)) return true;
    if (SELL.test(p)) sold = true;
    return false;
  });
  return { text: kept.join(' ').trim(), sold };
}

const SELL_NPC = 'Добычу продавай NPC или оставляй для своих крафтов.';

/** Способ заработка для профиля без рынка: описание, «как посчитано», шаги, риски и стартовый набор без Bazaar и аукциона */
export function noMarketMethod(mt, mode) {
  if (!mt) return mt;
  let sold = false;
  const one = s => { const r = stripMarket(s, mode); sold = sold || r.sold; return r.text; };
  const many = list => (list || []).map(one).filter(Boolean);
  const steps = many(mt.steps);
  const out = {
    ...mt,
    desc: one(mt.desc), detail: mt.detail ? one(mt.detail) || null : mt.detail,
    risks: many(mt.risks),
    kit: (mt.kit || []).map(k => ({ ...k, text: one(k.text) || k.text, note: k.note ? one(k.note) || null : k.note })),
  };
  out.steps = sold && !steps.some(s => SELL.test(s)) ? [...steps, SELL_NPC] : steps;
  return out;
}

/** Ответ /api/market/money для профиля без рынка */
export function noMarketMoney(data, mode) {
  if (!data || !isNoMarket(mode)) return data;
  const fix = list => (list || []).map(mt => noMarketMethod(mt, mode));
  const plan = data.plan ? Object.fromEntries(Object.entries(data.plan).map(([k, v]) => [k, Array.isArray(v) ? fix(v) : v])) : data.plan;
  return { ...data, methods: fix(data.methods), plan };
}
