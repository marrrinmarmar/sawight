import { NextResponse } from "next/server";
import { palmDb } from "@/lib/palm-db";
import { writeActivityLog } from "@/lib/activity-log";

/**
 * POST /api/batch/reset — resets database to factory defaults (mirrors old server)
 */
export async function POST(_request: Request) {
  try {
    const list = await palmDb.reset();
    return NextResponse.json({
      success: true,
      message: "Database berhasil direset ke data awal PKS.",
      count: list.length,
      data: list,
    });
  } catch (error) {
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Batch reset request failed",
      target: "/api/batch/reset",
      status: "error",
      details: "Next.js could not reset the batch store.",
      metadata: { error_type: error instanceof Error ? error.name : "UnknownError" },
    });
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
