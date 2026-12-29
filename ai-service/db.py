import json
import os
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv
import pandas as pd
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL

load_dotenv()
load_dotenv(Path(__file__).resolve().parents[1] / ".env.local")

database_engine = None


def get_engine():
    """Create the shared PostgreSQL engine from server-only environment settings."""
    global database_engine
    if database_engine is not None:
        return database_engine

    database_url = os.getenv("DATABASE_URL", "").strip()
    if database_url:
        if database_url.startswith("postgres://"):
            database_url = "postgresql://" + database_url[len("postgres://"):]
        database_engine = create_engine(database_url, pool_pre_ping=True)
        return database_engine

    host = os.getenv("DB_HOST", "").strip()
    port_value = os.getenv("DB_PORT", "").strip()
    database = os.getenv("DB_NAME", "").strip()
    user = os.getenv("DB_USER", "").strip()
    password = os.getenv("DB_PASSWORD", "")
    values = (host, port_value, database, user, password)
    if not any(values):
        raise RuntimeError("Atur DATABASE_URL atau variabel DB_HOST, DB_PORT, DB_NAME, DB_USER, dan DB_PASSWORD.")
    if not all(values):
        raise RuntimeError("Konfigurasi PostgreSQL tidak lengkap. Periksa seluruh variabel DB_*.")
    try:
        port = int(port_value)
    except ValueError as error:
        raise RuntimeError("DB_PORT harus berupa angka port yang valid.") from error
    if port < 1 or port > 65535:
        raise RuntimeError("DB_PORT harus berada pada rentang 1-65535.")

    database_engine = create_engine(
        URL.create(
            "postgresql+psycopg2",
            username=user,
            password=password,
            host=host,
            port=port,
            database=database,
        ),
        pool_pre_ping=True,
    )
    return database_engine


def _iso_value(value):
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value) if value is not None else None


def _legacy_batch(row):
    number_fields = (
        "lama_penyimpanan_jam",
        "viskositas_mPa_s",
        "pH",
        "kadar_ffa_percent",
        "moisture_percent",
        "berat_ton",
        "confidence_score",
        "estimated_value_idr",
        "co2_reduction_kg",
    )
    batch = {
        "batch_id": row["batch_id"],
        "lokasi_kebun": row["lokasi_kebun"] or "Kebun Sawit",
        "tanggal_panen": _iso_value(row["tanggal_panen"]),
        "track_type": row["track_type"] or "PENDING",
        "category": row["category"] or "MENUNGGU_LAB",
        "primary_recommendation": row["primary_recommendation"] or "-",
        "alternate_recommendation": row["alternate_recommendation"] or "-",
        "ai_explanation": row["ai_explanation"] or "",
        "action_steps": row["action_steps"] or [],
        "status": "READY_WAREHOUSE" if row["category"] else "WAITING_LAB",
        "created_at": _iso_value(row["created_at"]) or datetime.now(timezone.utc).isoformat(),
        "details": {
            "estimated_value_idr": row["estimated_value_idr"] or 0,
            "co2_reduction_kg": row["co2_reduction_kg"] or 0,
        },
    }
    for field in number_fields:
        batch[field] = row[field] or 0
    batch["warna"] = row["warna"] or "Belum Diuji"
    if row["action_steps"] and isinstance(row["action_steps"], str):
        batch["action_steps"] = json.loads(row["action_steps"])
    return batch

def init_db():
    """
    Membuat tabel batch bersama dan memindahkan baris dari tabel Python lama satu kali.
    """
    engine = get_engine()
    with engine.begin() as conn:
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS sawight_batches (
                batch_id TEXT PRIMARY KEY,
                batch_data JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL
            )
        """))
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS sawight_migrations (
                name TEXT PRIMARY KEY,
                completed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """))
        conn.execute(text("SELECT pg_advisory_xact_lock(821946271)"))
        migrated = conn.execute(
            text("SELECT 1 FROM sawight_migrations WHERE name = :name"),
            {"name": "legacy-palm-batches-v1"},
        ).first()
        if not migrated:
            has_legacy_table = conn.execute(
                text("SELECT to_regclass('public.palm_batches') IS NOT NULL")
            ).scalar_one()
            if has_legacy_table:
                legacy_rows = conn.execute(text(
                    "SELECT * FROM public.palm_batches ORDER BY created_at, batch_id"
                )).mappings()
                for row in legacy_rows:
                    batch = _legacy_batch(row)
                    conn.execute(
                        text("""
                            INSERT INTO sawight_batches (batch_id, batch_data, created_at)
                            VALUES (:batch_id, CAST(:batch_data AS jsonb), :created_at)
                            ON CONFLICT (batch_id) DO NOTHING
                        """),
                        {
                            "batch_id": batch["batch_id"],
                            "batch_data": json.dumps(batch),
                            "created_at": batch["created_at"],
                        },
                    )
            conn.execute(
                text("INSERT INTO sawight_migrations (name) VALUES (:name) ON CONFLICT DO NOTHING"),
                {"name": "legacy-palm-batches-v1"},
            )
    print("[DB] Tabel bersama 'sawight_batches' siap di PostgreSQL.")

