import { Component } from 'react';
import { Rich } from '../guides/Rich.jsx';

export class PageBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey };
  static getDerivedStateFromError(error) { return { error }; }
  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }
  render() {
    if (!this.state.error) return this.props.children;
    return <section className="card warn-card page-error" role="alert">
      <h2><Rich text="Не удалось открыть раздел." /></h2>
      <p><Rich text="Можно повторить попытку или перейти в другой раздел." /></p>
      <button className="btn" onClick={() => this.setState({ error: null })}><Rich text="Повторить" /></button>
      {' '}<a className="btn ghost" href="#/overview"><Rich text="К обзору" /></a>
    </section>;
  }
}
