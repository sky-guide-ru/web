// Место в Accessory Bag для плана покупок («Аксессуары»): сначала свободные слоты, дальше — пары слотов у Jacobus.
// За пятую покупку Jacobus дарит Jacobus Register, поэтому цена подарка — все покупки, что до неё остались. Числа считает сервер (acc.slots).

const NONE = { pay: 0, slot: 0, slots: 0 };

/**
 * @param {{ free?: number, pairs?: number[] } | null} room  free — сколько новых аксессуаров влезет без покупок у Jacobus, pairs — цены его следующих покупок (по 2 слота)
 * @param {number} toGift  сколько покупок осталось до Jacobus Register; 0 — уже подарен или его нет в плане
 * @returns {{ ask: (step: object) => { pay: number, slot: number, slots: number }, take: (step: object) => void }}
 *   ask — что отдать Jacobus вместе с этим шагом: pay — монеты, slots — сколько слотов они дают, slot — цена одного места для «за 1 AP»;
 *   take — шаг взят в план, место занято
 */
export function bagMeter(room, toGift = 0) {
  const pairs = room?.pairs || [];
  let free = room?.pairs ? room.free : Infinity, half = 0, at = 0; // half — цена второй половины пары, уже оплаченной прошлым шагом
  const price = i => (pairs.length ? pairs[Math.min(i, pairs.length - 1)] : 0);
  const left = s => (s.buys ? Math.max(0, toGift - at) : 0);
  const ask = s => {
    if (s.kind !== 'buy') return NONE;
    const n = left(s);
    if (n) return { pay: pairs.slice(at, at + n).reduce((sum, x) => sum + x, 0), slot: 0, slots: 2 * n };
    if (free > 0) return NONE;
    if (half) return { pay: 0, slot: half, slots: 0 };
    const p = price(at);
    return p ? { pay: p, slot: p / 2, slots: 2 } : NONE;
  };
  const take = s => {
    if (s.kind !== 'buy') return;
    const n = left(s);
    if (n) { at += n; free += 2 * n - 1; return; } // сам подарок тоже занимает место
    if (free > 0) free--;
    else if (half) half = 0;
    else { half = price(at) / 2; at++; }
  };
  return { ask, take };
}
