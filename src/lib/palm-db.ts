/**
 * PalmQual-AI - Database Persistence Layer (TypeScript port)
 * PostgreSQL-backed repository with a local JSON fallback for development.
 * Mirrors backend/db.js from the original Express implementation.
 */

import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { writeActivityLog } from "./activity-log";
import { evaluateRuleBased, type PalmEvaluation, type PalmParams } from "./palm-engine";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "batches.json");
const JSON_MIGRATION = "legacy-json-batches-v1";
const PYTHON_MIGRATION = "legacy-palm-batches-v1";
let databasePool: Pool | null | undefined;
let databaseReady: Promise<void> | null = null;

export type PalmBatch = {
  batch_id: string;
  lokasi_kebun: string;
  tanggal_panen: string;
  jam_masuk?: string;
  lama_penyimpanan_jam: number;
  warna: string;
  viskositas_mPa_s: number;
  pH: number;
  kadar_ffa_percent: number;
  moisture_percent: number;
  berat_ton: number;
  track_type: string;
  category: string;
  primary_recommendation: string;
  alternate_recommendation: string;
  confidence_score: number;
  ai_explanation: string;
  action_steps: string[];
  status: string; // "WAITING_LAB" | "READY_WAREHOUSE" | "DISPATCHED" | custom text
  created_at: string;
  lab_tested_at?: string;
  lab_analyst?: string;
  lab_certificate_no?: string;
  dispatched_at?: string;
  dispatch_destination?: string;
  dispatch_notes?: string;
  details?: Partial<PalmEvaluation["details"]>;
};

export type PalmStats = {
  total_batches: number;
  total_tonnage: number;
  avg_ffa: number;
  avg_hold_time: number;
  distribution: {
    cpo_default: number;
    bio_eco_friendly: number;
    other_products: number;
    cpo_percent: number;
    bio_percent: number;
    other_percent: number;
  };
};

function loadBatches(): PalmBatch[] {
  try {
    if (!fs.existsSync(DB_FILE)) return [];
    const raw = fs.readFileSync(DB_FILE, "utf8");
    return JSON.parse(raw) as PalmBatch[];
  } catch (err) {
    console.error("[DB Load Error] Reverting to empty store:", err);
    return [];
  }
}

function saveBatches(batches: PalmBatch[]): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(batches, null, 2), "utf8");
    return true;
  } catch (err) {
    console.error("[DB Save Error]:", err);
    return false;
  }
}

function persistBatches(batches: PalmBatch[]) {
  if (!saveBatches(batches)) {
    throw new Error("Gagal menyimpan perubahan ke data/batches.json.");
  }
}

function readLegacyBatches(): PalmBatch[] {
  if (!fs.existsSync(DB_FILE)) return [];
  const parsed: unknown = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("data/batches.json harus berisi array batch.");
  }
  return parsed as PalmBatch[];
}

function getDatabasePool(): Pool | null {
  if (databasePool !== undefined) return databasePool;

  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString) {
    databasePool = new Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
    return databasePool;
  }

  const host = process.env.DB_HOST?.trim();
  const portValue = process.env.DB_PORT?.trim();
  const database = process.env.DB_NAME?.trim();
  const user = process.env.DB_USER?.trim();
  const password = process.env.DB_PASSWORD;
  const port = Number(portValue);
  const values = [host, portValue, database, user, password];
  const hasAnyDbSetting = values.some((value) => value !== undefined && value !== "");
  const hasCompleteDbSettings =
    Boolean(host && portValue && database && user && password) &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535;

  if (hasAnyDbSetting && !hasCompleteDbSettings) {
    throw new Error(
      "Konfigurasi PostgreSQL tidak lengkap. Atur DATABASE_URL atau DB_HOST, DB_PORT, DB_NAME, DB_USER, dan DB_PASSWORD."
    );
  }

  if (hasCompleteDbSettings) {
    databasePool = new Pool({
      host,
      port,
      database,
      user,
      password,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });
    return databasePool;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Atur DATABASE_URL atau variabel DB_HOST, DB_PORT, DB_NAME, DB_USER, dan DB_PASSWORD untuk PostgreSQL production."
    );
  }

  databasePool = null;
  return databasePool;
}

