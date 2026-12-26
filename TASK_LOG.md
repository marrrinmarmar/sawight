# Log Tugas Proyek Sawight

Dokumen ini mencatat pekerjaan lanjutan yang sengaja belum dikerjakan agar dapat
dilanjutkan tanpa mengubah ruang lingkup implementasi saat ini.

## TASK-001 — Migrasi penyimpanan batch ke database bersama

- **Status:** Ditunda; Vercel Blob dipakai sementara untuk dashboard
- **Prioritas:** Tinggi sebelum penggunaan produksi/serverless
- **Konteks:** API integrasi dan dashboard menyimpan data di Vercel Blob pada
  deployment Vercel dan `data/batches.json` di lokal. Layanan analisis Python
  masih memakai PostgreSQL tabel `palm_batches` yang terpisah.
- **Tujuan:** Gunakan penyimpanan SQL persisten sebagai sumber data bersama bagi
  dashboard Next.js, API pencatatan, API pengujian mutu, dan layanan analisis.
- **Ruang lingkup saat dikerjakan:**
  1. Tetapkan koneksi dan skema SQL sebagai konfigurasi server yang aman.
  2. Migrasikan data batch yang sudah ada dari `data/batches.json` tanpa kehilangan data.
  3. Pindahkan operasi baca, buat, ubah status, hapus, dan statistik ke repository
     data SQL yang dipakai bersama.
  4. Pastikan API pencatatan dan mutu tetap menjaga alur
     `WAITING_LAB` -> `READY_WAREHOUSE`.
  5. Uji operasi setelah restart/deploy dan dokumentasikan backup serta rollback.
- **Kriteria selesai:** Data yang dikirim ESP melalui API tetap tersimpan setelah
  proses aplikasi dimulai ulang atau deployment baru, dan batch yang sama terlihat
  konsisten pada API serta dashboard.
- **Catatan:** Blob memberi penyimpanan persisten untuk deployment Vercel, tetapi
  belum menyatukan dashboard dengan tabel PostgreSQL layanan Python. Jangan gunakan
  filesystem deployment sebagai penyimpanan tahan lama.
- **Implementasi sementara Next.js:** Objek private Vercel Blob menyimpan tiap batch
  terpisah dan mengimpor `data/batches.json` satu kali. Hubungkan private Blob Store
  ke project Vercel; migrasi SQL bersama masih menjadi pekerjaan lanjutan.
