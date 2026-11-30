// Visible dialogs include popovers and native dialogs, but not closed/inert mobile sheets.
export const DIALOGS = '[role="dialog"], [aria-modal="true"], dialog[open]';
export function visibleDialogs() {
  return [...document.querySelectorAll(DIALOGS)].filter(el => {
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(el), r = el.getBoundingClientRect();
    if (style.display === 'none' || style.visibility === 'hidden' || !r.width || !r.height) return false;
    // A sheet that is sliding in starts just below the screen: while it moves it already counts as open.
    if (style.transform !== 'none') return true;
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  });
}
const nativeModal = el => { try { return el.matches('dialog:modal'); } catch { return false; } };
function stackingOrder(el) {
  const out = [];
  for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
    const s = getComputedStyle(node);
    if (s.zIndex !== 'auto') out.unshift(Number(s.zIndex) || 0);
    else if (s.transform !== 'none' || s.filter !== 'none' || s.isolation === 'isolate' || Number(s.opacity) < 1) out.unshift(0);
  }
  return out;
}
export function topDialog() {
  return visibleDialogs().reduce((top, el) => {
    if (!top || nativeModal(el)) return el;
    if (nativeModal(top)) return top;
    if (top.contains(el)) return el;
    if (el.contains(top)) return top;
    const a = stackingOrder(top), b = stackingOrder(el);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if ((a[i] || 0) !== (b[i] || 0)) return (b[i] || 0) > (a[i] || 0) ? el : top;
    }
    return el; // equal stacking level: later DOM sibling paints on top
  }, null);
}
export function closeOnEscape(event, root, close) {
  if (event.key !== 'Escape' || event.defaultPrevented || !root) return false;
  const own = root.matches(DIALOGS) ? root : root.querySelector(DIALOGS);
  if (!own || topDialog() !== own) return false;
  event.preventDefault(); event.stopImmediatePropagation();
  close();
  return true;
}