def save_batch_to_db(report_data: dict):
    """
    Menyimpan hasil analisis Python ke tabel batch bersama dengan dashboard.
    """
    details = report_data.get("details") or {}
    batch_id = report_data.get("batch_id")
    if not isinstance(batch_id, str) or not batch_id:
        raise ValueError("Hasil analisis harus memiliki batch_id.")

    batch = {
        "batch_id": batch_id,
        "lokasi_kebun": details.get("lokasi_kebun", "Kebun Sawit"),
        "tanggal_panen": details.get("tanggal_panen"),
        "lama_penyimpanan_jam": details.get("lama_penyimpanan_jam", 0),
        "warna": details.get("warna", "Belum Diuji"),
        "viskositas_mPa_s": details.get("viskositas_mPa_s", 0),
        "pH": details.get("pH", 0),
        "kadar_ffa_percent": details.get("kadar_ffa_percent", 0),
        "moisture_percent": details.get("moisture_percent", 0),
        "berat_ton": details.get("berat_ton", 0),
        "track_type": report_data.get("track_type", "PENDING"),
        "category": report_data.get("category", "MENUNGGU_LAB"),
        "primary_recommendation": report_data.get("primary_recommendation", "-"),
        "alternate_recommendation": report_data.get("alternate_recommendation", "-"),
        "confidence_score": report_data.get("confidence_score", 0),
        "ai_explanation": report_data.get("ai_explanation", ""),
        "action_steps": report_data.get("action_steps", []),
        "status": "READY_WAREHOUSE",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "details": details,
    }

    engine = get_engine()
    with engine.begin() as conn:
        conn.execute(
            text("""
                INSERT INTO sawight_batches (batch_id, batch_data, created_at)
                VALUES (:batch_id, CAST(:batch_data AS jsonb), :created_at)
                ON CONFLICT (batch_id) DO UPDATE
                SET batch_data = sawight_batches.batch_data ||
                                 (EXCLUDED.batch_data - 'created_at')
            """),
            {
                "batch_id": batch_id,
                "batch_data": json.dumps(batch),
                "created_at": batch["created_at"],
            },
        )
    print(f"[DB] Batch {batch_id} berhasil disimpan ke PostgreSQL!")

def fetch_training_data_from_db() -> pd.DataFrame:
    """
    Mengambil data historis batch yang telah diverifikasi dari PostgreSQL
    sebagai dataset pelatihan Machine Learning.
    """
    init_db()
    query = """
        SELECT
            NULLIF(batch_data->>'lama_penyimpanan_jam', '')::numeric AS lama_penyimpanan_jam,
            batch_data->>'warna' AS warna,
            NULLIF(batch_data->>'viskositas_mPa_s', '')::numeric AS viskositas_mPa_s,
            NULLIF(batch_data->>'pH', '')::numeric AS pH,
            NULLIF(batch_data->>'kadar_ffa_percent', '')::numeric AS kadar_ffa_percent,
            NULLIF(batch_data->>'moisture_percent', '')::numeric AS moisture_percent,
            NULLIF(batch_data->>'berat_ton', '')::numeric AS berat_ton,
            batch_data->>'category' AS category
        FROM sawight_batches
        WHERE batch_data->>'category' IS NOT NULL
          AND batch_data->>'category' <> 'MENUNGGU_LAB';
    """
    engine = get_engine()
    df = pd.read_sql(query, engine)
    return df
