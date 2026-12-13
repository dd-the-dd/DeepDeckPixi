import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Dev server for demo/index.html. Card images go through the same
// /api/scryfall-images path the hosts proxy, so WebGL can read them.
export default defineConfig({
    plugins: [vue()],
    root: 'demo',
    server: {
        port: 5180,
        proxy: {
            '/api/scryfall-images': {
                changeOrigin: true,
                rewrite: path => path.replace(/^\/api\/scryfall-images/u, ''),
                target: 'https://cards.scryfall.io',
            },
        },
    },
});
