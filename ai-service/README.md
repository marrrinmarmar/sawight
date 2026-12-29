# Sawight AI Microservice (Python & ML)

Service mandiri untuk melatih model Machine Learning dan melayani webhook n8n secara real-time.

---

## 📁 Struktur Direktori

* **[app.py](./app.py)**: Server FastAPI untuk health check dan analisis batch.
* **[train.py](./train.py)**: Script pelatihan Scikit-Learn dari PostgreSQL atau `data/factory.json`.
* **[db.py](./db.py)**: Pengaturan koneksi SQLAlchemy / PostgreSQL.
* **[activity_log.py](./activity_log.py)**: Pencatatan event Python ke audit log JSON bersama.
* **`models/`**: Tempat file model terlatih (`palm_classifier.joblib`) disimpan.
* **[requirements.txt](./requirements.txt)**: Dependensi pustaka Python.

---

## 🚀 Cara Menjalankan

### 1. Buat Virtual Environment & Install Dependensi
```bash
cd ai-service
python -m venv venv

# Windows:
venv\Scripts\activate

# Install libraries:
pip install -r requirements.txt
```
`palm_classifier.joblib` saat ini dibuat dengan scikit-learn 1.9.1. Pertahankan versi ini saat memuat model; jika versi model berubah, latih ulang artefaknya dan sesuaikan pin dependensi.

### Menjalankan servis lokal di Windows tanpa perintah manual
Klik dua kali `run-local.cmd` dari folder `ai-service`. Script akan menyiapkan virtualenv dan dependensi bila diperlukan, menguji file model lokal, lalu menjalankan FastAPI. Biarkan jendela tetap terbuka dan buka `http://127.0.0.1:8000/docs`.

Mode lokal ini mengarahkan koneksi database ke localhost yang tidak aktif agar pengujian model tidak menyentuh database jaringan. Hasil analisis tetap dikembalikan, tetapi tidak disimpan ke PostgreSQL.

Aktivitas analisis, penggunaan ML, training, dan gangguan Python dicatat sebagai file JSON di `data/activity-logs/`, bersama log aktivitas aplikasi web. Halaman Log menampilkan aktivitas terbaru dan hasil prediksi ML yang benar-benar digunakan. Log ini adalah audit trail, bukan dataset training.

### 2. Atur Variabel Database
Untuk development, isi koneksi PostgreSQL di file root `.env.local` (file ini
diabaikan Git dan dipakai juga oleh Next.js):
```ini
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=require
```
Alternatifnya, isi seluruh `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, dan
`DB_PASSWORD`. Jangan commit nilai kredensial. Pada hosting, atur variable tersebut
sebagai environment variable server-side.

### 3. Latih Model ML (Membaca data historis PostgreSQL)
```bash
python train.py
```
*Script ini membaca data terverifikasi dari tabel bersama `sawight_batches` jika tersedia lebih dari lima baris; jika tidak, script memakai `data/factory.json`. Hasil training mencatat sumber dan jumlah sampel pada audit log, lalu menghasilkan `models/palm_classifier.joblib`.*

Model memprediksi kategori dan probabilitas. Pada implementasi saat ini, rekomendasi utama tetap dihasilkan oleh aturan di Python; prediksi ML dicatat dan ikut mengkalibrasi confidence, tetapi tidak menggantikan pemilihan rekomendasi berbasis aturan.

### 4. Jalankan Service Webhook untuk n8n
```bash
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```
Akses dokumentasi Swagger interaktif di: `http://localhost:8000/docs`

---

## 🔗 Integrasi dengan n8n
Di workflow n8n:
1. Pasang node **HTTP Request**.
2. **Method**: `POST`
3. **URL**: `http://localhost:8000/webhook/predict` (atau IP server AI Anda).
4. **Body Parameters**: Kirimkan JSON data batch (FFA, moisture, pH, warna, dll).
5. Output JSON akan otomatis berisi `primary_recommendation`, `confidence_score`, `ai_explanation`, dan `action_steps`.
