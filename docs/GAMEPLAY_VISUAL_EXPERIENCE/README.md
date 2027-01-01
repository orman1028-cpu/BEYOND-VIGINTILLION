# Beyond Vigintillion — Gameplay & Visual Experience Specification

**Document set:** Gameplay model, visual experience, module blueprints, state architecture, ergonomics, and acceptance criteria  
**Version:** 1.0.0 · **Date:** 28 December 2026  
**Status:** Design baseline / implementation reference

## Purpose

Dokumen ini menetapkan cara Beyond Vigintillion harus terasa, terlihat, dan berperilaku sebagai **web-based simulation game**. Sasaran utamanya bukan meniru game konsol atau mengubah seluruh halaman menjadi scene 3D. Sasaran utamanya adalah mengubah keadaan dan aktivitas simulasi menjadi pengalaman visual yang kontekstual, dapat dipahami, dan dapat dioperasikan pemain.

Prinsip inti:

> **World → Situation → Interaction → Consequence → Progression.**

Pemain harus melihat konteks dunia permainan, memahami situasi yang sedang berlangsung, memilih tindakan, menerima konsekuensi yang berasal dari engine, dan melihat perkembangan yang tersimpan.

Dokumen ini melengkapi dokumen teknis yang sudah ada. Dokumen ini tidak menggantikannya.

## Hubungan dengan dokumen kanonis

| Dokumen yang sudah ada | Tanggung jawab |
|---|---|
| [Unified UI System](../UNIFIED_UI_SYSTEM.md) | Kontrak komponen bersama, surface, tombol, metrik, tipografi, ikon, dan pola dasar UI |
| [IVX Implementation Notes](../IVX_IMPLEMENTATION_NOTES.md) | Immersive Visual Experience, visual levels, asset catalog, adapter, scene registry, dan bukti data |
| [TWENTY 8 Career System](../TWENTY_8_CAREER_SYSTEM.md) | Aturan karier, shift, payroll, tabungan pribadi, promosi, dan transisi ke bisnis |
| [Information Architecture](../INFORMATION_ARCHITECTURE.md) | Navigasi kanonis, modul, label dinamis, dan deep link |
| [Global Corporate Universe](../GLOBAL_CORPORATE_UNIVERSE.md) | Dunia perusahaan fiktif, sektor, struktur, dan kalibrasi ekonomi |
| [Freelance Marketplace Architecture](../FREELANCE_MARKETPLACE_ARCHITECTURE.md) | Loop kontrak, escrow, skill, reputasi, dan payout freelance |
| [Premium Design System](../UI_UX_REFINEMENT/PHASE-2-PREMIUM-DESIGN-SYSTEM.md) | Kontrak preservasi visual dan tema |

Jika terjadi perbedaan antara dokumen desain ini dan perilaku aktual aplikasi, **kode domain dan engine pada branch yang sedang dikerjakan menjadi sumber kebenaran untuk kondisi implementasi**. Perbedaan tersebut harus dicatat dan diselaraskan; jangan mengubah aturan gameplay diam-diam hanya agar sesuai dengan mockup.

## Istilah normatif

- **WAJIB / MUST:** persyaratan yang harus dipenuhi.
- **DILARANG / MUST NOT:** perilaku yang tidak boleh dilakukan.
- **SEHARUSNYA / SHOULD:** standar yang diikuti kecuali ada alasan teknis yang dicatat.
- **DAPAT / MAY:** pilihan implementasi yang diizinkan.

## Isi paket

| File | Isi |
|---|---|
| [01 — Gameplay Experience Model](01_GAMEPLAY_EXPERIENCE_MODEL.md) | Klasifikasi gameplay web, MDA, gameplay loop, progression, dan player agency |
| [02 — Visual Experience System](02_VISUAL_EXPERIENCE_SYSTEM.md) | Visual canvas, HUD, scene composition, contextual panels, responsive composition, dan asset direction |
| [03 — TWENTY 8 Career Shift Specification](03_TWENTY_8_CAREER_SHIFT_SPEC.md) | Lifecycle shift, state tampilan, progres, CTA, payroll boundary, dan kondisi offline |
| [04 — Module Experience Blueprints](04_MODULE_EXPERIENCE_BLUEPRINTS.md) | Arahan pengalaman visual untuk Career, Freelance, Core, Empire, dan modul simulasi lain |
| [05 — State & Rendering Architecture](05_STATE_RENDERING_ARCHITECTURE.md) | Batas UI/engine/world simulation/persistence serta aturan sinkronisasi |
| [06 — Ergonomics, Accessibility & Responsive](06_ERGONOMICS_ACCESSIBILITY_RESPONSIVE.md) | Ergonomi gameplay web, target sentuh, aksesibilitas, angka besar, motion, dan layout |
| [07 — Visual QA & Acceptance](07_VISUAL_QA_ACCEPTANCE.md) | Checklist implementasi, screenshot matrix, pengujian state, dan gerbang penerimaan |
| [assets/](assets/) | Diagram SVG terpisah dari file Markdown |

## Visual reference

Diagram di dalam folder assets merupakan aset visual terpisah. Diagram tersebut dibuat sebagai spesifikasi dan ilustrasi, bukan bukti bahwa seluruh UI sudah diterapkan.

- ![Career shift states](assets/career-shift-states.svg)
- ![Gameplay progression journey](assets/gameplay-journey.svg)
- ![Layered experience architecture](assets/experience-architecture.svg)
- ![Interface composition anatomy](assets/interface-anatomy.svg)
- ![Module experience map](assets/module-experience-map.svg)

Aset visual lingkungan yang sudah ada di aplikasi tetap menjadi sumber gambar yang diprioritaskan. Contohnya:

- [Executive boardroom](../../src/assets/images/banner_executive_boardroom_1798187269214.jpg)
- [Operations logistics](../../src/assets/images/banner_operations_logistics_1798187266334.jpg)
- [Corporate finance](../../src/assets/images/banner_corporate_finance_1798187267276.jpg)
- [Wealth Core](../../src/assets/images/hero_wealth_core_1798100573803.jpg)
- [Essential infrastructure](../../src/assets/images/banner_essential_infrastructure_1798187268958.jpg)
- [Research environment](../../src/assets/images/banner_research_quantum_1798187267063.jpg)

## Batas pekerjaan

Paket ini adalah **design and gameplay specification**. Menambahkan dokumen ini tidak mengubah komponen, aturan ekonomi, data, save schema, navigasi, atau build. Implementasi wajib mengikuti acceptance gates pada dokumen 07 dan preservation contract di dokumen desain sistem yang sudah ada.
