import { Rich } from '../guides/Rich.jsx';

// Keep existing section content visible on refresh errors, with one explicit recovery action.
export function PartStatus({ part }) {
  if (part.error) return <div className="card warn-card span-12 part-status" role="alert" aria-busy={part.loading}>
    <p><Rich text="Не удалось загрузить данные раздела." /></p>
    <button className="btn" disabled={part.loading} onClick={part.retry}><Rich text="Повторить" /></button>
  </div>;
  if (!part.data && part.loading) return <div className="span-12 muted small part-status" role="status">
    <div className="spinner" /><Rich text="Загрузка…" />
  </div>;
  return null;
}
