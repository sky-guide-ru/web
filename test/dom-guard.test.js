import test from 'node:test';
import assert from 'node:assert/strict';
import { installDomGuard } from '../src/domGuard.js';

function FakeNode() { this.parentNode = null; this.kids = []; }
FakeNode.prototype.removeChild = function (c) { if (c.parentNode !== this) throw new Error('NotFoundError'); this.kids = this.kids.filter(k => k !== c); c.parentNode = null; return c; };
FakeNode.prototype.insertBefore = function (n, ref) { if (ref && ref.parentNode !== this) throw new Error('NotFoundError'); n.parentNode = this; this.kids.push(n); return n; };

test('защита от автоперевода: чужой узел не роняет removeChild/insertBefore', () => {
  assert.equal(installDomGuard(FakeNode), true);
  assert.equal(installDomGuard(FakeNode), false);
  const a = new FakeNode(), b = new FakeNode(), stray = new FakeNode();
  b.insertBefore(stray, null);
  assert.doesNotThrow(() => a.removeChild(stray));
  assert.doesNotThrow(() => a.insertBefore(new FakeNode(), stray));
  const ok = new FakeNode();
  a.insertBefore(ok, null);
  a.removeChild(ok);
  assert.equal(a.kids.length, 0);
});
