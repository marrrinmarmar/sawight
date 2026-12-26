# Sawight Integration API

Panduan ini adalah titik masuk praktis untuk memakai API dari sistem lain. Endpoint
berjalan pada deployment Next.js yang sama dengan aplikasi.

## Konfigurasi

Atur environment variable di `.env.local` untuk lokal atau di pengaturan environment
deployment (misalnya Vercel), lalu redeploy:

| Variable | Wajib | Fungsi |
| --- | --- | --- |
| `SAWIGHT_API_KEY` | Ya | Kunci rahasia untuk mengakses kedua endpoint |
| `SAWIGHT_DEFAULT_LAB_ANALYST` | Tidak | Nama analis default, bawaan `Analis Integrasi API` |
| `SAWIGHT_COA_PREFIX` | Tidak | Awalan nomor COA, bawaan `COA/API` |
| `PYTHON_AI_URL` | Tidak | URL FastAPI; evaluator rule-based dipakai jika layanan Python tidak tersedia |
| `DATABASE_URL` | Ya di production* | Connection string PostgreSQL untuk penyimpanan batch persisten |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Alternatif `DATABASE_URL` | Parameter koneksi PostgreSQL yang juga dipakai layanan Python |

*Di Vercel, tambahkan `DATABASE_URL` atau kelima variabel `DB_*` pada **Project
Settings → Environment Variables**. Gunakan host PostgreSQL yang dapat diakses dari
Vercel; konfigurasi environment layanan Python tidak otomatis tersedia untuk Next.js.
Deploy ulang setelah mengatur variabel. Aplikasi membuat tabel `sawight_batches`
otomatis. Pada inisialisasi pertama, jika tabel masih kosong, batch dari
`data/batches.json` di deployment akan diimpor. User database harus punya izin
membuat tabel serta membaca dan mengubah data.
Untuk pengembangan lokal, `DATABASE_URL` boleh dikosongkan dan aplikasi tetap
menggunakan `data/batches.json`.

Buat kunci acak, misalnya dengan Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

API menolak konfigurasi key yang lebih pendek dari 32 karakter dengan status `503`.
Jangan simpan kunci asli di Git, source code, aplikasi browser, atau halaman embed.
API ini ditujukan untuk komunikasi server-ke-server melalui HTTPS. Untuk pemakaian
browser, buat proxy di backend milik integrator agar kunci tetap rahasia.
ESP32 dapat mengirim JSON langsung untuk prototipe, tetapi key yang ditanam di
firmware dapat diekstrak. Untuk perangkat yang dipasang di lapangan, gunakan
gateway backend atau siapkan autentikasi per perangkat sebelum distribusi luas.

Pengaturan endpoint, ukuran body maksimum, warna mutu yang diterima, analis default,
dan prefix COA dikelompokkan di `src/lib/integration-api.ts`.

## URL

Ganti host sesuai domain deployment:

```text
Produksi: https://sawight.vercel.app/api/integrations/v1
Lokal:    http://localhost:3000/api/integrations/v1
```

URL produksi hanya tersedia setelah kode ini dideploy dan `SAWIGHT_API_KEY` diatur
pada environment deployment.

Kirim header autentikasi pada setiap request:

```text
Authorization: Bearer <SAWIGHT_API_KEY>
Content-Type: application/json
```

Alternatif header: `x-api-key: <SAWIGHT_API_KEY>`.

## API 1 — Pencatatan batch

```http
POST /intake
```

Contoh body:

```json
{
  "batch_id": "LOT-20261225-1015",
  "lokasi_kebun": "Kebun Riau Afdeling 1 - Blok A-08",
  "tanggal_panen": "2026-12-25T02:00:00.000Z",
  "jam_masuk": "2026-12-25T10:00:00.000Z",
  "lama_penyimpanan_jam": 8,
  "berat_ton": 25.5
}
```

Wajib: `lokasi_kebun`, `lama_penyimpanan_jam` (angka >= 0), dan `berat_ton`
(angka > 0). `batch_id`, `tanggal_panen`, dan `jam_masuk` opsional. Jika ID tidak
dikirim, sistem membuat ID otomatis. Jika waktu masuk tidak dikirim, waktu server
digunakan.

Batch baru disimpan di PostgreSQL pada production dengan status `WAITING_LAB`.
Penyimpanan lokal memakai `data/batches.json` jika `DATABASE_URL` tidak diatur.

### Template JSON untuk ESP

Kirimkan body berikut sebagai `application/json`. Ganti nilai contoh dengan data
dari perangkat. Jika `batch_id` tidak dikirim, Sawight membuat ID dan
mengembalikannya pada `data.batch_id`.

```json
{
  "lokasi_kebun": "Kebun Riau Afdeling 1 - Blok A-08",
  "tanggal_panen": "2026-12-25T02:00:00.000Z",
  "jam_masuk": "2026-12-25T10:00:00.000Z",
  "lama_penyimpanan_jam": 8,
  "berat_ton": 25.5
}
```