function legacyPythonBatch(row: Record<string, unknown>): PalmBatch {
  const numberValue = (value: unknown) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const textValue = (value: unknown, fallback: string) =>
    typeof value === "string" && value ? value : fallback;
  const dateValue = (value: unknown) => {
    if (value instanceof Date) return value.toISOString();
    return textValue(value, new Date().toISOString());
  };

  return {
    batch_id: textValue(row.batch_id, ""),
    lokasi_kebun: textValue(row.lokasi_kebun, "Kebun Sawit"),
    tanggal_panen: dateValue(row.tanggal_panen),
    lama_penyimpanan_jam: numberValue(row.lama_penyimpanan_jam),
    warna: textValue(row.warna, "Belum Diuji"),
    viskositas_mPa_s: numberValue(row.viskositas_mPa_s),
    pH: numberValue(row.pH),
    kadar_ffa_percent: numberValue(row.kadar_ffa_percent),
    moisture_percent: numberValue(row.moisture_percent),
    berat_ton: numberValue(row.berat_ton),
    track_type: textValue(row.track_type, "PENDING"),
    category: textValue(row.category, "MENUNGGU_LAB"),
    primary_recommendation: textValue(row.primary_recommendation, "-"),
    alternate_recommendation: textValue(row.alternate_recommendation, "-"),
    confidence_score: numberValue(row.confidence_score),
    ai_explanation: textValue(row.ai_explanation, ""),
    action_steps: Array.isArray(row.action_steps) ? row.action_steps as string[] : [],
    status: row.category ? "READY_WAREHOUSE" : "WAITING_LAB",
    created_at: dateValue(row.created_at),
    details: {
      estimated_value_idr: numberValue(row.estimated_value_idr),
      co2_reduction_kg: numberValue(row.co2_reduction_kg),
    },
  };
}

