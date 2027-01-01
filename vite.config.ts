import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveBasePath(): string {
  const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
  if (!process.env.GITHUB_ACTIONS || !repo) {
    return './';
  }
  // ユーザーサイト (<username>.github.io) の場合はルート配信
  if (repo.toLowerCase().endsWith('.github.io')) {
    return '/';
  }
  return `/${repo}/`;
}

export default defineConfig({
  base: resolveBasePath(),
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'RouteWeaver',
        short_name: 'RouteWeaver',
        description: 'ゲーム制作・TRPG・話数構成・アイデア整理向け マルチ対応フローチャート作成ツール',
        theme_color: '#020617',
        background_color: '#020617',
        display: 'standalone',
        start_url: './',
        scope: './',
        lang: 'ja',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
    }),
  ],
});
