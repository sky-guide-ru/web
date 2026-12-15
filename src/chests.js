// Сундуки наград боссов Catacombs: чистые функции для таблицы в «Как получить» (ObtainGuide → ChestTable). Без текстов.
/** Цена открытия: unknown — вики не указала (null), free — подтверждённый ноль, paid — монеты */
export const chestCostKind = coins => (coins == null ? 'unknown' : coins === 0 ? 'free' : 'paid');
/** Сундуки по убыванию базового шанса; первый — выделяемый («наибольший базовый шанс») */
export const sortChests = chests => [...(chests || [])].sort((a, b) => (b.chance || 0) - (a.chance || 0));
/** Название сундука для иконки: «Obsidian Chest» → «Obsidian» */
export const chestKey = name => String(name || '').replace(/ Chest$/i, '');
/** Даты происхождения: выгрузка, сверка с вики, пересборка справочника — всегда раздельно; пересборка сверкой не считается */
export const provDates = p => ({ exported: p?.dataAt || null, verified: p?.verifiedAt || null, built: p?.builtAt || null });
