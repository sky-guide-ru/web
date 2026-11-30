# Collectibles and optional event mobs

The only `mobs.map` in current web source is in `EventsBlock` in
`src/guides/blocks/Blocks.jsx`. The shared guide renderer is bundled into
`Collectibles-*.js`, so that asset name does not identify the failing guide.

The guest `/api/guides/collectibles` response checked on 2026-11-30 contains
`collect.fairy`, `collect.enigma`, `collect.abiphone`, and `collect.harp`.
There is no `mobs` field in this guide's contract (`core/src/guides/collectibles.js`).
Fishing event lists are produced separately by `core/src/guides/fishing-view.js`;
each currently supplies a `mobs` array, which may be empty when creatures are unavailable.

Both main and the published `Collectibles-vHg0yZ2f.js` checked that day already
have `e.mobs?.length > 0` before `e.mobs.map`. Missing `mobs` alone does not reproduce
the reported exception in that version. The exact historical failing asset,
stack and payload are not available, so a stale client or different response is
an unverified possibility, not an established cause.

The renderer now accepts only arrays, using `[]` for missing, null or malformed
`mobs` and event lists. The regression test renders the real JSX block with these
payloads and with a populated list; it isolates only app context and visual helpers.
