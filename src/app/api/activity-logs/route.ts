import { NextResponse } from "next/server";
import { deleteActivityLogs, readActivityLogs, writeActivityLog } from "@/lib/activity-log";

export async function GET() {
  try {
    return NextResponse.json({ success: true, data: readActivityLogs() });
  } catch (error) {
    console.error("[Activity Log API Error]", error);
    return NextResponse.json(
      { success: false, message: "Gagal membaca log aktivitas lokal." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Body permintaan harus berupa JSON yang valid." },
      { status: 400 }
    );
  }

  const ids = (body as { ids?: unknown } | null)?.ids;
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 500 ||
    !ids.every((id) => typeof id === "string" && id.length > 0)
  ) {
    return NextResponse.json(
      { success: false, message: "Pilih 1 sampai 500 ID log yang valid untuk dihapus." },
      { status: 400 }
    );
  }

  try {
    const result = deleteActivityLogs([...new Set(ids)]);
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Selected activity logs deleted",
      target: `${result.deletedIds.length} log`,
      status: "warning",
      details: `${result.deletedIds.length} log aktivitas dihapus melalui halaman administrasi.`,
      metadata: {
        deleted_count: result.deletedIds.length,
        not_found_count: result.notFoundIds.length,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        deletedCount: result.deletedIds.length,
        notFoundCount: result.notFoundIds.length,
      },
    });
  } catch (error) {
    console.error("[Activity Log Delete Error]", error);
    writeActivityLog({
      category: "system",
      source: "nextjs",
      actor: "Aplikasi Web",
      action: "Activity log deletion failed",
      target: "Selected activity logs",
      status: "error",
      details: "The requested audit records could not be deleted.",
      metadata: { error_type: error instanceof Error ? error.name : "UnknownError" },
    });
    return NextResponse.json(
      { success: false, message: "Gagal menghapus log aktivitas." },
      { status: 500 }
    );
  }
}
