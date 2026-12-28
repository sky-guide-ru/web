# Changelog

- core 0.5.145. Правила Hypixel: «в сети» и остров убраны с «Обзора» и из «Рейтинга», в событиях шахт нет отметки «ты здесь»; «Живая лента» и графики показываются только у профилей с историей (`state.tracked`); возврат на вкладку берёт данные с сервера без нового запроса в Hypixel (без `X-SB-Open`). / core 0.5.145. Hypixel rules: online status and island removed from Overview and the Leaderboard, mining events lose the "you are here" mark; the live feed and charts show only for profiles with history (`state.tracked`); returning to the tab reads server data without a new Hypixel request (no `X-SB-Open`).
- core 0.5.144. «Заработок»: блок ручного ввода называется «Мои замеры», метки «по твоим замерам» (было «сессии»); записи игроков не тронуты. / core 0.5.144. Money: the manual input block is now "My records", labels say "from your records"; players' saved entries are kept.
- core 0.5.143. «Что делать»: у шага метки «сделать самому» и «бесплатно», картинка и имя брони Kuudra — своего класса; вики «Где взять»: деревья рубят, трупы открывают, подарки дарят; гайд Fishing — одна карточка брони на всю ширину; свитки телепортов: отметка Crystal Nucleus переезжает сама. / core 0.5.143. "What to do": "make it yourself" and "free" labels on steps, Kuudra armor picture and name follow the player's class; wiki "Where to get": trees are chopped, corpses opened, gifts given; Fishing guide shows one full-width armor card; travel scrolls: the Crystal Nucleus mark moves by itself.
- core 0.5.142. «Аксессуары»: план покупок с местом в Accessory Bag (`bagMeter.js`), вещи из рюкзаков первыми, условия продавцов и крафт; Magic Find — пять советов и цена баффов; «Обзор» и «Что делать»: подпись про бонусы боя по новому расчёту. / core 0.5.142. Accessories: the purchase plan counts Accessory Bag slots (`bagMeter.js`), items from backpacks come first, seller conditions and crafting; Magic Find shows five tips and buff prices; Overview and the plan: the note about fight bonuses follows the new calculation.
- core 0.5.137 (переводы): «Дешевле всего сейчас» — «докупить на …», путь Kat, «Как получить» на Stranded. / core 0.5.137 (translations): «Cheapest now» — «buy the rest for …», Kat path, Stranded «How to get».
- «Как получить», сводка «Дешевле всего сейчас»: когда способ выбран с учётом своих запасов, показывается «докупить на …» — та же сумма, по которой core выбирает способ (`cheapest.left`, core 0.5.137), а не полная цена пути, которая бывала больше аукциона. Без `left` — как раньше. / How to get: the «Cheapest right now» summary shows what is left to buy when own storage counts, the same amount core picks by.
- core 0.5.136 (переводы): советы по оружию и броне для Dungeons, превращение вещей у Malik, первая броня новичка, новости на английском. / core 0.5.136 (translations): Dungeons weapon and armor advice, dungeonizing at Malik, first armor, news.
- core 0.5.133. Skills → Dungeons, «Сундуки: открывать или нет»: доход за заход считается по одному самому выгодному сундуку (лут видно до оплаты), рядом — какой сундук приносит больше всего и ради каких вещей; на телефоне столбец с вещами скрыт, как и раньше. / core 0.5.133. Skills → Dungeons chest table: income per run counts the one best chest, next to the chest that earns the most and what for.
- core 0.5.130 (переводы). Множественные числа, проценты и цены в английской версии по `LOCALE`, «тыс..» во флипах и Bank, Сравнение: «Master Mode ещё не пройден», «впереди по…» только от двух игроков. / Plurals, English number format, Compare labels.
- Учёт подвисаний (по списку, одобренному владельцем 24.12.2026): к разделу добавлены вкладка (`telemetrySection.js` `subsectionOf` — только постоянные вкладки и id гайдов), что было перед подвисанием (`telemetryJank.js`: открытие сайта, переход, нажатие, ответ сервера — по времени, без того, на что нажали), длительность, мощность устройства словом (`devicePower.js`, тот же порог «слабого», что у облегчённого режима), версия сайта и облегчённый режим. «Не отслеживать» по-прежнему выключает учёт. «Сервер» → отдельная карточка «Подвисания» по устройствам. / Jank telemetry: tab, cause, duration, device power class, site version, lite mode; Server page has a dedicated jank card.
- Телефон: страница не перерисовывается на одни события цен — «Шаги» плана и большие гайды не замирают раз в минуту (замер на слабом телефоне: в покое 0 задач дольше 0,1 с против 2–9). Разделы, которые читают время цен, помечены `prices: true` в `PAGES` (сторож `test/price-pages.test.js`); `Rich` в `memo`. / Phone: price-only updates no longer re-render the whole page; price pages are flagged `prices: true`.
- «Сервер» → «Подвисания»: под строками «Компьютер» и «Телефон» — разделы этого устройства (общий список — только у дней до 24.12.2026). / Server page: jank sections are listed per device.
- core 0.5.126: «Заработок» — выключенные перки HotM не считаются, учтены бонусы вещей с условием.
- core 0.5.124: «Заработок» — холод Glacite Tunnels по Cold Resistance игрока.
- core 0.5.123: «Заработок» — Pests, добыча и темп Dungeons по условиям игрока.
- core 0.5.120. «Заработок» → «Культуры»: убраны столбец «Было» и плитка «Было в расчёте», подсказка называет участки и бонус комплекта.
- core 0.5.119. «Заработок»: своё число нор Diana — до 600, подсказка говорит, по какому темпу считается доход без него.
- core 0.5.118. Вики и гайды: Magic Find прибавляется ко всему дропу моба, а не только к редкому, кроме предметов, на которые он не действует; на боссах Slayer считаются уровни своего Slayer, Pathfinder — +20 и +40 на боссах Slayer. / core 0.5.118. Wiki and guides: Magic Find raises all mob drops except those it does not affect; own Slayer levels count on Slayer bosses, Pathfinder is +20, or +40 on Slayer bosses.
- core 0.5.115. Карточка профиля: зависшая картинка (значок, голова, шрифт) больше не держит карточку — через 4 секунды она рисуется без неё, кнопки включаются. / core 0.5.115. Share card no longer waits forever for a stuck image.
- core 0.5.114. График цен: на панели период, вид, покупка/продажа и меню «Ещё»; индикаторы, рисование, магнит и шкала — в режиме «Для опытных» (кто уже пользовался, у того включён). Настройки графика больше не затираются между Bazaar и Auction House и до прихода данных аккаунта. Запасной полный экран на iPhone закрывает всё окно. «Рекорды»: смерти и посещённые зоны — отдельные плитки, иконка у «Trapper: шкур». / core 0.5.114. Simpler price chart toolbar, indicators and drawing behind “Advanced”; chart settings no longer overwritten between Bazaar and Auction House; iPhone full screen fixed; deaths and visited zones are separate tiles.
- core 0.5.112. Коллекции: если тир открыт, а собранного не видно, вместо «0» показан порог следующего тира; «Special Zealot» на плитке драконов без перевода. / core 0.5.112: an unlocked collection tier with no visible amount shows the next threshold instead of 0; “Special Zealot” stays untranslated.
- core 0.5.95. Hypixel — только по действию человека: на странице «Ключ Hypixel» нет переключателя автоопроса; «Сравнение» перечитывает игроков раз в 90 с только из того, что есть на сервере (Hypixel — при открытии), игрок, которого сервер забыл, остаётся на экране как был; тихие перечитывания страницы не сбрасывают профиль на экране, повтор после сбоя/запуска сервера остаётся «открытием». / core 0.5.95: Hypixel only on a person's action; auto-poll switch removed, compare refresh is cache-only.

