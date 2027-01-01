# Handoff: Online Integration, Supabase, Git & Vercel Release

Bagian offline-first, causal engine (`BV-CAUSAL-CORE v2.0.0`), banking guard, autonomous micro-civilization, fail-safe kuota Gemini Free Tier, dan test lokal sudah selesai dan terverifikasi. Dokumen ini mencatat **hanya bagian online/produksi yang sengaja dilewati**.

## 1. Supabase Live Sync & RLS
- Kontrak RPC yang sudah disiapkan & cocok dengan `src/lib/supabaseSync.ts`:
  - `bv_register_device`
  - `bv_enqueue_command` ← sudah dipetakan di `src/engine/causal/syncOutboxBridge.ts` (`toSupabaseSyncCommand`)
  - `bv_pull_sync_events`
  - `bv_ack_sync_events`
- Store lokal offline-first yang siap di-flush saat online:
  - `src/engine/causal/offlineCausalStore.ts` (`bv_causal_outbox_v1`, `loadCausalSyncOutbox`, `saveCausalSyncOutbox`)
  - `flushCausalSyncOutbox(outbox, (input) => enqueueSyncCommand(input))`
- Bungkus panggilan sync dengan `runWithOnlineFailSafe` (`src/engine/causal/onlineFailSafe.ts`, `serviceId: 'supabase_sync'`) agar saat offline/timeout game tetap berjalan normal.
- Verifikasi migrasi SQL & kebijakan RLS sebelum mengaktifkan flush otomatis.

## 2. Optional Server-Side Gemini AI Proxy (`/api/ai/reason`)
- Jangan menaruh `GEMINI_API_KEY` di kode klien/browser.
- Jika mengaktifkan penalaran AI online: buat route server-side (mis. `/api/ai/reason`) yang memanggil `@google/genai`, lalu kirim hasilnya sebagai `remoteReasoner` ke `requestCivilizationBriefWithFailSafe(...)` (`src/engine/causal/aiReasoningGuard.ts`).
- Guardrail default sudah konservatif untuk paket **Gemini Free Tier**: `5 RPM / 20 RPD`, TTL cache 10 menit berbasis `contextHash`, circuit breaker otomatis pada `429` / `RESOURCE_EXHAUSTED`, dan fallback deterministik lokal `buildLocalCivilizationBrief(...)`.
- Setiap output AI wajib tetap `authoritative: false` dan `canMutateBalances: false`; aksi yang diusulkan harus tetap melewati `executeCausalAction`.

## 3. Git & Vercel Production Release
- Jalankan verifikasi akhir sebelum merge:
  - `npx tsc --noEmit`
  - `npm test`
  - `npm run build`
- Commit & push ke branch kerja, merge ke `main`.
- Biarkan integrasi Git Vercel membangun **Production**.
- Pastikan status deployment `READY`, SHA deployment cocok dengan `main`, dan uji URL produksi langsung (termasuk offline reload & console errors).
