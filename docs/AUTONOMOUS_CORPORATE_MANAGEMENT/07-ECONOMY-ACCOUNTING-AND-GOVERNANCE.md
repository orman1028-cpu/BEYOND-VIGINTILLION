# Economy, Accounting & Governance

## 1. Sumber kebenaran ekonomi

Sistem otonom wajib memakai sumber data ekonomi yang sudah dimiliki game:

- `computeEconomy` tetap otoritas perhitungan bisnis milik pemain: revenue, expenses, assets dan income.
- Workforce state/engine tetap sumber employee assignment, cohort, contract, attendance, leave dan payroll.
- Existing corporate/treasury state tetap sumber cash, debt, credit dan capital allocation yang sudah diimplementasikan.
- Existing accounting/corporate registry ledger tetap sumber transaksi/journal.
- Existing capital-markets state tetap sumber posisi, transaksi dan hasil pasar modal.
- `GameState.worldTime` tetap waktu simulasi tunggal.

Jangan membuat revenue ledger, payroll ledger, cash balance atau employee database kedua hanya untuk kebutuhan eksekutif.

## 2. Komponen biaya SDM

Setiap appointment/hiring dapat menimbulkan:
- Search/recruitment cost.
- Signing bonus atau acquisition cost.
- Base salary.
- Fixed dan variable allowances.
- Performance compensation.
- Benefit, training dan relocation cost bila relevan.
- Retention cost.
- Severance/contract settlement dan replacement cost bila keluar.

UI harus menunjukkan biaya awal, biaya periodik, estimasi biaya tahunan dan dampaknya pada payroll share sebelum pemain mengonfirmasi.

## 3. Pendapatan dan keuntungan

Eksekutif tidak menghasilkan uang hanya karena diangkat. Mereka mengubah faktor operasional yang kemudian dihitung oleh engine kanonis:
- Utilisasi dan kapasitas.
- Staffing coverage, produktivitas dan skill.
- Permintaan, acquisition, conversion dan retention.
- Harga, contract terms dan sales execution.
- Yield, quality, downtime dan input costs.
- Procurement, inventory dan logistics.
- Technology/research yang sudah mencapai milestone.

Setiap perubahan harus mempunyai hubungan input-output yang dapat diaudit. Dampak tidak boleh dihitung dua kali sebagai revenue multiplier sekaligus transaksi revenue tambahan.

## 4. Budget and capital authority

Setiap appointment membutuhkan:
- Functional budget scope.
- Per-period budget cap.
- Capital authority cap.
- Emergency authority (jika diberikan).
- Approval threshold.
- Cash reserve policy.
- Expense category restrictions.
- Effective period dan expiry/review date.

Default governance saat ini menyediakan risk appetite, autonomy toggle, maximum payroll share, delegated capital limit dan board approval policy. Nilai default yang ada harus dipertahankan sebagai baseline sampai balance review menyetujui perubahan.

## 5. CFO dan financial control

CFO:
- Membuat cash forecast dan operating reserve.
- Memprioritaskan pembayaran dan kewajiban.
- Mengusulkan budget antar-departemen.
- Memantau leverage, debt service dan liquidity.
- Menilai investment/expansion berdasarkan cash flow dan risk.
- Dapat menjalankan debt action hanya dalam delegated authority.

Baseline kode saat audit membatasi autonomous CFO pada pelunasan utang berbunga tertinggi dari surplus kas setelah satu hari biaya operasi, dibatasi delegated capital limit serta Board approval. Perluasan ke pinjaman, akuisisi, investasi atau transaksi material harus menjadi fitur terpisah dengan risk/approval rules; jangan memperluas kewenangan implisit.

## 6. Board oversight

Board bertindak sebagai governance gate untuk keputusan material, bukan operator harian. Keputusan yang dapat memerlukan approval:
- Akuisisi, merger, divestasi dan perubahan ownership.
- Utang baru atau pembiayaan material.
- Capital expenditure di atas delegated limit.
- Ekspansi lintas sektor bernilai besar.
- Perubahan risk appetite dan kebijakan payroll/authority.
- Penutupan unit bisnis atau restrukturisasi material.

Approval menggunakan quorum/majority policy yang eksplisit. Keputusan tidak boleh dianggap approved jika kursi yang memenuhi syarat tidak cukup. Pemain sebagai Owner/Board Chair tetap mempunyai reserved authority sesuai aturan game.

## 7. Risk management

CRO memonitor:
- Liquidity risk.
- Debt/leverage risk.
- Market/demand risk.
- Operational and supply-chain risk.
- Workforce/retention risk.
- Technology and infrastructure risk.
- Concentration risk.
- Contract/legal/compliance risk.

Mitigasi memiliki biaya dan trade-off. Sistem harus menunjukkan probability/severity atau exposure index sesuai data game yang tersedia; jangan menampilkan precision palsu jika modelnya hanya heuristic.

## 8. Atomicity and idempotency

- Keputusan keuangan dieksekusi melalui domain transaction/journal yang sudah ada.
- Mutasi state dan journal harus atomic sesuai invariant game engine.
- Jika required journal gagal, seluruh tick/action terkait ditolak dan state tidak boleh maju sebagian.
- Retry dengan idempotency key yang sama tidak boleh menggandakan payroll, transfer, repayment, hiring atau revenue.
- Setiap action record menyimpan referensi transaksi kanonis; decision log bukan ledger.
- Semua nilai BigNum harus tetap memakai helper BigNum yang sudah ada; hindari Number conversion yang kehilangan presisi.

## 9. Player-facing consequence disclosure

Sebelum approval tindakan material, tampilkan:
- Tujuan dan pemicu tindakan.
- Biaya awal dan biaya berulang.
- Expected benefit dan asumsi.
- Risiko utama dan worst plausible case.
- Dampak terhadap cash, payroll, debt, output dan capacity.
- Departemen yang terkena dampak.
- Apakah dapat dibatalkan dan biaya pembatalannya.

Hindari angka proyeksi seolah-olah pasti. Pisahkan actual, forecast dan scenario.
