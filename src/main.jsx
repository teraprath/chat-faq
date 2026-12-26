import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Overlay from './Overlay.jsx';
import './styles.css';

// ?overlay=<channel> renders the transparent OBS overlay instead of the control page
const channel = new URLSearchParams(window.location.search).get('overlay')?.trim().toLowerCase();

createRoot(document.getElementById('root')).render(channel ? <Overlay channel={channel} /> : <App />);
