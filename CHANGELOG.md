# Changelog

- Улучшение бура перенесено из Forge в Mining; сохранены выбор и отметки. Разделены докупка и полный рецепт, уточнены подписи наличия, процента и порядка улучшений. / Moved drill upgrades from Forge to Mining, preserving selection and marks; clarified costs, availability and checklist labels.

## Unreleased

- RU: в редакторе нод у цели появился раздел «Факты справочника» (только владельцу): правка и удаление требований и добавление новых с причиной, источником и датой; правка сразу видна во всех разделах сайта.
- EN: the node editor has a "Catalog facts" section on each goal (owner only): edit or remove requirements and add new ones with a reason, source and check date; the change shows across the site at once.
- RU: страница «Ноды плана» для владельца (`src/pages/PlanGraph.jsx`): холст нод и связей «Что делать», карточка ноды, правки слоем поверх автографа, проверка и предпросмотр маршрута до сохранения, история и откат. Нужен api с `/api/admin/plan-graph`.
- EN: owner-only "Plan nodes" page: node canvas, node card, overlay edits, validation and route preview before saving, history and rollback.
- RU: Меню «Сервер», чат советчика и редактор «Что делать» открываются по правам из ролей, которые владелец выдаёт на `/account`.
- EN: The Server page, advisor chat and the "What to do" editor follow the permissions of roles the owner grants on `/account`.

- RU: Fairy Souls: индивидуальные отметки и подсказки для рыбалки, Catacombs и других источников; общий счётчик отделён от отметок островов.
- EN: Fairy Souls offers individual marks for fishing, Catacombs and other sources; overall progress is distinguished from island marks.

- Pin core v0.2.120 so guest progress and Discord sign-in use the released RU/EN dictionary.

- Guest marks persist per player/profile; Discord sign-in imports marks, favorites and settings and synchronizes devices, with offline retry and RU/EN owner settings.

- Market and Pets work when localStorage is unavailable; a failed page shows RU/EN recovery actions while navigation stays available.

- Profile sections show RU/EN load errors with Retry, retain available content and retry failed requests when the network reconnects.

- Survey invitations wait for visible dialogs to close; Escape dismisses only the upper dialog and preserves an open feedback draft.

- Gear fits a 320 px screen when the player model falls back to an image; equipment slots stay inside the viewport.

- Guide event blocks use an empty list when `mobs` is missing, null, or not an array. Missing event lists also render empty.
