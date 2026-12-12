import './styles.css';
import './theme.css';
import './visual.css';
import { createRoot } from 'react-dom/client';
import RoutePlan from './pages/RoutePlan.jsx';
createRoot(document.getElementById('root')).render(<div style={{padding:12}}><RoutePlan /></div>);
