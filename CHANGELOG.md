# Changelog

## Unreleased

- Market and Pets work when localStorage is unavailable; a failed page shows RU/EN recovery actions while navigation stays available.

- Gear fits a 320 px screen when the player model falls back to an image; equipment slots stay inside the viewport.

- Guide event blocks use an empty list when `mobs` is missing, null, or not an array. Missing event lists also render empty.
