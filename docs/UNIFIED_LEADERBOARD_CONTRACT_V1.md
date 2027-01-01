# UNIFIED LEADERBOARD — FRONTEND–BACKEND INTEGRATION CONTRACT (v1)

**Tahap**: Tahap Pertama — Gemini (Frontend Owner)  
**Versi Kontrak**: `unified-leaderboard-v1`  
**Algoritma Skor Kanonik**: `empire-power-v1` (`src/engine/rivalLeague.ts`)  
**Skema Penyimpanan Lokal**: `bv_unified_leaderboard_v1` (IndexedDB, v1)  
**Status Backend Saat Ini**: `BACKEND_PENDING` (Global Cross-Account Leaderboard belum aktif di produksi)

Dokumen ini menjadi kontrak serah terima resmi dari Gemini (Tahap Pertama) untuk audit *read-only* oleh ChatGPT (Tahap Kedua) dan implementasi backend (Tahap Ketiga).

---

## 1. Pembagian Sumber Kebenaran & Keamanan

| Domain | Sumber Kebenaran | Catatan |
|---|---|---|
| Perhitungan 9 kategori lokal & kompetisi AI | `src/engine/rivalLeague.ts` | Deterministik (`empire-power-v1`), competition ranking `(1, 1, 3)` |
| Persistensi lokal tahan banting | `src/lib/leaderboardStore.ts` (IndexedDB `bv_unified_leaderboard_v1`) | Multi-store atomic `readwrite` transaction + fallback memori aman |
| Antrian sinkronisasi & reconnect | `src/lib/unifiedLeaderboard.ts` | Outbox idempoten, retry exponential backoff, auto-flush event `online` |
| Ranking lintas akun global | Backend server-authoritative (`bv_private` + RPC) | **Zero client score trust** — klien tidak pernah mengirim skor otoritatif |

**Larangan Keamanan**:
- Tidak ada fungsi atau RPC `submitScore`, `uploadScore`, `writeRank`, atau sejenisnya.
- Server **wajib** menghitung ulang skor pemain dari replay perintah domain (`S(t+1) = F(S(t), A(t), R(v))`).
- Klien hanya mengirim *checkpoint envelope* non-otoritatif (`leaderboard:projection_checkpoint`).
- Cursor sinkronisasi wajib disimpan dan dikirim sebagai **string desimal** (`"0"` .. `"99999999999999999999"`) untuk mencegah hilangnya presisi int8.

---

## 2. Skema IndexedDB Lokal (`bv_unified_leaderboard_v1`, v1)

| Object Store | Key Path | Indeks | Retensi |
|---|---|---|---|
| `projections` | `id` (`ulb:{seasonId}:{algorithmVersion}:{bucket}`) | `by_bucket`, `by_capturedAt` | Maks 96 snapshot (bucket 15 menit) |
| `outbox` | `commandId` | `by_idempotencyKey` (unique), `by_status` | Maks 500 entri (hanya memangkas `CONFIRMED` tertua) |
| `global_cache` | `cacheKey` (`{seasonId}:{category}`) | — | Cache offline TTL default 5 menit |
| `sync_meta` | `key` (`'primary'`) | — | Cursor, timestamp save/sync, status error terakhir |

**Atomicity**: `commitProjectionWithOutbox` menjalankan validasi skema, cek konflik `idempotencyKey` + `payloadHash`, penulisan `projections`, pruning, penulisan `outbox`, dan pembaruan `sync_meta` dalam **satu transaksi `readwrite` IndexedDB**. Bila terjadi konflik hash idempotency, transaksi dibatalkan (`tx.abort()`).

---

## 3. Sembilan Kategori Kanonik

`overall`, `wealth`, `profitability`, `industrial`, `scale`, `population`, `innovation`, `prestige`, `mastery`.

Tie-breaking deterministik:
- Lokal (`rivalLeague.ts`): `score DESC, id ASC` (competition ranking `1, 1, 3`).
- Global (`supabase_global_leaderboard_migration.sql` / `globalLeaderboard.ts`): `score DESC, source_event_seq ASC, player_id ASC` dengan competition ranking `1, 1, 3`.

---

## 4. Kontrak Outbox → Backend RPC (`public.bv_enqueue_command`)

Menggunakan RPC intake yang sudah ada di `src/lib/supabaseSync.ts`.

### Request Parameters
```ts
{
  p_device_id: string;        // 1..64 chars
  p_command_id: string;       // "cmd-ulb-{bucket}-{hash12}"
  p_command_type: "leaderboard:projection_checkpoint";
  p_schema_version: 1;
  p_payload: {
    idempotencyKey: string;   // "ulb-ckpt:{seasonId}:{algorithmVersion}:{bucket}"
    payloadHash: string;      // 16-char deterministic dual FNV-1a hex digest
    contractVersion: "unified-leaderboard-v1";
    createdAt: number;        // Unix ms
    checkpoint: {
      contractVersion: "unified-leaderboard-v1";
      seasonId: string;
      algorithmVersion: "empire-power-v1";
      projectionId: string;
      bucket: number;         // floor(simulatedSeconds / 900)
      simulatedSeconds: number;
      capturedAt: number;     // Unix ms
      hasRegisteredCompany: boolean;
      projectionContentHash: string; // audit/divergence telemetry ONLY (NOT trusted score)
      categoryCount: 9;
    }
  }
}
```

