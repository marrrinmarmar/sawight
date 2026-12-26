"use client";

import { useCallback, useEffect, useState } from "react";
import {
    FlaskConical,
    Sparkles,
    CheckCircle2,
    Clock,
    Scale,
    FileCheck,
    FileText,
    AlertCircle,
    Printer,
    ChevronRight,
    ShieldCheck,
    Info,
    X,
    ScrollText,
    Activity,
    UserCheck,
    Bot,
    Filter,
    Search,
    RefreshCcw,
    Calendar,
    ArrowUpRight,
    Zap,
    Trash2,
    Loader2
} from "lucide-react";
import { listBatches, patchBatch, analyzeSample } from "@/lib/api-client";
import { CoaStamp } from "@/components/palm/CoaStamp";
import type { PalmBatch } from "@/lib/palm-db";
import type { PalmEvaluation } from "@/lib/palm-engine";
import { useUserRole } from "@/lib/user-role-context";
import type { ActivityLogCategory, ActivityLogEntry } from "@/lib/activity-log";

const COLOR_OPTIONS = [
    "Sangat Merah Kecoklatan",
    "Kuning Emas",
    "Merah Jingga",
    "Cokelat Gelap",
    "Gelap Pekat",
    "Teroksidasi Gelap",
];

function formatLogTimestamp(timestamp: string) {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString("id-ID");
}

function getCategoryLabel(category: ActivityLogCategory) {
    const labels: Record<ActivityLogCategory, string> = {
        batch: "Aktivitas Batch",
        analysis: "Analisis",
        training: "Training ML",
        system: "Sistem",
    };
    return labels[category];
}

function getSourceLabel(source: ActivityLogEntry["source"]) {
    const labels = {
        nextjs: "Next.js",
        python: "Python",
        typescript: "TypeScript fallback",
    };
    return labels[source];
}

