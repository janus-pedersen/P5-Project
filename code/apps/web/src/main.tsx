import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { prewarm, setWorkerUrl } from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import './styles/theme.css';
import './styles/global.css';
import { App } from './App';
import { SignedOutNotice } from './components/SignedOutNotice';
import { TooltipProvider } from './components/ui';
import { FleetDataProvider } from './data/FleetData';
import { registerTileProtocol } from './lib/tileProtocol';

// Vite must emit the worker as an asset; MapLibre's dynamic default URL is not bundled.
setWorkerUrl(mapWorkerUrl);
// Start the map's background workers now, whichever page opens first, so the map is ready the moment it is opened.
prewarm();
registerTileProtocol();

const root = document.getElementById('root');
if (root) createRoot(root).render(
    <StrictMode><TooltipProvider><FleetDataProvider><App /></FleetDataProvider><SignedOutNotice /></TooltipProvider></StrictMode>
);
