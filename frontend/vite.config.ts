import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    const isGitHubPages = process.env.GITHUB_PAGES === 'true';
    
    return {
      base: isGitHubPages ? '/ParticleLifeSim-v1/' : '/',
      define: {
        'process.env.API_KEY' : JSON.stringify('api-key-this-is-not-used-can-be-ignored!'),
      },
      server: {
        proxy: {
          '/api-proxy': 'http://localhost:8080',
          '/ws-proxy': {target: 'ws://localhost:8080', ws: true},
        },
      },
      build: {
        outDir: 'dist',
        sourcemap: false,
      },
      plugins: react(),
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
