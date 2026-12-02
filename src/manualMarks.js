// Overlay private/browser marks on the public guide, preserving facts confirmed by Hypixel.
export function fairyWithMarks(fairy, marks) {
  const all = fairy.collected >= fairy.max && fairy.max > 0;
  const islands = fairy.islands.map(island => {
    const souls = island.souls.map(soul => ({ ...soul, marked: !!marks[soul.id], status: all || marks[soul.id] ? 'found' : 'unknown' }));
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
export function riftWithMarks(rift, marks, foundCodes = []) {
  const normalize = value => String(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const codes = new Set(foundCodes.map(normalize));
  const list = rift.souls.list.map(soul => {
    const apiFound = (soul.api || []).some(code => codes.has(normalize(code)));
    const marked = Object.hasOwn(marks, soul.id);
    const status = apiFound || marks[soul.id] === true ? 'found' : marks[soul.id] === false ? 'missing' : !soul.marked ? soul.status : 'missing';
    return { ...soul, status, marked };
  });
  const confirmed = list.filter(s => s.status === 'found').length;
  return { ...rift, souls: { ...rift.souls, list, confirmed, found: Math.max(foundCodes.length, confirmed) },
    areas: rift.areas.map(area => ({ ...area, souls: { ...area.souls, found: list.filter(s => s.area === area.id && s.status === 'found').length } })) };
}
