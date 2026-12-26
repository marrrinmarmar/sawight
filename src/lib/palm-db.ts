/**
 * PalmQual-AI - Database Persistence Layer (TypeScript port)
 * JSON-backed repository for local development and read-only deployment data.
 * Mirrors backend/db.js from the original Express implementation.
 */

import fs from "fs";
import path from "path";
import { writeActivityLog } from "./activity-log";
import { evaluateRuleBased, type PalmEvaluation, type PalmParams } from "./palm-engine";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "batches.json");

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
  if (!fs.existsSync(DB_FILE)) {
    if (process.env.VERCEL === "1") {
      throw new Error("data/batches.json tidak ditemukan pada deployment Vercel.");
    }
    return [];
  }

  const parsed: unknown = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("data/batches.json harus berisi array batch.");
  }
  return parsed as PalmBatch[];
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
  if (process.env.VERCEL === "1") {
    throw new Error(
      "Vercel hanya dapat membaca data/batches.json. Perubahan batch tidak dapat disimpan dari deployment."
    );
  }
  if (!saveBatches(batches)) {
    throw new Error("Gagal menyimpan perubahan ke data/batches.json.");
  }
}

async function insertBatch(batch: PalmBatch): Promise<void> {
  const batches = loadBatches();
  batches.unshift(batch);
  persistBatches(batches);
}

async function getAll(): Promise<PalmBatch[]> {
  return loadBatches();
}

async function getById(batchId: string): Promise<PalmBatch | null> {
  return loadBatches().find((batch) => batch.batch_id === batchId) || null;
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
  const batches = loadBatches();
  const index = batches.findIndex((batch) => batch.batch_id === batchId);
  if (index === -1) return null;
  const previous = batches[index];
  const updated = { ...previous, ...patch };
  batches[index] = updated;
  persistBatches(batches);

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
  const batches = loadBatches();
  const filtered = batches.filter((batch) => batch.batch_id !== batchId);
  if (filtered.length === batches.length) return false;
  persistBatches(filtered);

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
  persistBatches(factory);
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
