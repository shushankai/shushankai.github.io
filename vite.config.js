import { resolve } from 'path';
import { defineConfig } from 'vite';

/**
 * Dev-serve only: widen each page's CSP meta tag so the Impeccable live picker
 * (http://localhost:8400) can load. Never runs for `vite build`, so dist/ keeps
 * the strict policy. Delete this plugin to revert.
 */
const impeccableLiveCsp = {
  name: 'impeccable-live-csp',
  apply: 'serve',
  transformIndexHtml(html) {
    return html
      .replace("script-src 'self'", "script-src 'self' http://localhost:8400")
      .replace("connect-src 'self'", "connect-src 'self' http://localhost:8400");
  },
};

export default defineConfig({
  plugins: [impeccableLiveCsp],
  resolve: {
    alias: {
      'lucide': resolve(__dirname, 'node_modules/lucide/dist/esm/lucide/src/lucide.js'),
    },
  },
  build: {
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        blog: resolve(__dirname, 'blog/index.html'),
        blogPost: resolve(__dirname, 'blog/post.html'),
        tutorials: resolve(__dirname, 'tutorials/index.html'),
        tutorialView: resolve(__dirname, 'tutorials/view.html'),
        projects: resolve(__dirname, 'projects/index.html'),
        about: resolve(__dirname, 'about/index.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
