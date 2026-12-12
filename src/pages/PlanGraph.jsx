// Редактор нод «Что делать» (только владельцу). Сам редактор — отдельная страница public/plan-editor/index.html
// (холст, карточка цели, проверка, история), здесь она открывается на весь экран. Данные и проверки — у api (/api/admin/plan-graph).
import './PlanGraph.css';

export default function PlanGraph() {
  return <iframe className="pg-frame" src="/plan-editor/index.html" title="Редактор нод «Что делать»" />;
}
