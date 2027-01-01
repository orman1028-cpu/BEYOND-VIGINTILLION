# 06 — Ergonomics, Accessibility & Responsive Gameplay

## 1. Definisi

**Ergonomi** adalah prinsip penyesuaian antarmuka dan interaksi dengan kemampuan, kebutuhan, serta konteks penggunaan manusia. **Ergonomis** adalah kata sifat untuk desain yang menerapkan prinsip tersebut.

Dalam web app gameplay, desain ergonomis membuat pemain dapat membaca situasi, mengambil keputusan, dan bertindak dengan nyaman, termasuk dalam sesi panjang. Beban yang dikurangi adalah kerepotan akibat antarmuka—bukan tantangan, risiko, atau kompleksitas strategis yang memang menjadi bagian gameplay.

## 2. Global Gameplay Interaction Standard

Prinsip berikut berlaku lintas Career, Freelance, Core, Empire, Operations, Banking, Capital Markets, Research, Workforce, dan seluruh modul lainnya:

1. **Immediate feedback:** setiap aksi memperlihatkan hasil terkonfirmasi, progres, status terblokir, atau alasan penolakan. UI tidak boleh mendahului hasil engine.
2. **Thumb reachability:** aksi primer memiliki hit area target minimal 44–48 CSS px dan ditempatkan pada zona jangkauan yang wajar di layar mobile.
3. **Minimal repetition:** satu aksi terkonfirmasi menyelesaikan tugas yang sama; cegah double tap, permintaan ganda, reward ganda, dan input repetitif tanpa nilai gameplay.
4. **Error prevention:** tindakan permanen, sulit dibatalkan, berisiko finansial material, penghapusan, reset, resign, dan perubahan kepemilikan harus memperlihatkan konsekuensi dan memerlukan konfirmasi.
5. **State visibility:** status, progres, prasyarat, dan waktu tersisa terlihat tanpa pemain harus mengingat atau membuka banyak panel.
6. **Consequence transparency:** biaya, manfaat, risiko, dampak saldo, dan efek jangka panjang ditampilkan sebelum keputusan.
7. **Consistency:** istilah, pola kontrol, posisi aksi, format angka, dan feedback mengikuti shared interaction patterns di seluruh modul.
8. **Player agency:** keputusan strategis tetap berada pada pemain; otomatisasi hanya menangani rutinitas dan administrasi yang tidak menambah keputusan bermakna.
9. **Error recovery:** kegagalan menjelaskan apa yang terjadi, apakah state berubah, alasan penolakan, dan langkah aman berikutnya.
10. **Honest simulation:** nilai aktual, estimasi, proyeksi, asumsi, dan rekomendasi dibedakan secara eksplisit.
11. **Session comfort:** dukung reduced motion, hindari flash/kedipan berulang, dan pertahankan keterbacaan pada sesi panjang.
12. **Offline continuity:** reload, background/resume, dan koneksi terputus tidak boleh menduplikasi reward atau menghasilkan state yang saling bertentangan.

Aturan ini mengurangi friction antarmuka, bukan kedalaman strategi, risiko ekonomi, atau tantangan inti permainan.

## 3. Touch ergonomics

Target produk untuk kontrol utama di perangkat sentuh:

- Target sentuh utama: 44–48 CSS px per sisi sebagai standar desain internal.
- Icon-only control harus memiliki area hit yang nyaman dan tidak hanya mengandalkan ukuran ikon visual.
- Beri jarak yang cukup antara aksi berisiko dan aksi umum.
- Letakkan aksi utama pada lokasi yang mudah dijangkau tanpa mengganggu navigation shell.
- Hindari meminta pemain mengetuk berulang kali jika satu aksi terkonfirmasi dapat menyelesaikan tugas.
- Tombol yang disabled harus menjelaskan penyebabnya bila pemain perlu memahami syarat.

Catatan satuan: Apple points, Android dp, dan CSS px adalah satuan platform berbeda. Target 44–48 CSS px di atas adalah target desain web, bukan konversi matematis dari satuan native.

## 4. WCAG and contrast

Minimum referensi aksesibilitas:

| Kriteria | Target |
|---|---|
| Text contrast, normal text | 4.5:1 minimum untuk WCAG AA |
| Text contrast, large text | 3:1 minimum untuk WCAG AA |
| Target size | Ikuti WCAG 2.2 SC 2.5.8: 24 × 24 CSS px minimum dengan pengecualian yang ditentukan; desain produk tetap menargetkan 44–48 CSS px untuk kontrol utama |
| Keyboard | Semua kontrol penting dapat dioperasikan tanpa pointer |
| Focus | Focus-visible mudah dikenali dan tidak tertutup overlay |
| Status | Tidak dibedakan dengan warna saja |
| Reduced motion | Preferensi pengguna untuk mengurangi gerakan harus dihormati |

Rasio harus diukur pada pasangan warna hasil render, termasuk hover, focus, disabled, overlay, dan teks di atas background gambar. Jangan menyatakan lulus hanya berdasarkan nilai token palette.

## 5. Readability for economic data

