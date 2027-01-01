# UNIFIED LEADERBOARD — FRONTEND–BACKEND INTEGRATION CONTRACT (v1.1)

**Tahap**: Correction Pass — Gemini (Frontend Owner)  
**Baseline Audit**: `main` / `e3bad5ab647eee28645b763dfa7ec24a07e08754`  
**Versi Kontrak**: `unified-leaderboard-v1` (skema penyimpanan lokal v2)  
**Algoritma Skor Kanonik**: `empire-power-v1` (`src/engine/rivalLeague.ts`)  
**Skema Penyimpanan Lokal**: `bv_unified_leaderboard_v1` (IndexedDB, v2)  
**Status Backend Saat Ini**: `BACKEND_PENDING` (Global Cross-Account Leaderboard belum aktif di produksi)

Dokumen ini merefleksikan kontrak frontend terbaru pasca *Correction Pass*. Tidak ada tombol **Sync** manual; seluruh sinkronisasi, retry, pemulihan backend, dan pembaruan global berjalan **otomatis** melalui Automatic Sync Coordinator pada lifecycle aplikasi.

---

## 1. Prinsip Utama & Keamanan

| Domain | Sumber Kebenaran | Catatan |
|---|---|---|
| Perhitungan 9 kategori lokal & kompetisi AI | `src/engine/rivalLeague.ts` | Deterministik (`empire-power-v1`), competition ranking `(1, 1, 3)` |
| Satu pengalaman leaderboard | `src/components/LeaderboardView.tsx` | Tidak ada tab terpisah (`Unified`/`Local Live`/`Global Verified`) dan **tidak ada tombol Sync** |
| Persistensi lokal tahan banting | `src/lib/leaderboardStore.ts` | IndexedDB `bv_unified_leaderboard_v1` (v2); fallback memori berlabel eksplisit **`memory-volatile` (NOT durable)** |
| Automatic Sync Coordinator | `src/lib/unifiedLeaderboard.ts` | Single-flight lock, startup flush, auth isolation, `online`/`offline`, `pageshow`, `focus`, `visibilitychange`, retry backoff, backend recovery timer, global refresh loop |
| Ranking lintas akun global | Backend server-authoritative (`bv_private` + RPC) | **Zero client score trust** — klien tidak pernah mengirim skor otoritatif |

**Jaminan Keamanan**:
- Tidak ada ekspor fungsi `submitScore`, `uploadScore`, `writeRank`, atau sejenisnya.
- `device_id` dan `command_id` wajib **RFC-4122 UUID** (kompatibel kolom `uuid` Supabase).
- `bv_register_device` dipanggil otomatis per pemilik akun sebelum `bv_enqueue_command`.
- `payloadHash` adalah *fingerprint* integritas lokal saja — bukan kredensial atau otoritas skor.
- Cursor sinkronisasi tetap **string desimal** (`"0"` .. `"99999999999999999999"`) untuk mencegah kehilangan presisi `int8`.

---

## 2. Skema IndexedDB Lokal (`bv_unified_leaderboard_v1`, v2)

| Object Store | Key Path | Indeks | Retensi |
|---|---|---|---|
| `projections` | `id` (`ulb:{seasonId}:{algorithmVersion}:{bucket}`) | `by_bucket`, `by_capturedAt` | Maks 96 bucket (15 menit); bebas diperbarui di bucket yang sama |
| `outbox` | `commandId` (UUID v4) | `by_idempotencyKey` (unique), `by_status`, `by_ownerUserId` | Maks 500 entri (hanya memangkas `CONFIRMED` tertua; **tidak pernah** menghapus `PENDING_OFFLINE`, `SUBMITTED`, `FAILED`, atau `CONFLICT`) |
| `global_cache` | `cacheKey` (`{seasonId}:{category}`) | — | Cache offline TTL default 5 menit; **seluruh** halaman ditolak bila ada satu baris malformed |
| `sync_meta` | `key` (`'primary'` & `'owner:{userId}'`) | — | UUID perangkat stabil, `resetGeneration`, cursor & status registrasi perangkat terisolasi per akun |

**Hard Empire Reset (`clearLocalProjectionsForReset`)**:
- Hanya mengosongkan `projections`.
- **Mempertahankan**: `outbox` (seluruh status), `global_cache`, `deviceId` (UUID), serta metadata sinkronisasi & akun.
- Menaikkan `resetGeneration` dan mencatat `lastResetAt`.

**Isolasi Akun**:
- Setiap entri outbox membawa `ownerUserId: string | null`.
- `flushOutboxInternal()` hanya memproses entri dengan `entry.ownerUserId === activeOwnerUserId`.
- Saat tidak ada sesi sah, antrean dipertahankan lokal dan tidak dikirim (`AUTH_REQUIRED`).

---

## 3. Sembilan Kategori Kanonik

`overall`, `wealth`, `profitability`, `industrial`, `scale`, `population`, `innovation`, `prestige`, `mastery`.

Competition ranking `(1, 1, 3)` identik antara lokal (`rivalLeague.ts`) dan merge global (`buildUnifiedLeaderboardEntries`).

---

## 4. Kontrak Registrasi Perangkat (`public.bv_register_device`)

Dipanggil otomatis sebelum pengiriman command pertama per kombinasi `(ownerUserId, deviceId)`:

