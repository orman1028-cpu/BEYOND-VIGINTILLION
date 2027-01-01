# 01 — Gameplay Experience Model

## 1. Definisi produk

Beyond Vigintillion adalah **system-driven web simulation game** dengan presentasi visual yang imersif. Pemain terutama berinteraksi dengan sistem karier, keuangan pribadi, perusahaan, operasi, pasar, tenaga kerja, industri, dan ekonomi. Dunia permainan direpresentasikan melalui lingkungan visual, HUD, panel kontekstual, diagram, peta, karakter, serta indikator state.

Model ini berbeda dari direct-control gameplay seperti action-adventure atau racing, tempat pemain terus-menerus mengendalikan karakter atau objek di ruang 3D. Perbedaan tersebut tidak menjadikan game berbasis web sebagai aplikasi administrasi.

**Web-based simulation** tetap merupakan game ketika tindakan pemain mengubah state permainan, keputusan memiliki konsekuensi, progression membuka tujuan baru, dan sistem memberikan feedback yang dapat dipercaya.

## 2. Bukan dashboard yang diberi tema game

Dashboard biasa berorientasi pada ringkasan data dan formulir. Simulation game berorientasi pada keadaan dunia dan tindakan pemain.

| Pola dashboard generik | Pola simulation gameplay |
|---|---|
| Heading → KPI cards → buttons | World → Situation → Interaction → Consequence |
| Angka hanya dibaca | Angka menjadi input dan hasil keputusan |
| Semua modul memakai template yang sama | Setiap modul memiliki konteks visual dan aktivitas sendiri |
| Tombol menjalankan navigasi atau CRUD | Tindakan menjalankan mekanik permainan yang tervalidasi |
| Kartu menyajikan informasi | Scene, briefing, instrumen, dan panel membantu pemain bertindak |
| Progress hanya angka statis | Progress berasal dari hasil gameplay yang tersimpan |

Kartu, tabel, grafik, dan formulir tetap diperlukan. Yang dilarang adalah menjadikannya satu-satunya bahasa visual pada semua modul.

## 3. Mechanics, Dynamics, Aesthetics

Kerangka MDA membantu menghubungkan aturan permainan dengan perilaku sistem dan pengalaman pemain.

| Lapisan | Pertanyaan desain | Contoh |
|---|---|---|
| Mechanics | Tindakan dan aturan apa yang tersedia? | Clock-in, menyelesaikan shift, mengambil kontrak, membeli restoran |
| Dynamics | Bagaimana state berubah setelah tindakan? | Shift berjalan, XP bertambah, tabungan berubah, kontrak masuk tahap review |
| Aesthetics | Pengalaman apa yang dibangun? | Rasa berkembang, tanggung jawab, risiko, kompetisi, kepemilikan, dan kendali strategis |

Tampilan tidak boleh mengklaim hasil yang belum terjadi. Feedback visual harus mencerminkan hasil engine, bukan animasi yang memutuskan hasil.

## 4. Lima skala gameplay loop

### 4.1 Action–feedback loop

Loop paling kecil:

1. Pemain memilih aksi.
2. UI mengirim command ke handler yang sudah ada.
3. Engine memvalidasi aturan dan prasyarat.
4. Engine menghasilkan perubahan state atau penolakan.
5. UI memperlihatkan hasil yang sesuai.

Contoh: Clock In → shift menjadi aktif → timer standar mulai dihitung dari world time → status dan tombol berubah.

### 4.2 Session loop

Loop untuk satu sesi aktivitas. Contoh di TXT Career: masuk ke halaman Career, membaca briefing, memulai shift, menyelesaikan standard shift, mempertimbangkan overtime, melakukan settlement, lalu mengevaluasi tabungan dan performance.

### 4.3 Progression loop

Loop jangka menengah. Aktivitas yang berhasil memberi perkembangan yang relevan seperti XP, promosi, reputasi, tabungan, modal, aset, atau akses sistem yang memang tersedia menurut aturan game.

### 4.4 Business/economic loop

Loop yang menghubungkan input, operasi, pasar, dan hasil finansial:

**Capital → Resources → Operations → Output → Market → Revenue → Costs → Profit/Cash Flow → Reinvestment.**

