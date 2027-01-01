# 02 — Visual Experience System

## 1. Art direction

Arah visual Beyond Vigintillion adalah **Immersive Corporate Simulation**: perpaduan identitas korporasi premium, lingkungan bisnis yang dapat dikenali, instrumen simulasi yang presisi, dan antarmuka OLED/dark-gold yang tenang.

Arah ini bukan tiruan UI konsol dan bukan kewajiban memakai 3D. Scene dapat dibangun dari gambar lingkungan, ilustrasi 2D, SVG, peta, grafik, dan panel UI yang berlapis. Kualitas ditentukan oleh konteks, komposisi, dan hubungan visual dengan gameplay.

## 2. Komposisi pengalaman berlapis

![Interface composition anatomy](assets/interface-anatomy.svg)

Satu halaman gameplay dapat terdiri atas enam lapisan:

1. **Global shell / HUD:** Corp Cash, world time, notifikasi, pencarian, save, bantuan, dan navigasi global.
2. **Environment canvas:** gambar atau visual ruang tempat aktivitas berlangsung; dapat berupa office floor, restaurant, market floor, logistics hub, headquarters, atau map.
3. **Context identity:** modul, lokasi/department, identitas pemain, jabatan, entitas, atau karakter yang relevan.
4. **Situation panel:** briefing, kondisi operasional, status kontrak, laporan singkat, atau situasi pasar.
5. **Gameplay controls:** progress tahap, keputusan, input, dan primary action.
6. **Progression feedback:** tabungan, target bisnis pertama, XP, reputasi, kapasitas, atau metrik perkembangan yang relevan.

Tidak semua halaman harus menampilkan keenam lapisan secara identik. Urutan dan proporsinya mengikuti aktivitas modul.

## 3. Environment canvas

Environment canvas adalah pembeda penting dari halaman dashboard generik.

### Aturan

- Background harus memiliki hubungan semantik dengan aktivitas modul.
- Image/scene harus memiliki focal point dan ruang yang cukup untuk konten overlay.
- Gunakan scrim atau gradient overlay untuk memastikan teks terbaca pada semua area.
- Hindari background yang terlalu ramai di belakang teks, grafik, atau kontrol.
- Scene tidak boleh menyatakan kepemilikan fasilitas atau keberadaan NPC yang tidak didukung oleh game state.
- Gunakan crop responsif dan focal position yang dapat disetel untuk mobile.
- Jangan memaksa satu gambar yang sama ke semua modul hanya demi konsistensi.

### Asset yang tersedia

| Modul/konteks | Asset repository yang dapat dievaluasi |
|---|---|
| Career / executive workspace | src/assets/images/banner_executive_boardroom_1798187269214.jpg |
| Operations / logistics | src/assets/images/banner_operations_logistics_1798187266334.jpg |
| Corporate finance | src/assets/images/banner_corporate_finance_1798187267276.jpg |
| Wealth / Core | src/assets/images/hero_wealth_core_1798100573803.jpg |
| Infrastructure | src/assets/images/banner_essential_infrastructure_1798187268958.jpg |
| Research | src/assets/images/banner_research_quantum_1798187267063.jpg |
| Prestige | src/assets/images/banner_prestige_ascension_1798187268538.jpg |

Aset di atas adalah inventaris yang sudah ada. Pemilihan final untuk tiap route tetap harus diperiksa secara visual; nama file tidak otomatis menjamin kesesuaian crop atau isi gambar.

## 4. HUD dan global chrome

HUD global menyajikan informasi yang diperlukan lintas modul. Informasi tersebut harus konsisten posisinya, mudah dipindai, dan tidak mendominasi scene.

- Global financial indicator tidak boleh mencampur Corp Cash dengan Personal Savings.
- World clock mengikuti world-time model yang ada.
- Notification badge harus berasal dari notifikasi nyata.
- Save state harus membedakan saved, saving, dan error bila ketiga kondisi tersedia.
- Search, help, menu, dan shell controls tetap mempertahankan kontrak navigasi dan aksesibilitas.
- Jangan menduplikasi seluruh shell di dalam setiap halaman modul.

Desktop tetap dapat menggunakan sidebar/workspace chrome yang sudah ada. Mobile tetap mempertahankan header dan bottom navigation kanonis. Scene modul berada di dalam boundary halaman, bukan membuat shell navigasi baru.

## 5. Contextual panels

Panel dipakai untuk membingkai situasi atau keputusan, bukan untuk membungkus semua elemen.

