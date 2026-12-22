# KS Scheduler — Jadwal Pelajaran SMP-TDP

PWA offline-first untuk menyusun jadwal pelajaran semester di Pesantren Kampung
Santri, menggantikan alur kerja dua berkas Excel:

`Struktur Kurikulum …xlsx` → `Jadwal Pelajaran …xlsb`

Alur: **Struktur Kurikulum → Formasi Guru → Pengampu → Scheduler → Cetak**.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # build produksi + service worker (PWA)
npm run preview    # pratinjau build produksi
```

Aplikasi menyimpan semua data di IndexedDB (autosave setiap perubahan) dan tetap
berfungsi penuh offline setelah kunjungan pertama. Backup/restore lewat
*Export/Import JSON* di menu Semester / Pengaturan.

## Alur kerja

1. **Semester** — buat/duplikat semester, atau impor dari dua berkas Excel
   sampel (`.xlsx` dan `.xlsb` didukung). Baris yang tak dikenali dilaporkan,
   tidak di-drop diam-diam.
2. **Data Master** — mapel (kode, alias, kategori, blok preferensi, *gabungan*),
   asatidzah (tipe Ustadz/Ustadzah/Tim, wali kelas, tugas tahfizh/lughoh),
   rombel.
3. **Struktur Kurikulum** — matriks JP mapel × rombel; total per rombel dicek
   terhadap target (44 JP). *Cetak untuk approval* menghasilkan dokumen
   pengajuan.
4. **Formasi Guru** — pilih guru per (mapel × rombel); JP diambil dari Struktur.
5. **Pengampu** — daftar vertikal per rombel, termasuk mapel *extra* (Jurnal,
   TIK, dst.) yang tidak ada di Struktur. Extra bisa di-📌 pin ke slot terakhir
   Sabtu.
6. **Scheduler** — grid hari × jam × rombel. *⚡ Generate* menjalankan solver di
   Web Worker; sel bisa dipindah drag & drop atau lewat menu klik; kuota &
   bentrok tampil live.
7. **Cetak Jadwal** — Jadwal Kelas (per rombel), Jadwal Asatidzah (per guru),
   dan Rekap harian — dengan kop, jam, baris JELAJAH, sel hitam untuk slot yang
   tidak ada (Jum'at jam 7–8, Sabtu jam 8), rekap JP, dan blok tanda tangan.
   Cetak ke PDF lewat dialog print browser.
8. **Arsip** — tombol 📦 Arsipkan di Struktur Kurikulum & Cetak Jadwal membekukan
   dokumen apa adanya (HTML + logo inline) beserta berkas status semester (.json).
   Mengarsip otomatis membekukan data master semester (guru/mapel/rombel/branding)
   sehingga perubahan personel di masa depan tidak mengubah riwayat. Kelola arsip
   di kartu "Arsip Semester" (Lihat / Unduh .html / Unduh .json / catatan / Hapus);
   berkas .json bisa diimpor kembali sebagai semester beku baru.

## Struktur waktu (per semester)

- Panjang JP berlaku global (mis. 35 menit), durasi Tahfizh terpisah (30 menit).
- Slot pelajaran: default global (6/hari) + **override per hari**
  (JUM'AT: 4, SABTU: 5 → berakhir 11:20). Mekanisme yang sama juga mengatur
  posisi slot Tahfizh.
- Jelajah didefinisikan sekali ("setelah pelajaran ke-2, 25 menit") dan berlaku
  untuk semua hari.
- Semua waktu diderivasi dari parameter di atas — mengubah satu angka
  memperbarui seluruh grid dan semua dokumen cetak.

## Aturan penjadwalan

- **Kuota**: Σ JP assignment per rombel harus pas dengan jumlah slot fisik
  (default 33/minggu = 32 JP kurikulum + 1 Jurnal). Tidak ada slot "hantu".
- **Bentrok**: satu guru tidak bisa mengajar dua rombel di slot yang sama —
  kecuali mapel ber-*gabungan* (`jointOk`, mis. Penjas & TIK) yang memang
  digabung lintas rombel, dan guru bertipe *Tim* (Tim Tahfidz).
- **Pin**: assignment bisa dikunci ke slot tertentu (`pinnedSlots`); sel hasil
  solver juga bisa dikunci manual (🔒) agar tidak dipindah solver berikutnya.
- Kegagalan solver (blok tak terpasang, bentrok) selalu **dilaporkan eksplisit**,
  tidak disembunyikan.

## Impor Excel

- `Kode` → guru & mapel (alias/normalisasi nama: `X`/`X-A`/`XA`,
  `Ilmu Pengetahuan Alam`↔`IPA`, dst.).
- `Struktur … Jenjang` → matriks kurikulum.
- `Formasi …` / `Pengampu` → assignment (Pengampu menimpa Formasi per
  mapel×rombel; extra hanya ada di Pengampu).
- `Scheduler` → sel jadwal sebagai sel terkunci.

## Stack

Vite + React + TypeScript · vite-plugin-pwa (Workbox) · Dexie/IndexedDB ·
Zustand · SheetJS (`xlsx`, membaca `.xlsb`) · solver CSP di Web Worker
(pemisahan blok, preferensi beda-hari, min-conflicts + evict-and-swap).
