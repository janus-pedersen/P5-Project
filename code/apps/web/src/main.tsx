import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import { setWorkerUrl } from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import './styles/global.css';
import { App } from './App';
import { theme } from './theme';
import { FleetDataProvider } from './data/FleetData';
import { registerTileProtocol } from './lib/tileProtocol';

// Vite must emit the worker as an asset; MapLibre's dynamic default URL is not bundled.
setWorkerUrl(mapWorkerUrl);
registerTileProtocol();

const root = document.getElementById('root');
if (root) createRoot(root).render(
    <StrictMode><MantineProvider theme={theme} defaultColorScheme="auto"><FleetDataProvider><App /></FleetDataProvider></MantineProvider></StrictMode>
);
