import { NextResponse } from "next/server";
import { palmDb } from "@/lib/palm-db";
import { writeActivityLog } from "@/lib/activity-log";

/**
 * GET /api/batch/[id] — retrieve single batch details
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const batch = await palmDb.getById(id);
    if (!batch) {
      return NextResponse.json(
        { error: "Not Found", message: `Batch dengan ID [${id}] tidak ditemukan.` },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, data: batch });
  } catch (error) {
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Batch detail request failed",
      target: "/api/batch/[id]",
      status: "error",
      details: "Next.js could not load the requested batch.",
      metadata: { error_type: error instanceof Error ? error.name : "UnknownError" },
    });
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

/**
 * PATCH /api/batch/[id] — update batch (lab test completion or warehouse dispatch)
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updated = await palmDb.updateBatch(id, body);
    if (!updated) {
      return NextResponse.json(
        { error: "Not Found", message: `Batch [${id}] tidak ditemukan.` },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      message: `Batch [${id}] berhasil diperbarui.`,
      data: updated,
    });
  } catch (error) {
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Batch update request failed",
      target: "/api/batch/[id]",
      status: "error",
      details: "Next.js could not update the requested batch.",
      metadata: { error_type: error instanceof Error ? error.name : "UnknownError" },
    });
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

/**
 * DELETE /api/batch/[id] — delete a batch
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await palmDb.remove(id);
    if (!success) {
      return NextResponse.json(
        { error: "Not Found", message: `Batch [${id}] tidak ditemukan atau sudah terhapus.` },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, message: `Batch [${id}] berhasil dihapus.` });
  } catch (error) {
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Batch delete request failed",
      target: "/api/batch/[id]",
      status: "error",
      details: "Next.js could not delete the requested batch.",
      metadata: { error_type: error instanceof Error ? error.name : "UnknownError" },
    });
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
