# Log Tugas Proyek Sawight

Dokumen ini mencatat pekerjaan lanjutan yang sengaja belum dikerjakan agar dapat
dilanjutkan tanpa mengubah ruang lingkup implementasi saat ini.

## TASK-001 — Migrasi penyimpanan batch ke database bersama

- **Status:** Implementasi lokal; menunggu konfigurasi koneksi dan uji Supabase
- **Prioritas:** Tinggi sebelum penggunaan produksi/serverless
- **Konteks:** PR #2 sebelumnya mengganti penyimpanan dashboard dari PostgreSQL
  ke Vercel Blob. Perubahan ini mengembalikan penyimpanan SQL bersama agar tidak
  bergantung pada layanan hosting tertentu. Python sebelumnya memakai tabel
  `palm_batches` yang terpisah.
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
- **Implementasi lokal:** Next.js dan Python sekarang memakai tabel
  `sawight_batches`; data dari JSON lokal dan tabel Python lama diimpor satu kali
  menggunakan penanda migrasi. Kredensial hanya dibaca dari environment.
- **Validasi tertunda:** Build/lint lokal dapat diuji tanpa secret, tetapi koneksi
  end-to-end ke Supabase baru dapat diverifikasi setelah pemilik mengisi
  `DATABASE_URL` di `.env.local` dan menjalankan smoke test.
- **Batas migrasi:** Kode dapat mengimpor JSON lokal dan tabel PostgreSQL legacy.
  Batch yang hanya tersimpan di Vercel Blob memerlukan export Blob terlebih dahulu;
  kode ini tidak dapat mengambil data dari store tanpa akses/kredensialnya.
