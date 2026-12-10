import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';

// https://vite.dev/config/
export default defineConfig({
    // Tool icons are imported as `~icons/iconoven/<name>` and compiled to React components at build time.
    plugins: [react(), tailwindcss(), cloudflare(), Icons({ compiler: 'jsx', jsx: 'react' })],
    // Keep MapLibre's relative worker URL outside Vite's optimized-dependency cache.
    optimizeDeps: { exclude: ['maplibre-gl'] }
});
