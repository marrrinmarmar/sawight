import { NextResponse } from "next/server";
import { palmDb } from "@/lib/palm-db";
import {
  apiError,
  authorizeIntegrationRequest,
  parseDateTime,
  parseIntegrationBody,
} from "@/lib/integration-api";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const authorizationError = authorizeIntegrationRequest(request);
  if (authorizationError) return authorizationError;

  const parsed = await parseIntegrationBody(request);
  if ("response" in parsed) return parsed.response;

  const { body } = parsed;
  const location =
    typeof body.lokasi_kebun === "string" ? body.lokasi_kebun.trim() : "";
  if (!location || location.length > 255) {
    return apiError(400, "Bad Request", "lokasi_kebun wajib diisi (maksimum 255 karakter).");
  }

  if (typeof body.berat_ton !== "number" || !Number.isFinite(body.berat_ton) || body.berat_ton <= 0) {
    return apiError(400, "Bad Request", "berat_ton wajib berupa angka lebih dari 0.");
  }

  if (
    typeof body.lama_penyimpanan_jam !== "number" ||
    !Number.isFinite(body.lama_penyimpanan_jam) ||
    body.lama_penyimpanan_jam < 0
  ) {
    return apiError(400, "Bad Request", "lama_penyimpanan_jam wajib berupa angka 0 atau lebih.");
  }

  const now = new Date().toISOString();
  const jamMasuk =
    body.jam_masuk === undefined ? now : parseDateTime(body.jam_masuk);
  const tanggalPanen =
    body.tanggal_panen === undefined ? undefined : parseDateTime(body.tanggal_panen);
  if (!jamMasuk) {
    return apiError(400, "Bad Request", "jam_masuk harus berupa tanggal/waktu yang valid.");
  }
  if (body.tanggal_panen !== undefined && !tanggalPanen) {
    return apiError(400, "Bad Request", "tanggal_panen harus berupa tanggal/waktu yang valid.");
  }

  let batchId: string | undefined;
  if (body.batch_id !== undefined) {
    if (typeof body.batch_id !== "string" || !body.batch_id.trim() || body.batch_id.trim().length > 100) {
      return apiError(400, "Bad Request", "batch_id harus berupa teks 1-100 karakter.");
    }
    batchId = body.batch_id.trim();
    if (palmDb.getById(batchId)) {
      return apiError(409, "Conflict", `Batch [${batchId}] sudah ada.`);
    }
  }

  try {
    const batch = palmDb.createFromPengelola({
      batch_id: batchId,
      lokasi_kebun: location,
      tanggal_panen: tanggalPanen ?? undefined,
      jam_masuk: jamMasuk,
      berat_ton: body.berat_ton,
      lama_penyimpanan_jam: body.lama_penyimpanan_jam,
    });

    return NextResponse.json(
      {
        success: true,
        message: `Batch [${batch.batch_id}] berhasil dicatat dan masuk antrean Lab.`,
        data: batch,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Integration API: intake] Gagal membuat batch:", error);
    return apiError(500, "Internal Server Error", "Batch gagal disimpan.");
  }
}
