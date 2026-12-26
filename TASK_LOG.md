# Log Tugas Proyek Sawight

Dokumen ini mencatat pekerjaan lanjutan yang sengaja belum dikerjakan agar dapat
dilanjutkan tanpa mengubah ruang lingkup implementasi saat ini.

## TASK-001 — Migrasi penyimpanan batch dari JSON ke SQL

- **Status:** Sebagian selesai; deployment dan penyatuan layanan Python masih pending
- **Prioritas:** Tinggi sebelum penggunaan produksi/serverless
- **Konteks:** API integrasi dan dashboard saat ini membaca/menulis
  PostgreSQL melalui tabel `sawight_batches` jika `DATABASE_URL` tersedia.
  Layanan analisis Python masih memakai tabel `palm_batches` yang terpisah.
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
- **Catatan:** Sampai migrasi selesai, gunakan JSON hanya pada lingkungan dengan
  disk persisten atau untuk pengujian; jangan menganggap filesystem serverless
  sebagai penyimpanan tahan lama.
- **Implementasi Next.js:** Operasi baca/tulis batch memakai PostgreSQL dan
  mengimpor `data/batches.json` saat tabel pertama kali kosong. Konfigurasikan
  `DATABASE_URL` pada deployment; penyatuan tabel dengan layanan Python masih
  menjadi pekerjaan lanjutan.
