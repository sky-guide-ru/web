// Автоперевод страницы (Google Translate и др.) подменяет текстовые узлы, и React падает на insertBefore/removeChild.
// Если узел уже не дочерний — не бросаем ошибку: пропускаем операцию и один раз пишем в консоль.
export function installDomGuard(NodeCls = globalThis.Node) {
  const proto = NodeCls?.prototype;
  if (!proto || proto.__sbDomGuard) return false;
  let warned = false;
  const warn = (op) => { if (!warned) { warned = true; console.warn('[dom-guard] пропущена операция ' + op + ': узел подменён (автоперевод страницы)'); } };
  const removeChild = proto.removeChild;
  proto.removeChild = function (child) {
    if (child && child.parentNode !== this) { warn('removeChild'); return child; }
    return removeChild.call(this, child);
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function (node, ref) {
    if (ref && ref.parentNode !== this) { warn('insertBefore'); return node; }
    return insertBefore.call(this, node, ref);
  };
  proto.__sbDomGuard = true;
  return true;
}