Panel yang diperbolehkan sesuai konteks:
- Supervisor briefing.
- Active shift status.
- Contract/client brief.
- Asset or business inspection.
- Market order/quote.
- Operational bottleneck.
- Investment decision.
- Corporate event.
- Risk and compliance review.

Hindari:
- kartu KPI identik yang diulang pada semua halaman;
- nested cards tanpa kebutuhan struktur;
- border emas tebal pada setiap elemen;
- glow dan pulse konstan pada nilai biasa;
- panel buram bertumpuk yang mengurangi kontras;
- ruang kosong besar yang tidak memiliki fungsi komposisi.

Gunakan komponen kanonis Unified UI System dan primitive IVX yang sudah tersedia. Jangan menciptakan library surface paralel.

## 6. Focal point dan hierarki

Setiap halaman harus memiliki satu fokus utama yang dapat dikenali dalam beberapa detik:

| Modul | Focal point yang diharapkan |
|---|---|
| Career | keadaan shift / briefing / status pekerjaan |
| Freelance | kontrak yang sedang dipilih atau dikerjakan |
| Core | kondisi keuangan pribadi dan keputusan aset |
| Empire | portofolio perusahaan atau peluang ekspansi |
| Operations | rantai operasi dan bottleneck yang sedang dipilih |
| Banking | produk/relasi bank atau keputusan finansial |
| Capital Markets | instrumen, order book, dan order action |
| Workforce | kondisi tenaga kerja, jadwal, dan operasional SDM |
| World Map | wilayah, node, atau corridor yang sedang diinspeksi |
| Research | branch/node riset dan prasyaratnya |

Urutan konten harus mengikuti prioritas tindakan. Data yang penting untuk mengambil keputusan tidak boleh diletakkan di bawah dekorasi atau panel sekunder yang panjang.

## 7. Warna, tipografi, ikon, dan motion

- Pertahankan token tema, font, dan ikon yang sudah ditentukan oleh Unified UI System dan Phase 2 Design System.
- Gunakan gold untuk primary action, state aktif, dan penekanan yang benar-benar penting; jangan memberi gold pada semua border dan teks.
- Status success, warning, critical, info, dan neutral harus memakai semantic state tokens yang sudah tersedia.
- Gunakan tabular numerals untuk nilai uang, waktu, jumlah, persentase, dan metrik yang terus berubah.
- Jangan menambahkan keluarga ikon kedua atau mengganti artwork yang sudah disetujui.
- Motion harus menjelaskan perubahan state, bukan sekadar membuat layar terus bergerak.
- Hormati setting animation quality dan prefers-reduced-motion.

Dokumen ini tidak menetapkan font family atau icon size baru. Semua perubahan tersebut tunduk pada design contract yang sudah ada.

## 8. Visual states

Minimal, sebuah modul interaktif harus merancang tampilan untuk keadaan yang relevan: Initial/unavailable, Ready/actionable, In progress, Completed, Blocked/prerequisite missing, Warning/risk, Error/rejected action, Empty/no data, dan Offline/stale information bila relevan.

Keadaan tidak boleh direpresentasikan hanya dengan warna. Gunakan label, ikon semantik, teks bantuan, dan status yang dapat dibaca assistive technology.

## 9. Mobile and desktop composition

### Mobile
- Scene dapat menjadi visual header utama, tetapi konten penting tidak boleh tenggelam jauh di bawahnya.
- Primary action harus berada dalam jangkauan yang wajar dan dapat ditemukan tanpa scroll yang tidak perlu.
- Fixed bottom navigation tidak boleh menutupi konten yang bisa dioperasikan.
- Safe-area inset dan tinggi viewport dinamis harus diperhitungkan.
- Teks boleh wrapping; jangan memotong briefing atau nama entitas demi mempertahankan tinggi kartu.
- Panel sekunder dapat berubah menjadi stack, bukan dikecilkan sampai tidak terbaca.

### Desktop
- Gunakan ruang horizontal untuk memisahkan scene/workspace, data kontekstual, dan inspector bila benar-benar membantu.
- Sidebar dan workspace toolbar mengikuti kontrak shell aplikasi.
- Scene boleh menggunakan komposisi wide, dengan inspector atau detail panel di sisi kanan.
- Hindari membentangkan teks naratif panjang sepanjang lebar layar.

## 10. Prinsip visual final

**Visual yang baik harus menjelaskan apa yang sedang terjadi, di mana pemain berada, apa yang dapat dilakukan, dan apa hasilnya.** Jika sebuah gambar tidak menambah konteks, orientasi, atau feedback, gambar tersebut hanya dekorasi dan perlu dievaluasi ulang.