Loop ini harus memiliki trade-off. Harga lebih tinggi tidak otomatis berarti profit lebih besar; kapasitas lebih tinggi dapat menambah biaya; ekspansi dapat menambah risiko dan kebutuhan modal.

### 4.5 Meta loop

Loop tujuan jangka panjang: membangun bisnis, memperluas perusahaan, mengelola beberapa sektor, bersaing dengan rival, dan membangun corporate group di dalam dunia ekonomi fiktif.

## 5. Perjalanan pemain

![Gameplay journey](assets/gameplay-journey.svg)

Perjalanan utama yang menjadi jangkar progression:

1. **Employee — TWENTY 8:** memperoleh penghasilan melalui pekerjaan, shift, assignment, dan promosi.
2. **Personal Savings:** mengelola uang pribadi secara terpisah dari kas perusahaan.
3. **Entrepreneur:** menggunakan modal pribadi untuk masuk ke kepemilikan bisnis pertama, sesuai aturan akuisisi yang ada.
4. **Business Owner:** mengelola operasi, tenaga kerja, inventory, pricing, permintaan, biaya, serta profit.
5. **Corporate Executive:** membangun tata kelola, organisasi, treasury, holding, dan ekspansi.
6. **Global Corporate Universe:** berkompetisi dan mengambil keputusan pada level sektor dan ekonomi global.

Ini adalah progression utama, bukan urutan menu. **Freelance adalah loop pendapatan opsional yang berdiri sendiri**, bukan prasyarat wajib sebelum memiliki bisnis dan bukan pengganti aturan TXT Career.

## 6. Meaningful decision

Setiap aktivitas yang menjadi gameplay utama seharusnya menghadirkan setidaknya satu jenis keputusan:

- Prioritas: aktivitas mana yang dikerjakan dahulu?
- Alokasi: ke mana modal, tenaga kerja, atau kapasitas ditempatkan?
- Trade-off: manfaat dan biaya mana yang dipilih?
- Timing: kapan tindakan paling menguntungkan atau paling aman?
- Risk: konsekuensi apa yang mungkin terjadi?
- Progression: apakah pemain mengejar pendapatan jangka pendek atau peluang jangka panjang?

Tidak semua aksi memerlukan strategi kompleks. Namun, sistem utama tidak boleh hanya berisi ketukan berulang yang tidak mengubah pilihan atau pemahaman pemain.

## 7. Dunia simulasi dan waktu

Game tidak harus berjalan pada 60 frame per second untuk tetap terasa hidup. Beyond Vigintillion menggunakan simulasi berbasis event dan waktu dunia. World time menjadi referensi waktu simulasi; animasi hanya mempresentasikan perubahan.

- Event-driven: transaksi, pembelian, promosi, kontrak, dan penyelesaian tugas.
- Tick/time-driven: shift, produksi, payroll period, refresh pasar, dan peristiwa ekonomi sesuai implementasi engine.
- Frame-driven: transisi scene, progress animation, highlight, dan feedback visual saja.

Frontend timer tidak boleh menjadi sumber kebenaran untuk hasil ekonomi. Perpindahan tab atau aplikasi ke background tidak boleh membuat hasil permainan bergantung pada jumlah frame yang dirender.

## 8. Prinsip integritas gameplay

1. Tidak ada saldo, transaksi, aset, atau reward dekoratif yang tidak berasal dari state.
2. Tidak ada karakter, supplier, pelanggan, cabang, atau fasilitas yang diklaim sebagai entitas nyata game jika engine belum memiliki datanya.
3. Pemain harus dapat membedakan fakta state, hasil perhitungan, asumsi simulasi, dan rekomendasi.
4. Kekalahan, keterlambatan, penolakan, biaya, dan risiko adalah bagian gameplay; UI tidak boleh menyembunyikannya demi tampilan yang selalu positif.
5. Visual boleh dramatis, tetapi nilai ekonomi harus tetap presisi dan dapat diaudit.

## Referensi desain

- Hunicke, LeBlanc, Zubek — MDA: A Formal Approach to Game Design and Game Research: https://users.cs.northwestern.edu/~hunicke/MDA.pdf
