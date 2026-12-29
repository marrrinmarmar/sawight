# Sawight DEMO

Dashboard operasional Pabrik Kelapa Sawit untuk pencatatan batch, uji mutu,
rekomendasi produk, gudang, dan pemantauan aktivitas dengan tampilan responsif
untuk desktop maupun perangkat mobile.

## Jalankan aplikasi

### Next.js

```powershell
npm install
npm run dev
```

Buka `http://localhost:3000`.

### Python AI (opsional, proses terpisah)

Di Windows, klik dua kali `ai-service\run-local.cmd`. Jendela terminal harus
tetap terbuka. API dan dokumentasi tersedia di:

- `http://127.0.0.1:8000/`
- `http://127.0.0.1:8000/docs`

Mode launcher lokal mengarahkan koneksi PostgreSQL ke port lokal yang tidak aktif.
Analisis tetap berjalan, tetapi laporan tidak disimpan ke PostgreSQL. Untuk
memakai database, siapkan environment database lalu jalankan FastAPI secara
manual; lihat [panduan AI service](./ai-service/README.md).

## Analisis dan Machine Learning

FastAPI memuat model lokal dari `ai-service/models/palm_classifier.joblib`.
Training dijalankan manual dengan `python train.py`: sumber data, jumlah sampel,
dan hasil training dicatat di halaman Log. Training menggunakan PostgreSQL jika
memiliki lebih dari lima baris yang tersedia; selain itu memakai `data/factory.json`.

Prediksi ML dicatat bersama sumber analisis. Saat ini rekomendasi utama tetap
dipilih oleh aturan Python; prediksi ML tidak menggantikan aturan tersebut.
Jika Python tidak tersedia, Next.js memakai fallback aturan TypeScript dan
mencatatnya sebagai fallback.

## Audit log

Halaman Log mencatat aktivitas batch, sumber analisis, penggunaan/prediksi ML,
training, dan gangguan sistem. Event dari Next.js dan Python disimpan sebagai
file JSON di `data/activity-logs/`. Halaman mendukung filter, pemilihan banyak
log, dan penghapusan terkonfirmasi; catatan aksi penghapusan tetap dipertahankan.

Mode role Super Admin saat ini hanya mengatur tampilan UI. Aplikasi belum
mengautentikasi pengguna atau membatasi endpoint log di server.

## Catatan penyimpanan

Batch dashboard, API, dan layanan Python menggunakan tabel PostgreSQL bersama
`sawight_batches`. Atur `DATABASE_URL` atau seluruh variabel `DB_*` di `.env.local`
untuk development. Saat koneksi pertama berhasil, aplikasi mengimpor
`data/batches.json` dan tabel Python lama `palm_batches` satu kali. Tanpa PostgreSQL
di development, Next.js tetap memakai `data/batches.json`; production memerlukan
PostgreSQL.

Dokumentasi API integrasi eksternal ada di [API.md](./API.md).
