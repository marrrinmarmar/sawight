import os
import json
import joblib
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.metrics import classification_report

from db import fetch_training_data_from_db
from activity_log import write_activity_log

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
MODEL_PATH = os.path.join(MODEL_DIR, "palm_classifier.joblib")

NUMERIC_FEATURES = [
    "lama_penyimpanan_jam",
    "viskositas_mpa_s",
    "ph",
    "kadar_ffa_percent",
    "moisture_percent",
    "berat_ton",
]

CATEGORICAL_FEATURES = ["warna"]

def load_data():
    """
    Mengambil data dari PostgreSQL. Jika database belum siap,
    otomatis fallback menggunakan data sampel 'data/factory.json'.
    """
    df = None
    source = "postgresql"
    try:
        print("[DB] Mencoba mengambil dataset pelatihan dari PostgreSQL...")
        df = fetch_training_data_from_db()
        if len(df) > 5:
            print(f"[DB] Berhasil memuat {len(df)} data dari PostgreSQL.")
    except Exception as e:
        print(f"[WARN] Gagal membaca dari PostgreSQL ({e}). Menggunakan data fallback lokal.")

    if df is None or len(df) <= 5:
        json_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "factory.json"))
        with open(json_path, "r", encoding="utf-8") as f:
            records = json.load(f)
        df = pd.DataFrame(records)
        source = "data/factory.json"

    # Standarisasi seluruh nama kolom ke huruf kecil (lowercase)
    df.columns = [col.lower() for col in df.columns]

    # Pastikan tipe data numerik dikonversi ke float
    for col in NUMERIC_FEATURES:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)

    df.attrs["training_source"] = source
    return df

def train():
    write_activity_log(
        category="training",
        source="python",
        actor="Sawight Python AI Service",
        action="ML training started",
        target="palm_classifier.joblib",
        status="info",
        details="Training started; final source and sample count will be recorded on completion.",
    )

    source = "unknown"
    sample_count = 0
    try:
        df = load_data()
        source = str(df.attrs.get("training_source", "unknown"))

        target_col = "category"
        if target_col not in df.columns:
            raise ValueError(f"Kolom target '{target_col}' tidak ditemukan.")

        df = df.dropna(subset=[target_col])
        sample_count = len(df)
        X = df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
        y = df[target_col]

        preprocessor = ColumnTransformer(
            transformers=[
                ("num", StandardScaler(), NUMERIC_FEATURES),
                ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
            ]
        )

        model = Pipeline(
            steps=[
                ("preprocessor", preprocessor),
                ("classifier", RandomForestClassifier(n_estimators=100, random_state=42)),
            ]
        )

        if len(df) >= 10:
            X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
            model.fit(X_train, y_train)
            preds = model.predict(X_test)
            print("\n=== Laporan Evaluasi Model ===")
            print(classification_report(y_test, preds, zero_division=0))
        else:
            model.fit(X, y)
            print(f"[INFO] Model dilatih dengan {len(X)} sampel data.")

        os.makedirs(MODEL_DIR, exist_ok=True)
        joblib.dump(model, MODEL_PATH)
        print(f"[SUCCESS] Model tersimpan di: {MODEL_PATH}")
        write_activity_log(
            category="training",
            source="python",
            actor="Sawight Python AI Service",
            action="ML training completed",
            target="palm_classifier.joblib",
            status="success",
            details=f"Model dilatih dari {source} menggunakan {sample_count} sampel.",
            metadata={"training_source": source, "sample_count": sample_count},
        )
    except Exception as error:
        write_activity_log(
            category="training",
            source="python",
            actor="Sawight Python AI Service",
            action="ML training failed",
            target="palm_classifier.joblib",
            status="error",
            details="Training failed before producing a usable model artifact.",
            metadata={
                "training_source": source,
                "sample_count": sample_count,
                "error_type": type(error).__name__,
            },
        )
        raise

if __name__ == "__main__":
    train()
