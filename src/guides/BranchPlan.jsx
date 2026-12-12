// Блок «Что делать» в гайде: срез общего маршрута (граф справочника) по ветке гайда — те же шаги, что на странице «Маршрут»
import { Card } from '../components/ui.jsx';
import { useApi } from '../api.js';
import { Step, Progress } from '../pages/RoutePlan.jsx';

// гайд → ветка графа; гайды без записи (или без шага в ветке) остаются со своим списком «Что делать дальше»
export const GUIDE_BRANCH = {
  alchemy: 'alchemy', combat: 'combat', dragons: 'dragons', dungeons: 'dungeons', enchanting: 'enchanting', essence: 'essence', farming: 'farming', garden: 'farming',
  fishing: 'fishing', foraging: 'foraging', hunting: 'hunting', kuudra: 'kuudra', mining: 'mining', rift: 'rift', taming: 'taming', bestiary: 'bestiary', museum: 'museum', minions: 'minions',
};
const title = t => t?.ru || t?.en || '';

/** Возвращает null, пока нет данных или в ветке ничего нет, — тогда гайд показывает свой блок */
export function useBranchPlan(guideId) {
  const branch = GUIDE_BRANCH[guideId];
  const { data } = useApi(branch ? `/plan-view/branch/${branch}` : null);
  return data && (data.step || data.next?.length) ? data : null;
}

export function BranchPlan({ data }) {
  return (
    <Card title="Что делать дальше" className="guide-next">
      <div className="rp">
      {data.step && <ol className="rp-list"><Step s={data.step} first /></ol>}
      {data.next?.length > 0 && (
        <ul className="rp-next">
          {data.next.map(g => (
            <li key={g.blocker.id} className="rp-gate">
              <div className="rp-gate-head"><span className="rp-branch">сначала</span><b>{title(g.blocker.title)}</b><Progress have={g.blocker.have} need={g.blocker.need} /></div>
              <div className="rp-opens"><span className="muted small">откроет:</span> {g.unlocks.map(u => <span key={u.id} className="rp-chip">{title(u.title)}</span>)}</div>
            </li>
          ))}
        </ul>
      )}
      </div>
    </Card>
  );
}