Game ini menampilkan nominal dan angka besar. Terapkan aturan:

- Gunakan tabular numerals untuk nominal, timer, persentase, dan nilai yang berubah.
- Gunakan satu formatter angka dan satu skala singkatan yang konsisten.
- Jangan mengganti angka secara tidak konsisten: misalnya 1.2M di satu modul, 1.200K di modul lain, tanpa alasan produk yang jelas.
- Lebar nilai angka harus stabil agar digit yang berubah tidak membuat layout bergeser.
- Jangan memotong digit signifikan atau menyembunyikan sign (minus/plus).
- Untuk nilai yang disingkat, sediakan cara melihat nilai lengkap pada detail/tooltip yang dapat diakses.
- Bedakan nilai saat ini, estimasi, asumsi, nilai historis, dan nilai proyeksi.
- Gunakan alignment yang memudahkan perbandingan, terutama pada tabel keuangan.

Angka raksasa adalah bagian identitas permainan; konsistensi dan presisi lebih penting daripada efek visual.

## 6. Cognitive ergonomics

Kurangi beban antarmuka dengan mengelompokkan informasi yang berkaitan, menampilkan konteks dan prasyarat sebelum tindakan, memperlihatkan biaya/manfaat/risiko secara seimbang, mempertahankan pola kontrol yang dikenal, menjaga istilah UI konsisten, memberi feedback setelah aksi, mempertahankan konteks, serta menghindari notifikasi berlebihan.

Jangan menghilangkan kedalaman strategi hanya agar pemain dapat menyelesaikan tindakan lebih cepat.

## 7. Error prevention

Konfirmasi diperlukan untuk aksi yang permanen atau sulit dibatalkan, menghapus/mereset data, mengubah kepemilikan atau status pekerjaan, menimbulkan transaksi material, atau menghasilkan konsekuensi besar yang tidak dapat dipulihkan.

Jangan meminta konfirmasi pada setiap tindakan kecil. Konfirmasi yang terlalu sering membuat pemain mengabaikan peringatan.

Setiap kegagalan perlu menjelaskan:
1. apa yang gagal;
2. apakah state berubah;
3. apa syarat yang belum terpenuhi;
4. tindakan aman berikutnya.

## 8. Long-session comfort

- Hindari kedipan atau flash berulang.
- Hindari continuous glow/pulse pada metrik biasa.
- Motion hanya dipakai untuk transisi state, feedback, atau orientasi.
- Hormati prefers-reduced-motion dan animation quality setting.
- Jangan memakai parallax kuat yang mengganggu pembacaan.
- Pertahankan kontras teks di atas scene images.
- Hindari terlalu banyak informasi mikro pada satu viewport.
- Beri ruang istirahat visual antara kelompok keputusan, bukan jarak kosong yang tidak produktif.

## 9. Responsive layout

| Viewport | Persyaratan |
|---|---|
| Mobile 360–430 px | Tidak ada horizontal overflow; scene dan kontrol utama tetap jelas; bottom nav tidak menutup konten |
| Tablet 600–1024 px | Panel dapat berubah menjadi dua kolom atau stack berdasarkan kebutuhan, bukan hanya scaling |
| Desktop 1280 px ke atas | Gunakan ruang horizontal untuk workspace, scene, dan inspector bila membantu keputusan |
| PWA | Header, safe area, viewport height, resume/reload, dan offline state harus diuji secara terpisah |

Mobile tidak boleh dianggap sebagai desktop yang diperkecil. Desktop juga tidak boleh sekadar memperlebar satu kolom mobile menjadi ruang kosong.

## 10. Interaction feedback

Setiap aksi penting harus menghasilkan feedback yang terlihat: success (perubahan state terkonfirmasi), progress (aktivitas berlangsung), blocked (prasyarat belum terpenuhi), rejected/error (engine menolak), completed (hasil tersimpan), dan stale/offline (batas sinkronisasi jelas).

Feedback visual tidak boleh mendahului keberhasilan transaksi. Animasi reward hanya boleh muncul setelah reward benar-benar dicatat.

## 11. Accessible content and controls

- Gunakan heading hierarchy semantik.
- Gunakan label kontrol yang dapat dibaca screen reader.
- Progress bar memiliki label dan nilai yang dapat diakses.
- Timer harus memiliki format teks yang jelas; pembaruan yang sangat sering tidak perlu diumumkan setiap detik ke screen reader.
- Ikon dekoratif disembunyikan dari accessibility tree; ikon yang bermakna memiliki accessible name.
- Modal/drawer mempertahankan focus management, Escape, dan focus restoration sesuai komponen bersama yang sudah ada.
- Status aktif, selesai, dan terblokir menggunakan teks selain warna.

## 12. Official reference standards

- W3C WCAG 2.2: https://www.w3.org/TR/WCAG22/
- WCAG 2.2 SC 1.4.3 Contrast (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- WCAG 2.2 SC 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- WCAG 2.2 SC 2.5.5 Target Size (Enhanced): https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html
- Apple Human Interface Guidelines — Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Android accessibility principles: https://developer.android.com/guide/topics/ui/accessibility
