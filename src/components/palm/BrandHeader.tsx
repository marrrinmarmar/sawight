"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export function BrandHeader({
  stats,
  statsLoading = false,
}: {
  stats: { total_batches: number; total_tonnage: number };
  statsLoading?: boolean;
}) {
  return (
    <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-r from-[#dfe6d6] via-[#e7ebe3] to-[#eef0ea] p-5">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        {/* Brand */}
        <div className="flex items-start gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-black/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Sawight PalmQual-AI" className="size-full rounded-xl object-contain" />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-[#65a30d]">SAWIGHT • PALMQUAL-AI</p>
            <h1 className="mt-1 max-w-md text-2xl font-extrabold leading-tight tracking-tight text-[#1c1d22] md:text-3xl">
              Quality Assessment &amp; Downstream Allocation System
            </h1>
            <p className="mt-1.5 max-w-lg text-xs text-gray-500">
              Sistem analitik berbasis mutu biokimia untuk klasifikasi panen kelapa sawit,
              monitoring hold time, dan penentuan alokasi optimal.
            </p>
          </div>
        </div>

        {/* Quick stats + CTA */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
          <div className="stat-card-shadow min-w-0 rounded-2xl bg-white px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="text-xl font-bold tracking-tight text-[#1c1d22]">
              {statsLoading ? <Skeleton className="h-6 w-10" /> : stats.total_batches}
            </div>
            <p className="text-[10px] font-semibold tracking-wider text-gray-500">
              LOT PANEN MASUK
            </p>
          </div>
          <div className="stat-card-shadow min-w-0 rounded-2xl bg-white px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="text-xl font-bold tracking-tight text-[#1c1d22]">
              {statsLoading ? <Skeleton className="h-6 w-14" /> : `${stats.total_tonnage}t`}
            </div>
            <p className="text-[10px] font-semibold tracking-wider text-gray-500">TOTAL TONASE</p>
          </div>
          <Link
            href="/simulator"
            className="group col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-[#1c1d22] px-4 py-3 text-xs font-bold text-white transition-colors hover:bg-black sm:col-span-1"
          >
            Uji Sampel Baru
            <ArrowUpRight className="size-4 text-[#a3e635] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
