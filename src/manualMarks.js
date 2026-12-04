// Overlay private/browser marks on the public guide, preserving facts confirmed by Hypixel.
export function fairyWithMarks(fairy, marks) {
  const all = fairy.collected >= fairy.max && fairy.max > 0;
  const islands = (fairy.islands || []).map(island => {
    const souls = (island.souls || []).map(soul => ({ ...soul, marked: !!marks[soul.id], status: all || marks[soul.id] ? 'found' : 'unknown' }));
    return { ...island, souls, found: souls.filter(s => s.status === 'found').length };
  });
  const otherSources = (fairy.otherSources || []).map(source => {
    const souls = (source.souls || []).map(soul => ({ ...soul, marked: !!marks[soul.id], status: all || marks[soul.id] ? 'found' : 'unknown' }));
    return { ...source, souls, found: souls.filter(soul => soul.status === 'found').length };
  });
  const otherMarked = otherSources.reduce((n, source) => n + source.souls.filter(soul => soul.marked).length, 0);
  const otherFound = otherSources.reduce((n, source) => n + source.found, 0);
  const marked = islands.reduce((total, island) => total + island.souls.filter(s => s.marked).length, 0) + otherMarked;
  return { ...fairy, islands, otherSources, otherMarked, otherFound, marked, unmarkedFound: all ? 0 : Math.max(0, fairy.collected - marked) };
}
// Гайд «Рифт» отдаёт души списком (rift.souls — массив, зоны — rift.areas[].souls {found, maybe, total}).
// Старый вид { souls: { list } } тоже понимаем. Любое поле может отсутствовать — тогда считаем его пустым.
export function riftWithMarks(rift, marks, foundCodes = []) {
  const normalize = value => String(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const own = marks && typeof marks === 'object' ? marks : {};
  const codesList = Array.isArray(foundCodes) ? foundCodes : [];
  const codes = new Set(codesList.map(normalize));
  const wrapped = !!rift?.souls && !Array.isArray(rift.souls);
  const source = (wrapped ? rift.souls.list : rift?.souls) || [];
  const list = (Array.isArray(source) ? source : []).map(soul => {
    const apiFound = (Array.isArray(soul.api) ? soul.api : []).some(code => codes.has(normalize(code)));
    const marked = Object.hasOwn(own, soul.id);
    const status = apiFound || own[soul.id] === true ? 'found' : own[soul.id] === false || soul.marked ? 'missing' : soul.status;
    return { ...soul, status, marked };
  });
  const confirmed = list.filter(s => s.status === 'found').length;
  const found = Math.max(Number(rift?.found) || 0, codesList.length, confirmed);
  const areas = (Array.isArray(rift?.areas) ? rift.areas : []).map(area => {
    const here = list.filter(s => s.area === area.id);
    const souls = { ...(area.souls || {}), total: area.souls?.total ?? here.length };
    if (here.length) Object.assign(souls, { found: here.filter(s => s.status === 'found').length, maybe: here.filter(s => s.status === 'maybe').length });
    return { ...area, souls: { found: 0, maybe: 0, ...souls } };
  });
  const souls = wrapped ? { ...rift.souls, list, confirmed, found } : list;
  return {
    ...rift, souls, areas, found, confirmed, total: rift?.total ?? list.length,
    charms: Array.isArray(rift?.charms) ? rift.charms : [], eyes: Array.isArray(rift?.eyes) ? rift.eyes : [],
    cats: rift?.cats ?? 0, motes: rift?.motes ?? 0, vamp: rift?.vamp || { level: 0, max: 5 },
  };
}
