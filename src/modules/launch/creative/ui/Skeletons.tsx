export function OverviewSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Memuat ringkasan">
      <div className="ch-skeleton h-40 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ch-skeleton h-28 rounded-xl" />
        ))}
      </div>
      <div className="ch-skeleton h-52 w-full rounded-2xl" />
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]"
      aria-busy="true"
      aria-label="Memuat tabel data"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="ch-skeleton h-4 w-44" />
        <div className="ch-skeleton h-7 w-28 rounded-lg" />
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 px-4 py-3">
            <div className="ch-skeleton h-4 w-5 shrink-0" />
            <div className="ch-skeleton h-4 flex-1" />
            <div className="ch-skeleton hidden h-4 w-24 sm:block" />
            <div className="ch-skeleton h-6 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Memuat papan produksi">
      {[0, 1, 2, 3].map((col) => (
        <div
          key={col}
          className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="ch-skeleton h-5 w-28" />
          <div className="ch-skeleton h-24 w-full rounded-lg" />
          <div className="ch-skeleton h-20 w-full rounded-lg" />
        </div>
      ))}
    </div>
  );
}
