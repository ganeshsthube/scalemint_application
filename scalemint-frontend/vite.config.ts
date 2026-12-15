import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const configuredUrl = loadEnv(mode, process.cwd()).VITE_PUBLIC_SITE_URL?.trim();
  const backendUrl = loadEnv(mode, process.cwd(), 'SCALEMINT_').SCALEMINT_API_TARGET?.trim() || 'http://localhost:8080';
  const siteUrl = configuredUrl ? new URL(configuredUrl) : undefined;
  if (siteUrl && (
    !['http:', 'https:'].includes(siteUrl.protocol) ||
    siteUrl.pathname !== '/' || siteUrl.search || siteUrl.hash || siteUrl.username || siteUrl.password ||
    ['localhost', '127.0.0.1', '[::1]'].includes(siteUrl.hostname)
  )) {
    throw new Error('VITE_PUBLIC_SITE_URL must be the public homepage origin.');
  }
  const homepage = siteUrl?.origin;

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'scalemint-public-search-files',
        apply: 'build',
        transformIndexHtml() {
          return homepage ? [
            { tag: 'link', attrs: { rel: 'canonical', href: `${homepage}/` } },
            { tag: 'meta', attrs: { property: 'og:url', content: `${homepage}/` } },
          ] : [];
        },
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'robots.txt',
            source: `User-agent: *\nAllow: /\n${homepage ? `\nSitemap: ${homepage}/sitemap.xml\n` : ''}`,
          });
          if (homepage) {
            this.emitFile({
              type: 'asset',
              fileName: 'sitemap.xml',
              source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${homepage}/</loc></url></urlset>\n`,
            });
          }
        },
      },
    ],
    server: {
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
  };
})
