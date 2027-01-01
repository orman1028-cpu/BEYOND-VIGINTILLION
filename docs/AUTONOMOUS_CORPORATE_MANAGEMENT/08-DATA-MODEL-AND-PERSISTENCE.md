# Data Model & Persistence

## 1. Prinsip

Model data target memperluas `GameState` dan domain state yang sudah ada secara backward-compatible. Tidak ada database terpisah untuk karyawan, ekonomi, atau transaksi. Organization menyimpan struktur jabatan dan appointment; Workforce menyimpan data pekerja; domain engines menyimpan transaksi dan hasil operasional masing-masing.

Nama field di bawah adalah kontrak desain, bukan perubahan kode yang sudah dilakukan.

## 2. Struktur yang sudah ada

### Executive domain
- `OrganizationState.appointments`
- `OrganizationState.candidatePool`
- `OrganizationState.candidateGenerations`
- `OrganizationState.successionPlans`
- `OrganizationState.formerExecutives`
- `OrganizationState.governance`
- `OrganizationState.decisionLog`
- `OrganizationState.simulatedSeconds`
- `OrganizationState.nextDecisionAtSeconds`

`ExecutiveCandidate` saat audit berisi ID, nama, role ID, title, specialization, background, personality, experience years, trait profile dan salary ratio. Field tier belum ada.

### Workforce domain
Workforce memakai model recruitment, candidate stage, employee records, employment contracts, attendance, leave, cohorts dan payroll yang terpisah dari executive appointments. Gunakan model ini untuk seluruh hiring pegawai dan jangan menggandakannya di OrganizationState.

## 3. Shared talent taxonomy

Tambahkan satu definisi konfigurasi bersama:

```ts
type TalentTierId =
  | 'basic'
  | 'standard'
  | 'skilled'
  | 'professional'
  | 'senior'
  | 'elite'
  | 'mythic'
  | 'platinum';

interface TalentTierDefinition {
  id: TalentTierId;
  rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  label: string;
  colorToken: string;
  rarityWeight: number;
  statProfile: Record<string, number>;
  compensationFactor: number;
}
```

Registry tier menjadi satu-satunya sumber label, ranking, rarity weight dan visual token. Nilai bobot/kompensasi harus dapat dituning dari satu konfigurasi domain.

## 4. Kandidat lintas domain

Executive candidate dan workforce candidate tetap memiliki tipe domain masing-masing, tetapi keduanya menyimpan `tierId` dan menggunakan shared tier registry.

Tambahan konsep data yang diperlukan:
- `tierId`
- `roleFitScore` atau competency-to-role fit.
- `decisionQuality` untuk jabatan pengambil keputusan.
- `specialtyScores` sesuai domain.
- `salaryExpectationFactor`
- `assessmentVersion`
- `candidateSeed` atau generation reference untuk determinism.

Hindari menduplikasi atribut yang sudah ada. Mapping dilakukan per domain melalui adapter/assessment function yang teruji.

## 5. Deployment dan authority

Appointment target memerlukan data operasional tambahan:
- Deployment status: pending, active, suspended atau ended.
- Activation world-time.
- Delegated role scopes.
- Functional budget limits.
- Capital authority limits.
- Approval thresholds.
- Last execution world-time.
- Last review world-time.
- Suspension reason.

Data per appointment harus mereferensikan role catalogue dan owner domain; jangan menyimpan salinan definisi jabatan yang dapat berbeda dari role source of truth.

## 6. Structured decision record

Pertahankan history/log yang ada, tetapi tambahkan kontrak keputusan terstruktur:

```ts
interface ExecutiveDecisionRecord {
  id: string;
  idempotencyKey: string;
  appointmentId: string;
  roleId: string;
  domain: string;
  actionType: string;
  targetEntityId?: string;
  simulationSeconds: number;
  trigger: string;
  rationale: string;
  inputSnapshot: Record<string, unknown>;
  expectedImpact?: Record<string, unknown>;
  approvalStatus: 'not_required' | 'pending' | 'approved' | 'rejected';
  executionStatus: 'proposed' | 'executed' | 'deferred' | 'rejected' | 'rolled_back';
  transactionRefs: string[];
  outcome?: Record<string, unknown>;
}
```

Untuk production code, input/output tidak harus berupa arbitrary object; gunakan union type per action agar type-safe dan dapat divalidasi. Record keputusan tidak boleh menggantikan financial/workforce transaction ledger.

## 7. Persistence and simulation clock

- Gunakan `GameState.worldTime` sebagai sumber waktu.
- `organization.simulatedSeconds` dan `nextDecisionAtSeconds` harus tetap sinkron dengan world clock atau dinormalisasi agar tidak double-advance.
- Save/restore harus menyimpan candidate generation, tier assignment, appointment, delegation, succession, deployment, cooldown, last execution dan idempotency references yang diperlukan.
- Offline progression harus menjalankan cadence yang sama dengan online simulation.
- UI refresh tidak boleh mengubah candidate pool, generation counter, atau decision schedule.

## 8. Migration strategy

1. Tambahkan normalizer yang dapat membaca object lama tanpa tier/deployment fields.
2. Backfill tier lama secara deterministik berdasarkan existing traits/experience; jika data tidak cukup, gunakan Standard.
3. Pertahankan candidate ID, nama, role, traits, experience, salary ratio, appointment time dan former-executive history.
4. Appointment lama mempertahankan autonomy mode yang telah disimpan; jangan mengubah pilihan pengguna secara diam-diam.
5. Deployment status appointment legacy diturunkan dari eligibility dan governance state; jika tidak dapat dipastikan, tandai pending validation dan jangan mengeksekusi tindakan finansial.
6. Tambahkan version marker untuk aturan backfill agar nilai tier tidak berubah antar reload.
7. Uji round-trip serialize/deserialize dan offline catch-up pada save lama serta save baru.

## 9. Data integrity

- Satu active appointment per seat.
- Kandidat yang telah hired tidak dapat direkrut lagi.
- Successor reservation tidak boleh menunjuk kandidat yang sudah occupied.
- Semua role ID harus ada pada canonical role catalogue.
- Semua tier ID harus ada pada shared tier registry.
- Action idempotency key unik per simulation action.
- Journal references harus valid.
- Jika normalisasi gagal, fallback aman tidak boleh menghapus progres sah.