```ts
{
  p_device_id: string;     // RFC-4122 UUID stabil & persisten
  p_device_name: "Beyond Vigintillion Web Client";
  p_platform: string;      // sanitized platform (max 48)
  p_client_version: "1.0.0";
}
```

---

## 5. Kontrak Outbox → Backend RPC (`public.bv_enqueue_command`)

```ts
{
  p_device_id: string;       // RFC-4122 UUID
  p_command_id: string;      // RFC-4122 UUID (stabil & immutable lintas retry)
  p_command_type: "leaderboard.projection_checkpoint";
  p_schema_version: 2;
  p_payload: {
    idempotencyKey: string;  // "ulb-ckpt:{ownerTag}:{seasonId}:{algorithmVersion}:g{gen}:b{bucket}:r{rev}"
    payloadHash: string;     // Fingerprint integritas lokal (16-char dual FNV-1a hex)
    contractVersion: "unified-leaderboard-v1";
    createdAt: number;       // Unix ms
    checkpoint: {
      contractVersion: "unified-leaderboard-v1";
      seasonId: string;
      algorithmVersion: "empire-power-v1";
      projectionId: string;
      bucket: number;        // floor(simulatedSeconds / 900)
      revision: number;      // Increment hanya saat contentHash berubah dalam bucket
      resetGeneration: number;
      simulatedSeconds: number;
      capturedAt: number;    // Unix ms
      hasRegisteredCompany: boolean;
      projectionContentHash: string;
      categoryCount: 9;
    }
  }
}
```

### Acknowledgement Fail-Closed (`parseCommandAckResponse`)

| Respons Server | Outcome | Status Outbox | Memperbarui `lastSyncedAt`? |
|---|---|---|---|
| `null`, non-object, kosong, status hilang/tidak dikenal | `MALFORMED` | `FAILED` (backoff retry) | **Tidak** |
| `received` / `accepted` / `queued` / `pending` | `SUBMITTED` | `SUBMITTED` | **Tidak** (`lastSubmittedAt` saja) |
| `duplicate` (tanpa bukti `payloadHash`) | `MALFORMED` | `FAILED` | **Tidak** |
| `duplicate` (`payloadHash` tidak cocok) | `CONFLICT` | `CONFLICT` | **Tidak** |
| `duplicate` (`payloadHash` cocok, belum selesai replay) | `SUBMITTED` | `SUBMITTED` | **Tidak** |
| `duplicate` (`payloadHash` cocok + `processingStatus: "confirmed"`) | `CONFIRMED` | `CONFIRMED` | **Ya** |
| `confirmed` / `processed` / `completed` / `applied` | `CONFIRMED` | `CONFIRMED` | **Ya** |
| `conflict` | `CONFLICT` | `CONFLICT` | **Tidak** |
| `rejected` | `REJECTED` | `FAILED` | **Tidak** |

### Receipt Adapter (`parseCommandReceiptResponse`)
Siap untuk integrasi polling/subscription status replay backend:

```json
{
  "commandId": "11111111-1111-4111-8111-111111111111",
  "processingStatus": "confirmed",
  "payloadHash": "a1b2c3d4e5f67890",
  "eventSeq": "900719925474099312",
  "processedAt": "2027-01-01T12:00:00.000Z"
}
```

---

## 6. Kontrak Read-Only Global Ranking (`public.bv_get_global_leaderboard`)

Request: `{ p_category, p_season_id, p_limit (1..100), p_offset (0..10000) }`.

**Validasi Fail-Closed Utuh**: Jika **satu saja** baris dalam `entries` malformed, duplikat `entryKey`, skor di luar `[0, 1000]`, atau `updatedAt` tidak valid, seluruh payload ditolak (`null` → `status: 'error'`). Cache global valid terakhir **dipertahankan**.

---

## 7. Automatic Sync Lifecycle & Recovery

- Diinisialisasi **satu kali** di root `src/App.tsx` (tidak menunggu `LeaderboardView` dibuka).
- Pemicu otomatis (seluruhnya melalui *single-flight lock*):
  1. `startup` (langsung memproses outbox lama bila online & authenticated).
  2. `auth_recovery` (saat sesi autentikasi pulih / berganti).
  3. `online` (koneksi pulih).
  4. `pageshow`, `focus`, `visibilitychange` (tab/PWA kembali aktif).
  5. `scheduled_retry` (exponential backoff `5s → 15s → 45s → 120s → 300s`).
  6. `backend_recovery` (re-check otomatis tiap 30s bila `RPC_MISSING`).
  7. `global_refresh` (background loop terkendali 60s saat tab aktif & online).
  8. `invalidation` (seam `notifyGlobalInvalidation()` untuk push/event backend).

---

## 8. Kode Error Terstandar (`LeaderboardErrorCode`)

`RPC_MISSING`, `OFFLINE`, `UNAUTHENTICATED`, `ACCOUNT_MISMATCH`, `CONFLICT_IDEMPOTENCY`, `MALFORMED_PAYLOAD`, `RATE_LIMITED`, `NETWORK_ERROR`, `SCHEMA_MISMATCH`, `STORAGE_ERROR`, `STORAGE_QUOTA_EXCEEDED`, `STORAGE_BLOCKED`, `DEVICE_REGISTRATION_FAILED`.