### Expected Ack Response (`LeaderboardCommandAckResponse`)
```json
{
  "accepted": true,
  "duplicate": false,
  "eventSeq": "900719925474099312",
  "serverStatus": "ACCEPTED",
  "errorCode": null,
  "message": null
}
```
Nilai `serverStatus`: `'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED'`.
- `DUPLICATE` diperlakukan sebagai idempotent sukses (`CONFIRMED`).
- `CONFLICT` menandai entri outbox sebagai `CONFLICT` (tidak di-overwrite dan tidak di-retry otomatis).
- `REJECTED` atau kegagalan jaringan menandai entri sebagai `FAILED` dengan jadwal retry exponential backoff: `5s → 15s → 45s → 120s → 300s`.

---

## 5. Kontrak Read-Only Global Ranking (`public.bv_get_global_leaderboard`)

### Request Parameters
```ts
{
  p_category: LeaderboardCategory; // 1 of 9 canonical categories
  p_season_id: string;             // /^[a-z0-9][a-z0-9_-]{0,63}$/i
  p_limit: number;                 // clamped 1..100 (default 25)
  p_offset: number;                // clamped 0..10000
}
```

### Expected Response Schema (`GlobalLeaderboardPage` raw payload)
```json
{
  "seasonId": "season-1",
  "category": "overall",
  "algorithmVersion": "empire-power-v1",
  "totalEntries": 124,
  "updatedAt": "2027-01-01T12:00:00.000Z",
  "entries": [
    {
      "entryKey": "sha256-short-opaque-key",
      "displayName": "Atlas Corp",
      "subtitle": "Founder",
      "rank": 1,
      "score": 612.345,
      "algorithmVersion": "empire-power-v1",
      "updatedAt": "2027-01-01T12:00:00.000Z"
    }
  ]
}
```

---

## 6. Kode Error Terstandar (`LeaderboardErrorCode`)

| Kode | Asal | Retryable | Perilaku Frontend |
|---|---|---|---|
| `RPC_MISSING` | `PGRST202` / `42883` | Tidak | Status `BACKEND_PENDING`, antrian outbox tetap disimpan aman |
| `OFFLINE` | Offline / circuit breaker / fetch fail | Ya | Status `QUEUED_OFFLINE`, auto-flush saat event `online` |
| `UNAUTHENTICATED` | `42501` / `PGRST301` / HTTP 401 | Tidak | Berhenti batch sementara, tidak menghapus outbox |
| `CONFLICT_IDEMPOTENCY` | `23505` / HTTP 409 / hash mismatch | Tidak | Status `CONFLICT`, butuh resolusi eksplisit |
| `RATE_LIMITED` | HTTP 429 | Ya | Jadwal retry exponential backoff |
| `MALFORMED_PAYLOAD` | Validasi payload gagal | Tidak | Tolak payload, fallback ke cache tahan banting |
| `NETWORK_ERROR` | Kegagalan jaringan umum | Ya | Jadwal retry exponential backoff |
| `SCHEMA_MISMATCH` | Versi skema tidak didukung | Tidak | Fail closed tanpa merusak data lokal |
| `STORAGE_ERROR` | Kegagalan IndexedDB | Tidak | Degradasi aman ke memory fallback |

---

## 7. Checklist Audit untuk Tahap Kedua (ChatGPT Read-Only)

1. `src/lib/leaderboardContract.ts` — validasi tipe, regex, canonical hash, zero client score write.
2. `src/lib/leaderboardStore.ts` — transaksi atomik multi-store IndexedDB, pruning aman (tidak pernah menghapus entri pending/failed/conflict), recovery saat IndexedDB terblokir.
3. `src/lib/unifiedLeaderboard.ts` — penggabungan 9 kategori, provenance badge (`local-live`, `local-ai`, `global-verified`, `global-cached`), auto-reconnect, backoff, int8 string cursor.
4. `src/components/LeaderboardView.tsx` — scope switcher (`Unified` / `Local Live` / `Global Verified`), status sinkronisasi jujur, kompatibilitas token AMOLED Black × Obsidian × Luxury Gold.
5. `src/App.tsx` — integrasi non-blocking pada `synchronizeRivals` dan reset aman di `clearLocalStore`.
6. `src/lib/unifiedLeaderboard.test.ts` — cakupan unit & integrasi kontrak.
