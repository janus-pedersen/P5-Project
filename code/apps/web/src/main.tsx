import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/global.css';
import { App } from './App';
import { theme } from './theme';
import { SelectionProvider } from './selection/SelectionProvider';

const root = document.getElementById('root');
if (root) createRoot(root).render(
    <StrictMode><MantineProvider theme={theme} defaultColorScheme="auto"><SelectionProvider><App /></SelectionProvider></MantineProvider></StrictMode>
);