Kirim ke `POST https://sawight.vercel.app/api/integrations/v1/intake` dengan
header `Authorization: Bearer <SAWIGHT_API_KEY>`. Simpan `data.batch_id` dari
respons untuk dipakai pada request pengujian mutu berikutnya.

## API 2 — Pengujian mutu

```http
POST /quality
```

Contoh body:

```json
{
  "batch_id": "LOT-20261225-1015",
  "warna": "Sangat Merah Kecoklatan",
  "viskositas_mPa_s": 45,
  "pH": 6.2,
  "kadar_ffa_percent": 2.1,
  "moisture_percent": 0.22,
  "lab_analyst": "Analis Integrasi"
}
```

Wajib: `batch_id`, `warna`, `viskositas_mPa_s` (angka >= 0), `pH` (0-14),
`kadar_ffa_percent` (0-100), dan `moisture_percent` (0-100).
`lab_analyst` opsional. Batch harus sudah dicatat dan masih berstatus `WAITING_LAB`.

Endpoint mengevaluasi data melalui Python AI (atau fallback rule-based), menyimpan
hasil mutu dan rekomendasi ke batch, menerbitkan nomor COA, lalu mengubah status
menjadi `READY_WAREHOUSE`. Batch yang tidak ditemukan menghasilkan 404; status batch
selain `WAITING_LAB` menghasilkan 409.

Template body untuk ESP atau integrator lain:

```json
{
  "batch_id": "LOT-20261225-1015",
  "warna": "Sangat Merah Kecoklatan",
  "viskositas_mPa_s": 45,
  "pH": 6.2,
  "kadar_ffa_percent": 2.1,
  "moisture_percent": 0.22,
  "lab_analyst": "ESP32 Lab Sensor"
}
```

Kirim ke `POST https://sawight.vercel.app/api/integrations/v1/quality` dengan
header autentikasi yang sama. Nilai `batch_id` harus berasal dari batch yang
belum diuji.

## Contoh PowerShell

Isi key pada environment terminal secara sementara, lalu kirim pencatatan:

```powershell
$headers = @{ Authorization = "Bearer $env:SAWIGHT_API_KEY" }
$intake = @{
  lokasi_kebun = "Kebun Riau Afdeling 1 - Blok A-08"
  lama_penyimpanan_jam = 8
  berat_ton = 25.5
} | ConvertTo-Json

$batch = Invoke-RestMethod `
  -Method Post `
  -Uri "https://sawight.vercel.app/api/integrations/v1/intake" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $intake
```

Gunakan ID yang dikembalikan (`$batch.data.batch_id`) untuk mengirim hasil uji:

```powershell
$quality = @{
  batch_id = $batch.data.batch_id
  warna = "Sangat Merah Kecoklatan"
  viskositas_mPa_s = 45
  pH = 6.2
  kadar_ffa_percent = 2.1
  moisture_percent = 0.22
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "https://sawight.vercel.app/api/integrations/v1/quality" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $quality
```

## Error umum

| HTTP | Arti |
| --- | --- |
| `400` | JSON atau field tidak valid |
| `401` | API key hilang atau salah |
| `404` | Batch tidak ditemukan |
| `409` | ID duplikat atau batch bukan antrean Lab |
| `413` | Body lebih besar dari batas konfigurasi |
| `503` | `SAWIGHT_API_KEY` belum dipasang atau panjangnya kurang dari 32 karakter |

Kedua endpoint memerlukan API key dan tidak membuka CORS untuk pemanggilan browser
langsung. Endpoint UI lama (`/api/batch`, `/api/analysis`, dan lainnya) tetap
terpisah dari kontrak integrasi ini.

## Status penyimpanan

API batch Next.js dan dashboard memakai tabel PostgreSQL `sawight_batches` jika
`DATABASE_URL` tersedia. `data/batches.json` hanya menjadi penyimpanan lokal dan
sumber impor awal saat tabel database masih kosong. Layanan Python yang menyimpan
hasil analisis ke tabel `palm_batches` masih terpisah dari tabel dashboard.

## API internal — Audit log

Endpoint berikut dipakai oleh halaman Log internal, bukan bagian dari kontrak
integrasi eksternal `/api/integrations/v1`:

```http
GET    /api/activity-logs
DELETE /api/activity-logs
```

`GET` mengembalikan paling banyak 500 event terbaru dari `data/activity-logs/`.
`DELETE` menerima ID log yang dipilih (maksimal 500 per request):

```json
{
  "ids": ["LOG-<timestamp>-<uuid>"]
}
```

Penghapusan mencakup hanya event dengan ID yang dikirim. UI meminta konfirmasi
sebelum mengirim request; event audit baru tetap mencatat bahwa penghapusan
terjadi. Mode Super Admin saat ini hanya pembatasan tampilan sisi client dan
endpoint ini belum memakai autentikasi server. Jangan mengekspos endpoint ini
ke jaringan publik sebelum menambahkan autentikasi dan otorisasi server-side.