- Учёт подвисаний и посещений: заход по обычному адресу (/guides/…, /item/…, /news) записывается в свой раздел, а не в «Обзор». / Jank and visit stats: path URLs (/guides/…, /item/…, /news) count for their own section, not Overview.
- core 0.5.91: советы по чарам инструментов (Turbo своей культуры, полный набор, Endcap). / core 0.5.91: tool enchant advice (own-crop Turbo, full sets, Endcaps).
- core 0.5.90. Снайп аукциона убран: в «Заработке» нет вкладки «Дешёвые лоты AH» (старый адрес #/money/snipes открывает «Методы»), из «Твоих вещей» убрана ссылка на неё; на «Рынке» → Auction House нет кнопки «Скопировать /viewauction самого дешёвого лота», цена лота осталась. / core 0.5.90. Auction sniping removed: no «Cheap AH listings» tab in Money, the link from «Your items» is gone.
- core 0.5.87. Открытого API для сторонних больше нет: из подвала убрана ссылка «API и правила», со страницы «Сервер» — карточка расхода ключей API. / core 0.5.87: no public API for third parties; footer API link and the API keys card on the server page removed.
- core 0.5.86: перевод новости «Музей засчитывает сданные сеты». / core 0.5.86: translation of the museum sets fix news.
- core 0.5.85: перевод новости «„Состояние“ без случайных скачков». / core 0.5.85: translation of the networth-spike fix news.
- Улучшение бура перенесено из Forge в Mining; сохранены выбор и отметки. Разделены докупка и полный рецепт, уточнены подписи наличия, процента и порядка улучшений. / Moved drill upgrades from Forge to Mining, preserving selection and marks; clarified costs, availability and checklist labels.

## Unreleased

- Поиск: поисковый робот видит свой текст и на разделах «События», «Новости», «Рейтинг» и на главной, а не общий экран ввода ника. / Search: crawlers see each section's own text on Events, News, Leaderboard and the home page instead of the shared nickname screen.

- RU: Подсказки сохраняют полное название предмета, даже если внутри него встречается отдельный термин страницы. / EN: Tooltips keep the full item name together even when it contains a page-specific term.
- RU: «Сервер» → «Скорость за сутки»: строка «Запуск (первые 3 мин)» (запросы после перезапуска api, не входят в «Сейчас» и тревогу) и пояснение, что тревога считает время сайта без ожидания ИИ. Нужен api с `window.startup`. / EN: Server → Speed: startup row and a note on what the alert counts.
- RU: «Сервер» → «Скорость за сутки»: таблица адресов читается без горизонтальной прокрутки — короткие заголовки, разбивка времени второй строкой под адресом (крупная доля первой, в том числе «ответ модели ИИ»), на телефоне строка — карточка с числами сеткой. / EN: Server → Speed per day: address table fits without horizontal scroll; time breakdown under the address, AI share included; cards on phones.
- RU: «Рынок» → Auction House → «Мои лоты»: длинный список своих лотов на ПК листается внутри левой колонки и больше не налезает на подвал сайта (`.mk-side .myah` в `chart.css`). / EN: long "My auctions" list on desktop scrolls inside the left column instead of overlapping the footer.
- RU: раздел владельца «Ключ ИИ» (`pages/AiKey.jsx`, плитка на «Сервере» рядом с «Ключом Hypixel»): адрес, модель и ключ любого поставщика с API как у OpenAI для пересказов «Новостей Hypixel», статус связи на плитке и странице (на связи / нет модели / ключ не принят / не отвечает), «Проверить связь», итог последнего пересказа. Нужен api с `/api/admin/ai-key`.
- RU: раздел «Новости и патчи»: в меню сразу под «Прогрессом», на телефоне — колокольчик в шапке; первой открывается вкладка «Патчноуты SkyBlock» с фильтрами по ярлыку (В игре, Тест на Alpha, Магазин и акции, Анонс); у патчей и обновлений сайта свои счётчики непрочитанного и своё окошко «Что нового». Страница владельца показывает ожидание повтора черновика. Нужны core 0.5.81 и api с `hypixel` в `/api/news/latest`.
- EN: "News & patches": right under Progress in the menu, a bell in the phone header; SkyBlock patch notes open first with label filters; separate unread counters and pop-ups for patches and site updates.
- ObtainGuide: таблица сундуков боссов Catacombs (`ChestTable`): колонки «Сундук», «Цена», «Базовый шанс», «С макс. бонусами», сундук с наибольшим базовым шансом выделен, пояснение и источник в раскрывающемся блоке. Появится вместе с core 0.5.75 (`m.chests`). Неизвестная цена — «нет данных» (бесплатно только при подтверждённом нуле); даты выгрузки, сверки с вики и пересборки справочника раздельно; иконка, не загрузившаяся с сервера текстур, скрывается без битой картинки.
- RU: в редакторе нод у цели появился раздел «Факты справочника» (только владельцу): правка и удаление требований и добавление новых с причиной, источником и датой; правка сразу видна во всех разделах сайта.
- EN: the node editor has a "Catalog facts" section on each goal (owner only): edit or remove requirements and add new ones with a reason, source and check date; the change shows across the site at once.
- RU: страница «Ноды плана» для владельца (`src/pages/PlanGraph.jsx`): холст нод и связей «Что делать», карточка ноды, правки слоем поверх автографа, проверка и предпросмотр маршрута до сохранения, история и откат. Нужен api с `/api/admin/plan-graph`.
- EN: owner-only "Plan nodes" page: node canvas, node card, overlay edits, validation and route preview before saving, history and rollback.
- RU: Меню «Сервер», чат советчика и редактор «Что делать» открываются по правам из ролей, которые владелец выдаёт на `/account`.
- EN: The Server page, advisor chat and the "What to do" editor follow the permissions of roles the owner grants on `/account`.
- Поиск: поисковый робот видит текст гайда или карточки предмета и её заголовок, а не экран «Сервер не отвечает» (без данных сайт оставляет готовый текст от сервера). / Search: crawlers see the guide or item text and its own title instead of the “server is not responding” screen.

- RU: «Что делать»: вкладка «Путь» — выбор одного направления и дорожки шагов по веткам (на телефоне ветки переключаются кнопками); прежний план остался на вкладке «Шаги».
- EN: “What to do”: new “Path” tab — pick one direction and follow step lanes per branch (on phones branches switch with buttons); the previous plan stays under “Steps”.

- Слежение за Hypixel на страницах «Новости Hypixel» и «Справочник»: что затронул пост, правки на проверке, кто пишет пересказ (ключ или Claude по расписанию); core v0.5.58. / Hypixel watch on the Hypixel News and Catalog pages: what a post touches, edits under review, who writes retells; core v0.5.58.

- RU: «Сервер» → «Почта, Discord и тревоги»: видны 10 последних тревог и сводка «сколько ушло письмом и в Discord», остальное по кнопке «Показать все»; список условий тревог свёрнут.
- EN: Server → mail, Discord and alerts shows the last 10 alerts with a sent-by-mail/Discord summary; the rest is behind "Show all", and the alert conditions are collapsed.


- RU: Fairy Souls: индивидуальные отметки и подсказки для рыбалки, Catacombs и других источников; общий счётчик отделён от отметок островов.
- EN: Fairy Souls offers individual marks for fishing, Catacombs and other sources; overall progress is distinguished from island marks.

- Pin core v0.2.120 so guest progress and Discord sign-in use the released RU/EN dictionary.

- Guest marks persist per player/profile; Discord sign-in imports marks, favorites and settings and synchronizes devices, with offline retry and RU/EN owner settings.

- Market and Pets work when localStorage is unavailable; a failed page shows RU/EN recovery actions while navigation stays available.

- Profile sections show RU/EN load errors with Retry, retain available content and retry failed requests when the network reconnects.

- Survey invitations wait for visible dialogs to close; Escape dismisses only the upper dialog and preserves an open feedback draft.

- Gear fits a 320 px screen when the player model falls back to an image; equipment slots stay inside the viewport.

- Guide event blocks use an empty list when `mobs` is missing, null, or not an array. Missing event lists also render empty.
