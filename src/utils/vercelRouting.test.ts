import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Vercel serves Vite SPA deep links, including the Supabase OAuth callback, from the application entry point', () => {
  const config = JSON.parse(
    readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')
  ) as {
    rewrites?: Array<{ source?: string; destination?: string }>;
  };

  assert.ok(
    config.rewrites?.some(
      (rewrite) => rewrite.source === '/(.*)' && rewrite.destination === '/index.html'
    ),
    'Vercel must rewrite nested SPA URLs such as /auth/callback to /index.html'
  );
});