async function initializeDatabase(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sawight_batches (
      batch_id TEXT PRIMARY KEY,
      batch_data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sawight_migrations (
      name TEXT PRIMARY KEY,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(821946271)");

    const { rows: migrationRows } = await client.query<{ name: string }>(
      "SELECT name FROM sawight_migrations"
    );
    const completed = new Set(migrationRows.map((row) => row.name));

    if (!completed.has(PYTHON_MIGRATION)) {
      const { rows: legacyTableRows } = await client.query<{ table_name: string | null }>(
        "SELECT to_regclass('public.palm_batches') AS table_name"
      );
      if (legacyTableRows[0]?.table_name) {
        const { rows } = await client.query<Record<string, unknown>>(
          "SELECT * FROM public.palm_batches ORDER BY created_at, batch_id"
        );
        for (const row of rows) {
          const batch = legacyPythonBatch(row);
          if (!batch.batch_id) continue;
          await client.query(
            `INSERT INTO sawight_batches (batch_id, batch_data, created_at)
             VALUES ($1, $2::jsonb, $3)
             ON CONFLICT (batch_id) DO NOTHING`,
            [batch.batch_id, JSON.stringify(batch), batch.created_at]
          );
        }
      }
      await client.query(
        "INSERT INTO sawight_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
        [PYTHON_MIGRATION]
      );
    }

    if (!completed.has(JSON_MIGRATION)) {
      for (const batch of readLegacyBatches()) {
        await client.query(
          `INSERT INTO sawight_batches (batch_id, batch_data, created_at)
           VALUES ($1, $2::jsonb, $3)
           ON CONFLICT (batch_id) DO NOTHING`,
          [batch.batch_id, JSON.stringify(batch), batch.created_at || new Date().toISOString()]
        );
      }
      await client.query(
        "INSERT INTO sawight_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
        [JSON_MIGRATION]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function ensureDatabase(pool: Pool): Promise<void> {
  if (!databaseReady) {
    databaseReady = initializeDatabase(pool).catch((error: unknown) => {
      databaseReady = null;
      throw error;
    });
  }
  await databaseReady;
}

async function insertBatch(batch: PalmBatch): Promise<void> {
  const pool = getDatabasePool();
  if (!pool) {
    const batches = loadBatches();
    batches.unshift(batch);
    persistBatches(batches);
    return;
  }

  await ensureDatabase(pool);
  await pool.query(
    `INSERT INTO sawight_batches (batch_id, batch_data, created_at)
     VALUES ($1, $2::jsonb, $3)`,
    [batch.batch_id, JSON.stringify(batch), batch.created_at]
  );
}

async function getAll(): Promise<PalmBatch[]> {
  const pool = getDatabasePool();
  if (!pool) return loadBatches();

  await ensureDatabase(pool);
  const { rows } = await pool.query<{ batch_data: PalmBatch }>(
    "SELECT batch_data FROM sawight_batches ORDER BY created_at DESC, batch_id DESC"
  );
  return rows.map((row) => row.batch_data);
}

async function getById(batchId: string): Promise<PalmBatch | null> {
  const pool = getDatabasePool();
  if (!pool) return loadBatches().find((batch) => batch.batch_id === batchId) || null;

  await ensureDatabase(pool);
  const { rows } = await pool.query<{ batch_data: PalmBatch }>(
    "SELECT batch_data FROM sawight_batches WHERE batch_id = $1",
    [batchId]
  );
  return rows[0]?.batch_data ?? null;
}

async function create(data: PalmParams & Partial<PalmBatch>, evaluation: PalmEvaluation): Promise<PalmBatch> {
  // Pertahankan batch_id dari data atau evaluasi, jika kosong buat dengan format standar LOT-YYYYMMDD-HHMM
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
  const timeStr = String(now.getHours()).padStart(2, "0") + String(now.getMinutes()).padStart(2, "0");
  const batch_id = data.batch_id || evaluation.batch_id || `LOT-${dateStr}-${timeStr}`;

  const newBatch: PalmBatch = {
    batch_id,
    lokasi_kebun: data.lokasi_kebun || "Kebun PKS Sawit Makmur",
    tanggal_panen: data.tanggal_panen || new Date().toISOString(),
    jam_masuk: data.jam_masuk || new Date().toISOString(),
    lama_penyimpanan_jam: Number(data.lama_penyimpanan_jam) || 0,
    warna: data.warna || "Sangat Merah Kecoklatan",
    viskositas_mPa_s: Number(data.viskositas_mPa_s) || 45,
    pH: Number(data.pH) || 6.0,
    kadar_ffa_percent: Number(data.kadar_ffa_percent) || 2.0,
    moisture_percent: Number(data.moisture_percent) || 0.2,
    berat_ton: Number(data.berat_ton) || 25.0,
    track_type: evaluation.track_type,
    category: evaluation.category,
    primary_recommendation: evaluation.primary_recommendation,
    alternate_recommendation: evaluation.alternate_recommendation,
    confidence_score: evaluation.confidence_score,
    ai_explanation: evaluation.ai_explanation,
    action_steps: evaluation.action_steps,
    status: data.status || `READY_WAREHOUSE`,
    created_at: new Date().toISOString(),
    details: evaluation.details,
  };

  await insertBatch(newBatch);
  writeActivityLog({
    category: "batch",
    source: "nextjs",
    actor: "Aplikasi Web",
    action: "Batch dibuat dan dialokasikan",
    target: newBatch.batch_id,
    status: "success",
    details: `${newBatch.category}: ${newBatch.primary_recommendation}`,
    metadata: {
      analysis_source: evaluation.details.analysis_source ?? "unknown",
      ml_used: evaluation.details.ml_used ?? false,
      ml_predicted_category: evaluation.details.ml_predicted_category ?? null,
      ml_confidence_percent: evaluation.details.ml_confidence_percent ?? null,
    },
  });
  return newBatch;
}

async function createFromPengelola(data: {
  batch_id?: string;
  lokasi_kebun: string;
  tanggal_panen?: string;
  jam_masuk: string;
  berat_ton: number;
  lama_penyimpanan_jam: number;
}): Promise<PalmBatch> {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
  const timeStr = String(now.getHours()).padStart(2, "0") + String(now.getMinutes()).padStart(2, "0");
  const batch_id = data.batch_id?.trim() || `LOT-${dateStr}-${timeStr}`;

  const newBatch: PalmBatch = {
    batch_id,
    lokasi_kebun: data.lokasi_kebun || "PKS Sawit Intake - Line 1",
    tanggal_panen: data.tanggal_panen || data.jam_masuk || new Date().toISOString(),
    jam_masuk: data.jam_masuk || new Date().toISOString(),
    lama_penyimpanan_jam: Number(data.lama_penyimpanan_jam) || 0,
    warna: "Belum Diuji",
    viskositas_mPa_s: 0,
    pH: 0,
    kadar_ffa_percent: 0,
    moisture_percent: 0,
    berat_ton: Number(data.berat_ton) || 0,
    track_type: "PENDING",
    category: "MENUNGGU_LAB",
    primary_recommendation: "Menunggu Pengujian Lab & Validasi Mutu",
    alternate_recommendation: "-",
    confidence_score: 0,
    ai_explanation: "Bahan cair baru masuk dari ekstraksi pengelola. Mengantre untuk pengujian lab (pH, FFA, viskositas).",
    action_steps: [
      "Ambil sampel representatif dari tangki penampung sementara.",
      "Lakukan pengujian pH, FFA, kadar air (moisture), dan viskositas di Lab.",
      "Input hasil pengujian lab untuk alokasi otomatis AI."
    ],
    status: "WAITING_LAB",
    created_at: new Date().toISOString(),
  };

  await insertBatch(newBatch);
  writeActivityLog({
    category: "batch",
    source: "nextjs",
    actor: "Aplikasi Web",
    action: "Batch intake dibuat",
    target: newBatch.batch_id,
    status: "success",
    details: `Batch masuk antrean Lab dengan status ${newBatch.status}.`,
  });
  return newBatch;
}

async function updateBatch(batchId: string, patch: Partial<PalmBatch>): Promise<PalmBatch | null> {
  let previous: PalmBatch | null = null;
  let updated: PalmBatch | null = null;
  const pool = getDatabasePool();

  if (!pool) {
    const batches = loadBatches();
    const index = batches.findIndex((batch) => batch.batch_id === batchId);
    if (index === -1) return null;
    previous = batches[index];
    updated = { ...previous, ...patch };
    batches[index] = updated;
    persistBatches(batches);
  } else {
    await ensureDatabase(pool);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<{ batch_data: PalmBatch }>(
        "SELECT batch_data FROM sawight_batches WHERE batch_id = $1 FOR UPDATE",
        [batchId]
      );
      if (!rows[0]) {
        await client.query("COMMIT");
        return null;
      }
      previous = rows[0].batch_data;
      updated = { ...previous, ...patch };
      await client.query(
        "UPDATE sawight_batches SET batch_data = $2::jsonb WHERE batch_id = $1",
        [batchId, JSON.stringify(updated)]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  if (!previous || !updated) return null;
  const statusChanged = patch.status !== undefined && patch.status !== previous.status;
  writeActivityLog({
    category: "batch",
    source: "nextjs",
    actor: "Aplikasi Web",
    action: statusChanged ? "Status batch berubah" : "Data batch diperbarui",
    target: batchId,
    status: "success",
    details: statusChanged
      ? `${previous.status} → ${updated.status}`
      : `Kolom diperbarui: ${Object.keys(patch).join(", ") || "tidak ada perubahan"}.`,
    metadata: { changed_fields: Object.keys(patch).join(", ") },
  });
  return updated;
}

async function remove(batchId: string): Promise<boolean> {
  const pool = getDatabasePool();
  if (!pool) {
    const batches = loadBatches();
    const filtered = batches.filter((batch) => batch.batch_id !== batchId);
    if (filtered.length === batches.length) return false;
    persistBatches(filtered);
  } else {
    await ensureDatabase(pool);
    const { rowCount } = await pool.query(
      "DELETE FROM sawight_batches WHERE batch_id = $1",
      [batchId]
    );
    if (!rowCount) return false;
  }

  writeActivityLog({
    category: "batch",
    source: "nextjs",
    actor: "Aplikasi Web",
    action: "Batch dihapus",
    target: batchId,
    status: "warning",
    details: "Batch dihapus dari penyimpanan persisten.",
  });
  return true;
}

async function reset(factoryBatches?: PalmBatch[]): Promise<PalmBatch[]> {
  const factory = factoryBatches?.length ? factoryBatches : getFactoryBatches();
  const pool = getDatabasePool();
  if (!pool) {
    persistBatches(factory);
  } else {
    await ensureDatabase(pool);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM sawight_batches");
      for (const batch of factory) {
        await client.query(
          `INSERT INTO sawight_batches (batch_id, batch_data, created_at)
           VALUES ($1, $2::jsonb, $3)`,
          [batch.batch_id, JSON.stringify(batch), batch.created_at]
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  writeActivityLog({
    category: "batch",
    source: "nextjs",
    actor: "Aplikasi Web",
    action: "Data batch direset",
    target: "Semua batch",
    status: "warning",
    details: `Penyimpanan batch dikembalikan ke ${factory.length} data bawaan.`,
    metadata: { batch_count: factory.length },
  });
  return [...factory];
}

/** Factory-default lot data (kept separately from the live store). */
function getFactoryBatches(): PalmBatch[] {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, "factory.json"), "utf8");
    return JSON.parse(raw) as PalmBatch[];
  } catch {
    return [];
  }
}

async function getStatistics(): Promise<PalmStats> {
  const batches = await getAll();
  const total = batches.length;
  if (total === 0) {
    return {
      total_batches: 0,
      total_tonnage: 0,
      avg_ffa: 0,
      avg_hold_time: 0,
      distribution: {
        cpo_default: 0,
        bio_eco_friendly: 0,
        other_products: 0,
        cpo_percent: 0,
        bio_percent: 0,
        other_percent: 0,
      },
    };
  }

  let sumTonnage = 0;
  let sumFfa = 0;
  let sumHold = 0;
  let cpoCount = 0;
  let bioCount = 0;
  let otherCount = 0;

  batches.forEach((b) => {
    sumTonnage += Number(b.berat_ton) || 0;
    sumFfa += Number(b.kadar_ffa_percent) || 0;
    sumHold += Number(b.lama_penyimpanan_jam) || 0;

    if (b.category === "CPO_DEFAULT") cpoCount++;
    else if (b.category === "BIO_ECO_FRIENDLY") bioCount++;
    else otherCount++;
  });

  return {
    total_batches: total,
    total_tonnage: Math.round(sumTonnage * 10) / 10,
    avg_ffa: Number((sumFfa / total).toFixed(2)),
    avg_hold_time: Number((sumHold / total).toFixed(1)),
    distribution: {
      cpo_default: cpoCount,
      bio_eco_friendly: bioCount,
      other_products: otherCount,
      cpo_percent: Math.round((cpoCount / total) * 100),
      bio_percent: Math.round((bioCount / total) * 100),
      other_percent: Math.round((otherCount / total) * 100),
    },
  };
}

export const palmDb = {
  getAll,
  getById,
  create,
  createFromPengelola,
  updateBatch,
  remove,
  reset,
  getFactoryBatches,
  getStatistics,
};

export { evaluateRuleBased };