export default function LabPage() {
    const { role } = useUserRole();
    const [batches, setBatches] = useState<PalmBatch[]>([]);
    const [loadingList, setLoadingList] = useState(true);
    const [viewingCoaModal, setViewingCoaModal] = useState<PalmBatch | null>(null);

    const [filterType, setFilterType] = useState<"all" | ActivityLogCategory>("all");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
    const [logsError, setLogsError] = useState<string | null>(null);
    const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [deleteFeedback, setDeleteFeedback] = useState<string | null>(null);

    const loadBatches = useCallback(async (isBackground = false) => {
        if (!isBackground) setLoadingList(true);
        try {
            const data = await listBatches();
            setBatches(data);
        } catch (err) {
            console.error(err);
        } finally {
            if (!isBackground) {
                setLoadingList(false);
            }
        }
    }, []);

    const loadLogs = useCallback(async () => {
        try {
            const response = await fetch("/api/activity-logs", { cache: "no-store" });
            if (!response.ok) {
                throw new Error(`Log API returned HTTP ${response.status}`);
            }
            const result = (await response.json()) as { data?: unknown };
            if (!Array.isArray(result.data)) {
                throw new Error("Log API returned an invalid response.");
            }
            const entries = result.data as ActivityLogEntry[];
            setLogs(entries);
            const currentIds = new Set(entries.map((entry) => entry.id));
            setSelectedLogIds((current) => current.filter((id) => currentIds.has(id)));
            setLogsError(null);
        } catch (error) {
            console.error("[Activity Log Load Error]", error);
            setLogsError("Log aktivitas gagal dimuat. Coba sinkronkan kembali.");
        }
    }, []);

    useEffect(() => {
        if (role !== "all") return;
        loadBatches(false);
        loadLogs();
        const interval = setInterval(() => {
            loadBatches(true);
            loadLogs();
        }, 5000);
        return () => clearInterval(interval);
    }, [loadBatches, loadLogs, role]);

    const handleManualRefresh = async () => {
        setIsRefreshing(true);
        await Promise.all([loadBatches(false), loadLogs()]);
        setTimeout(() => setIsRefreshing(false), 600);
    };

    const filteredLogs = logs.filter((log) => {
        const matchesType = filterType === "all" || log.category === filterType;
        const matchesSearch =
            log.actor.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.target.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.details.toLowerCase().includes(searchQuery.toLowerCase()) ||
            getSourceLabel(log.source).toLowerCase().includes(searchQuery.toLowerCase());
        return matchesType && matchesSearch;
    });
    const visibleLogIds = filteredLogs.map((log) => log.id);
    const allVisibleLogsSelected =
        visibleLogIds.length > 0 && visibleLogIds.every((id) => selectedLogIds.includes(id));

    const toggleLogSelection = (id: string) => {
        setSelectedLogIds((current) =>
            current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]
        );
    };

    const toggleVisibleLogSelection = () => {
        const visibleIds = new Set(visibleLogIds);
        setSelectedLogIds((current) => {
            const remaining = current.filter((id) => !visibleIds.has(id));
            return allVisibleLogsSelected
                ? remaining
                : [...new Set([...remaining, ...visibleIds])];
        });
    };

    const handleDeleteSelected = async () => {
        setIsDeleting(true);
        setDeleteError(null);
        try {
            const response = await fetch("/api/activity-logs", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ids: selectedLogIds }),
            });
            const result = (await response.json()) as {
                success?: boolean;
                message?: string;
                data?: { deletedCount: number; notFoundCount: number };
            };
            if (!response.ok || !result.success || !result.data) {
                throw new Error(result.message || `Log API returned HTTP ${response.status}`);
            }

            setSelectedLogIds([]);
            setIsDeleteConfirmOpen(false);
            setDeleteFeedback(
                result.data.deletedCount > 0
                    ? `${result.data.deletedCount} log berhasil dihapus.`
                    : "Log yang dipilih sudah tidak tersedia."
            );
            await loadLogs();
        } catch (error) {
            console.error("[Activity Log Delete Error]", error);
            setDeleteError(error instanceof Error ? error.message : "Gagal menghapus log.");
        } finally {
            setIsDeleting(false);
        }
    };

    if (role !== "all") {
        return (
            <div className="rounded-2xl bg-white p-6 text-sm text-gray-600">
                Log aktivitas hanya ditampilkan dalam mode Super Admin.
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-12">
            {/* Header Info */}
            <div className="stat-card-shadow flex flex-col justify-between gap-4 rounded-[1.75rem] bg-gradient-to-r from-[#1c1d22] to-[#252836] p-4 text-white sm:p-6 md:flex-row md:items-center">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-400">
                        <ScrollText className="size-3.5" />
                        Activity Log &amp; Monitoring
                    </div>
                    <h1 className="text-xl font-bold tracking-tight text-white md:text-2xl">
                        Pemantauan Aktifitas Karyawan &amp; AI Engine
                    </h1>
                    <p className="text-xs text-gray-400">
                        Audit real-time seluruh aktivitas operasional pabrik, input data lab, dan keputusan otomatis model AI.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="inline-flex items-center gap-2 self-start md:self-auto rounded-xl bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white transition-all backdrop-blur-md"
                >
                    <RefreshCcw className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                    <span>Sinkronisasi Log</span>
                </button>
            </div>

            {/* Main Log Section */}
            <div className="space-y-5">
                {/* Filter & Search Bar */}
                <div className="stat-card-shadow space-y-4 rounded-[1.75rem] bg-white p-5">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                            {([
                                ["all", "Semua"],
                                ["batch", "Batch"],
                                ["analysis", "Analisis"],
                                ["training", "Training ML"],
                                ["system", "Sistem"],
                            ] as const).map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => setFilterType(value)}
                                    className={`rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                                        filterType === value
                                            ? "bg-[#1c1d22] text-white shadow-md"
                                            : "bg-[#f8f9f6] text-gray-600 hover:bg-gray-100"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>

                        <div className="relative w-full md:w-72">
                            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Cari ID, aktor, atau aksi..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-10 w-full rounded-xl border border-gray-200 bg-[#f8f9f6] pl-10 pr-4 text-xs text-gray-800 outline-none focus:border-[#84cc16] focus:bg-white transition-all"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-600">
                            <input
                                type="checkbox"
                                checked={allVisibleLogsSelected}
                                onChange={toggleVisibleLogSelection}
                                disabled={visibleLogIds.length === 0}
                                className="size-4 accent-[#65a30d]"
                            />
                            Pilih semua yang tampil ({visibleLogIds.length})
                        </label>

                        <div className="flex flex-wrap items-center gap-3">
                            {deleteFeedback && (
                                <span className="text-xs font-medium text-emerald-700" role="status">
                                    {deleteFeedback}
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setDeleteError(null);
                                    setIsDeleteConfirmOpen(true);
                                }}
                                disabled={selectedLogIds.length === 0}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <Trash2 className="size-3.5" />
                                Hapus pilihan ({selectedLogIds.length})
                            </button>
                        </div>
                    </div>
                </div>

                {/* Log Stream Cards */}
                <div id="LOG" className="space-y-3">
                    {logsError && (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                            {logsError}
                        </div>
                    )}
                    {filteredLogs.length === 0 ? (
                        <div className="stat-card-shadow rounded-[1.75rem] bg-white p-12 text-center text-xs text-gray-400">
                            {logsError
                                ? "Log belum dapat ditampilkan."
                                : "Belum ada aktivitas yang cocok. Aktivitas baru akan tercatat di sini."}
                        </div>
                    ) : (
                        filteredLogs.map((log) => {
                            const isAI = log.category === "analysis" || log.category === "training";
                            return (
                                <div
                                    key={log.id}
                                    className="stat-card-shadow group rounded-2xl bg-white p-5 transition-all hover:translate-x-0.5 border border-gray-100/80 hover:border-[#84cc16]/40"
                                >
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="flex items-start gap-3.5">
                                            <input
                                                type="checkbox"
                                                aria-label={`Pilih log ${log.id}`}
                                                checked={selectedLogIds.includes(log.id)}
                                                onChange={() => toggleLogSelection(log.id)}
                                                className="mt-3 size-4 shrink-0 accent-[#65a30d]"
                                            />
                                            <div
                                                className={`flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${
                                                    isAI
                                                        ? "bg-sky-50 text-sky-600 ring-1 ring-sky-200"
                                                        : "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200"
                                                }`}
                                            >
                                                {isAI ? (
                                                    <Bot className="size-5" />
                                                ) : log.category === "system" ? (
                                                    <AlertCircle className="size-5" />
                                                ) : (
                                                    <UserCheck className="size-5" />
                                                )}
                                            </div>

                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-xs font-bold text-[#1c1d22]">
                                                        {log.id}
                                                    </span>
                                                    <span
                                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                            isAI
                                                                ? "bg-sky-100 text-sky-700"
                                                                : log.category === "system"
                                                                ? "bg-amber-100 text-amber-700"
                                                                : "bg-emerald-100 text-emerald-700"
                                                        }`}
                                                    >
                                                        {getCategoryLabel(log.category)}
                                                    </span>
                                                    <span className="text-gray-300">•</span>
                                                    <span className="text-xs font-semibold text-gray-700">
                                                        {log.actor}
                                                    </span>
                                                    <span className="text-[10px] text-gray-400 font-mono">
                                                        {getSourceLabel(log.source)}
                                                    </span>
                                                </div>

                                                <div className="text-xs font-bold text-[#1c1d22] flex items-center gap-1.5">
                                                    <span>{log.action}</span>
                                                    <ChevronRight className="size-3 text-gray-400" />
                                                    <span className="text-[#65a30d] font-mono">{log.target}</span>
                                                </div>

                                                {log.details && (
                                                    <p className="text-[11px] text-gray-500 pt-0.5">
                                                        {log.details}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between sm:justify-end gap-3 border-t border-gray-100 pt-3 sm:border-0 sm:pt-0">
                                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-400">
                                                <Clock className="size-3.5" />
                                                <span>{formatLogTimestamp(log.timestamp)}</span>
                                            </div>
                                            <span
                                                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                                                    log.status === "success"
                                                        ? "bg-[#f4f7ee] text-[#65a30d]"
                                                        : log.status === "warning"
                                                        ? "bg-amber-50 text-amber-700"
                                                        : log.status === "error"
                                                        ? "bg-red-50 text-red-700"
                                                        : "bg-gray-100 text-gray-600"
                                                }`}
                                            >
                                                {log.status}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {isDeleteConfirmOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="delete-logs-title"
                        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
                    >
                        <div className="flex items-start gap-4">
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                                <Trash2 className="size-5" />
                            </div>
                            <div>
                                <h2 id="delete-logs-title" className="text-base font-bold text-[#1c1d22]">
                                    Hapus log terpilih?
                                </h2>
                                <p className="mt-1 text-sm leading-6 text-gray-500">
                                    {selectedLogIds.length} log akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
                                    {" "}Catatan penghapusan tetap tersimpan di audit log.
                                </p>
                            </div>
                        </div>

                        {deleteError && (
                            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700" role="alert">
                                {deleteError}
                            </div>
                        )}

                        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setIsDeleteConfirmOpen(false)}
                                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                disabled={isDeleting || selectedLogIds.length === 0}
                                onClick={handleDeleteSelected}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isDeleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                                {isDeleting ? "Menghapus..." : "Ya, hapus"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Surat Lab (COA) Preview */}
            {viewingCoaModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-sm sm:p-4">
                    <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl sm:p-6">
                        <div className="flex items-center justify-between border-b border-gray-200 pb-4">
                            <div className="flex items-center gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-50 p-1 ring-1 ring-black/5">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src="/logo.png" alt="Sawight Logo" className="size-full object-contain" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-[#1c1d22]">
                                        Certificate of Analysis (COA) — Surat Hasil Lab
                                    </h3>
                                    <span className="font-mono text-xs text-gray-400">
                                        No: {viewingCoaModal.lab_certificate_no || `COA/LAB/2026/${viewingCoaModal.batch_id}`}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setViewingCoaModal(null)}
                                className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                            >
                                <X className="size-5" />
                            </button>
                        </div>

                        <div className="mt-5 space-y-5 text-xs text-gray-700">
                            {/* Detail Header Surat */}
                            <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[#f8f9f6] p-4 font-mono text-[11px] min-[400px]:grid-cols-2 sm:gap-4">
                                <div>
                                    <span className="text-gray-400 block font-sans">Batch ID</span>
                                    <strong className="text-sm text-[#1c1d22]">{viewingCoaModal.batch_id}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block font-sans">Tonase Cairan</span>
                                    <strong className="text-sm text-[#1c1d22]">{viewingCoaModal.berat_ton} Ton</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block font-sans">Holding Time Sebelum Lab</span>
                                    <strong>{viewingCoaModal.lama_penyimpanan_jam} Jam</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block font-sans">Asal Kebun</span>
                                    <strong>{viewingCoaModal.lokasi_kebun}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block font-sans">Tanggal Uji Lab</span>
                                    <strong>{viewingCoaModal.lab_tested_at || viewingCoaModal.created_at}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-400 block font-sans">Analis Lab</span>
                                    <strong>{viewingCoaModal.lab_analyst || "Lab Tim Sawight PKS"}</strong>
                                </div>
                            </div>

                            {/* Tabel Parameter Uji */}
                            <div>
                                <h4 className="font-bold text-[#1c1d22] mb-2">Parameter Fisika-Kimia Terverifikasi:</h4>
                                <div className="grid grid-cols-1 gap-2.5 text-center font-mono min-[400px]:grid-cols-3">
                                    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                                        <span className="text-[10px] text-gray-400 block">Kadar FFA</span>
                                        <strong className="text-base text-[#65a30d]">{viewingCoaModal.kadar_ffa_percent}%</strong>
                                    </div>
                                    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                                        <span className="text-[10px] text-gray-400 block">pH Sampel</span>
                                        <strong className="text-base text-[#1c1d22]">{viewingCoaModal.pH}</strong>
                                    </div>
                                    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                                        <span className="text-[10px] text-gray-400 block">Moisture</span>
                                        <strong className="text-base text-[#1c1d22]">{viewingCoaModal.moisture_percent}%</strong>
                                    </div>
                                </div>
                            </div>

                            {/* Keputusan Alokasi */}
                            <div className="rounded-2xl border border-[#a3e635]/40 bg-[#f7fee7] p-4 text-[#365314] space-y-2.5">
                                <div>
                                    <span className="text-[10px] uppercase font-bold text-[#4d7c0f] block">
                                        Rekomendasi Utama (Primary):
                                    </span>
                                    <div className="mt-0.5 font-bold text-sm text-[#1c1d22]">
                                        {viewingCoaModal.primary_recommendation}
                                    </div>
                                </div>

                                {viewingCoaModal.alternate_recommendation && viewingCoaModal.alternate_recommendation !== "-" && (
                                    <div className="border-t border-[#a3e635]/30 pt-2">
                                        <span className="text-[10px] uppercase font-bold text-gray-500 block">
                                            Rekomendasi Alternatif:
                                        </span>
                                        <div className="mt-0.5 font-semibold text-xs text-gray-800">
                                            {viewingCoaModal.alternate_recommendation}
                                        </div>
                                    </div>
                                )}

                                <div className="border-t border-[#a3e635]/30 pt-2">
                                    <span className="text-[10px] uppercase font-bold text-gray-500 block">
                                        Penjelasan Analisis Mutu AI:
                                    </span>
                                    <p className="mt-0.5 text-xs italic text-gray-700">{viewingCoaModal.ai_explanation}</p>
                                </div>
                            </div>

                            {/* Cap Stempel Resmi & Pengesahan Analis */}
                            <CoaStamp
                                analystName={viewingCoaModal.lab_analyst || "Dr. Siti Rahma (QC Head)"}
                                testedAt={viewingCoaModal.lab_tested_at || viewingCoaModal.created_at}
                                certNo={viewingCoaModal.lab_certificate_no}
                                statusText="MUTU TERVERIFIKASI"
                            />
                        </div>

                        <div className="mt-6 flex justify-end gap-2 border-t border-gray-100 pt-4">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                            >
                                <Printer className="size-4" /> Cetak COA
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewingCoaModal(null)}
                                className="rounded-xl bg-[#1c1d22] px-5 py-2 text-xs font-bold text-white hover:bg-black"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}