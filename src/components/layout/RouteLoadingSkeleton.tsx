import { Skeleton } from "@/components/ui/skeleton";

export function RouteLoadingSkeleton() {
  return (
    <div className="space-y-4 pb-8" role="status" aria-live="polite">
      <span className="sr-only">Memuat konten halaman</span>
      <section className="rounded-[1.5rem] bg-white p-5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="mt-3 h-7 w-2/3 max-w-lg" />
        <Skeleton className="mt-2 h-3 w-full max-w-xl" />
      </section>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="rounded-[1.5rem] bg-white p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-7 w-20" />
            <Skeleton className="mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="rounded-[1.5rem] bg-white p-5">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="mt-2 h-3 w-64 max-w-full" />
            <Skeleton className="mt-5 h-56 w-full rounded-2xl" />
          </div>
        ))}
      </div>
      <section className="space-y-4 rounded-[1.5rem] bg-white p-5">
        <Skeleton className="h-5 w-48" />
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full rounded-xl" />
        ))}
      </section>
    </div>
  );
}
