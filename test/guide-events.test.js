import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Render the real JSX block; isolate app context and visual dependencies from the browser shell.
test('guide events render missing or malformed mobs as an empty list', async () => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)), configFile: false,
    server: { middlewareMode: true },
    oxc: { jsx: { runtime: 'automatic' } },
    plugins: [{
      name: 'event-render-dependencies', enforce: 'pre',
      resolveId(source, importer) {
        if (importer?.endsWith('/guides/blocks/Blocks.jsx') && source !== 'react' && !source.startsWith('react/')) return '\0event-stub';
      },
      load(id) {
        if (id === '\0event-stub') return `
          export const useApp = () => ({ openItem() {} });
          export const Rich = ({text}) => text;
          export const Badge = ({children}) => children;
          export const ItemIcon = () => null, Slot = () => null;
          export const coins = String, num = String, RARITY_COLOR = {};
          export default () => null;
        `;
      },
    }],
  });
  try {
    const { EventsBlock } = await server.ssrLoadModule('/src/guides/blocks/Blocks.jsx');
    const render = d => renderToStaticMarkup(createElement(EventsBlock, { d }));
    for (const mobs of [undefined, null, {}, 'missing', { length: 1 }]) {
      const html = render({ items: [{ key: 'event', name: 'Festival', mobs }] });
      assert.match(html, /Festival/);
      assert.doesNotMatch(html, /gb-ev-mobs/);
    }
    for (const items of [undefined, null, {}, [null]]) assert.doesNotMatch(render({ items }), /gb-ev-head/);
    const html = render({ items: [{ key: 'event', name: 'Festival', mobs: [{ name: 'Shark', ok: true, lvl: 5 }] }] });
    assert.match(html, /gb-ev-mobs/);
    assert.match(html, /Shark/);
    assert.match(html, /Fishing 5/);
  } finally { await server.close(); }
});
