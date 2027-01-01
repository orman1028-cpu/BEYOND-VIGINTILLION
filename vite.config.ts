import { createHash } from 'node:crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(() => {
  return {
    // Keep Vercel and local deployments at the domain root; use the project path on GitHub Pages.
    base: process.env.GITHUB_PAGES === 'true'
      ? (process.env.GITHUB_PAGES_BASE_PATH || '/Beyond-Vigintillion/')
      : '/',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(projectRoot, 'dist');
          const srcAssets = path.resolve(projectRoot, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'inject-pwa-build-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(projectRoot, 'dist');
          const serviceWorkerPath = path.resolve(distDir, 'sw.js');
          if (!fs.existsSync(serviceWorkerPath)) return;

          const collectFiles = (directory: string): string[] => {
            if (!fs.existsSync(directory)) return [];
            return fs.readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
              const fullPath = path.join(directory, entry.name);
              return entry.isDirectory()
                ? collectFiles(fullPath)
                : [path.relative(distDir, fullPath).split(path.sep).join('/')];
            });
          };

          const buildAssets = [
            ...collectFiles(path.resolve(distDir, 'assets')),
            ...collectFiles(path.resolve(distDir, 'src/assets')),
            ...collectFiles(path.resolve(distDir, 'fonts')),
          ].filter((file) => {
            if (!/\.(?:js|css|png|svg|webp|jpe?g|avif|woff2?|ttf)$/i.test(file)) return false;
            if (file.startsWith('assets/aistudio/') && file !== 'assets/aistudio/Gemini_Generated_Image_2f67c4c1.png') {
              return false;
            }
            return true;
          }).sort();

          // Include stable-URL shell resources in the fingerprint. Hashed JS/CSS URLs already
          // invalidate naturally, but fixed icon/image URLs otherwise remain stale in cache-first
          // service workers after their file contents change without a filename change.
          const cacheInputs = [
            'index.html',
            'manifest.webmanifest',
            'icons/app-icon.svg',
            'icons/app-icon-maskable.svg',
            'icons/apple-touch-icon.png',
            'icons/favicon-32x32.png',
            'icons/pwa-192x192.png',
            'icons/pwa-512x512.png',
            'icons/pwa-maskable-512x512.png',
            ...buildAssets,
          ].sort();
          const cacheHash = createHash('sha256');
          for (const file of cacheInputs) {
            const fullPath = path.resolve(distDir, file);
            if (!fs.existsSync(fullPath)) {
              throw new Error(`PWA cache input is missing from build output: ${file}`);
            }
            cacheHash.update(file).update('\0').update(fs.readFileSync(fullPath));
          }
          const cacheVersion = `v3-${cacheHash.digest('hex').slice(0, 12)}`;

          const serviceWorker = fs.readFileSync(serviceWorkerPath, 'utf8');
          const marker = 'const BUILD_ASSETS = [];';
          const versionMarker = /const CACHE_VERSION = '[^']+';/;
          if (!serviceWorker.includes(marker)) {
            throw new Error('PWA build asset marker is missing from public/sw.js');
          }
          if (!versionMarker.test(serviceWorker)) {
            throw new Error('PWA cache version marker is missing from public/sw.js');
          }
          const versionedServiceWorker = serviceWorker
            .replace(marker, `const BUILD_ASSETS = ${JSON.stringify(buildAssets)};`)
            .replace(versionMarker, `const CACHE_VERSION = '${cacheVersion}';`);
          fs.writeFileSync(serviceWorkerPath, versionedServiceWorker);
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': projectRoot,
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalizedId = id.replace(/\\/g, '/');
            if (!normalizedId.includes('/node_modules/')) return undefined;

            if (
              normalizedId.includes('/node_modules/react/') ||
              normalizedId.includes('/node_modules/react-dom/') ||
              normalizedId.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (normalizedId.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (normalizedId.includes('/node_modules/sonner/')) return 'vendor-toast';
            if (
              normalizedId.includes('d3-geo') ||
              normalizedId.includes('topojson-client') ||
              normalizedId.includes('world-atlas')
            ) {
              return 'vendor-geo';
            }
            if (
              normalizedId.includes('framer-motion') ||
              normalizedId.includes('motion-dom') ||
              normalizedId.includes('motion-utils')
            ) {
              return 'vendor-motion';
            }
            if (
              normalizedId.includes('react-hook-form') ||
              normalizedId.includes('@hookform/resolvers') ||
              normalizedId.includes('/zod/')
            ) {
              return 'vendor-forms';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
