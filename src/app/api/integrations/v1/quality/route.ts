import { NextResponse } from "next/server";
import { palmDb } from "@/lib/palm-db";
import type { PalmBatch } from "@/lib/palm-db";
import { evaluateWithPython } from "@/lib/python-client";
import {
  apiError,
  authorizeIntegrationRequest,
  INTEGRATION_API_CONFIG,
  parseIntegrationBody,
} from "@/lib/integration-api";

export async function POST(request: Request) {
  const authorizationError = authorizeIntegrationRequest(request);
  if (authorizationError) return authorizationError;

  const parsed = await parseIntegrationBody(request);
  if ("response" in parsed) return parsed.response;

  const { body } = parsed;
  const batchId = typeof body.batch_id === "string" ? body.batch_id.trim() : "";
  if (!batchId || batchId.length > 100) {
    return apiError(400, "Bad Request", "batch_id wajib diisi (maksimum 100 karakter).");
  }

  let batch: PalmBatch | null;
  try {
    batch = await palmDb.getById(batchId);
  } catch (error) {
    console.error("[Integration API: quality] Gagal memuat batch:", error);
    return apiError(500, "Internal Server Error", "Batch gagal dimuat.");
  }
  if (!batch) {
    return apiError(404, "Not Found", `Batch [${batchId}] tidak ditemukan.`);
  }
  if (batch.status !== "WAITING_LAB") {
    return apiError(
      409,
      "Conflict",
      `Batch [${batchId}] tidak sedang menunggu pengujian Lab.`
    );
  }

  const warna = typeof body.warna === "string" ? body.warna.trim() : "";
  if (!(INTEGRATION_API_CONFIG.qualityColors as readonly string[]).includes(warna)) {
    return apiError(
      400,
      "Bad Request",
      `warna harus salah satu nilai: ${INTEGRATION_API_CONFIG.qualityColors.join(", ")}.`
    );
  }

  const viskositas = body.viskositas_mPa_s;
  const ph = body.pH;
  const ffa = body.kadar_ffa_percent;
  const moisture = body.moisture_percent;
  if (typeof viskositas !== "number" || !Number.isFinite(viskositas) || viskositas < 0) {
    return apiError(400, "Bad Request", "viskositas_mPa_s wajib berupa angka 0 atau lebih.");
  }
  if (typeof ph !== "number" || !Number.isFinite(ph) || ph < 0 || ph > 14) {
    return apiError(400, "Bad Request", "pH wajib berupa angka antara 0 dan 14.");
  }
  if (typeof ffa !== "number" || !Number.isFinite(ffa) || ffa < 0 || ffa > 100) {
    return apiError(400, "Bad Request", "kadar_ffa_percent wajib berupa angka antara 0 dan 100.");
  }
  if (typeof moisture !== "number" || !Number.isFinite(moisture) || moisture < 0 || moisture > 100) {
    return apiError(400, "Bad Request", "moisture_percent wajib berupa angka antara 0 dan 100.");
  }

  let labAnalyst = INTEGRATION_API_CONFIG.defaultLabAnalyst;
  if (body.lab_analyst !== undefined) {
    if (
      typeof body.lab_analyst !== "string" ||
      !body.lab_analyst.trim() ||
      body.lab_analyst.trim().length > 100
    ) {
      return apiError(400, "Bad Request", "lab_analyst harus berupa teks 1-100 karakter.");
    }
    labAnalyst = body.lab_analyst.trim();
  }

  try {
    const evaluation = await evaluateWithPython({
      batch_id: batch.batch_id,
      lokasi_kebun: batch.lokasi_kebun,
      tanggal_panen: batch.tanggal_panen || batch.jam_masuk,
      lama_penyimpanan_jam: batch.lama_penyimpanan_jam,
      berat_ton: batch.berat_ton,
      warna,
      viskositas_mPa_s: viskositas,
      pH: ph,
      kadar_ffa_percent: ffa,
      moisture_percent: moisture,
    }, undefined, { persistResult: false });

    const testedAt = new Date();
    const certificateNo = `${INTEGRATION_API_CONFIG.certificatePrefix}/${testedAt.getFullYear()}/${batchId.replace(/^LOT-/, "")}`;
    const updatedBatch = await palmDb.updateBatch(batchId, {
      warna,
      viskositas_mPa_s: viskositas,
      pH: ph,
      kadar_ffa_percent: ffa,
      moisture_percent: moisture,
      track_type: evaluation.track_type,
      category: evaluation.category,
      primary_recommendation: evaluation.primary_recommendation,
      alternate_recommendation: evaluation.alternate_recommendation,
      confidence_score: evaluation.confidence_score,
      ai_explanation: evaluation.ai_explanation,
      action_steps: evaluation.action_steps,
      status: "READY_WAREHOUSE",
      lab_tested_at: testedAt.toISOString(),
      lab_analyst: labAnalyst,
      lab_certificate_no: certificateNo,
      details: evaluation.details,
    });

    if (!updatedBatch) {
      return apiError(404, "Not Found", `Batch [${batchId}] tidak ditemukan.`);
    }

    return NextResponse.json({
      success: true,
      message: `Pengujian batch [${batchId}] selesai dan COA diterbitkan.`,
      data: updatedBatch,
    });
  } catch (error) {
    console.error("[Integration API: quality] Gagal menguji batch:", error);
    return apiError(500, "Internal Server Error", "Pengujian batch gagal diproses.");
  }
}
