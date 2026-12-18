/** Stands in for a tab only while the very first copy of its data is on its way. */
export function TabSkeleton({ title, rows = 6, bands = 0 }: { title: string; rows?: number; bands?: number }) {
  const list = (n: number) =>
    Array.from({ length: n }, (_, i) => (
      <div key={i} className="grid gap-2 border-b border-tone-2 py-3">
        <div className="h-4 w-44 bg-tone-1" />
        <div className="h-3.5 w-16 bg-tone-1" />
      </div>
    ));
  return (
    <div data-skeleton role="status" aria-label={`Opening ${title}`}>
      <h1 className="font-display-tight text-[2.25rem]">{title}</h1>
      <div aria-hidden className="mt-2 h-5 w-48 bg-tone-1" />
      <div aria-hidden className="mt-6">
        {bands
          ? Array.from({ length: bands }, (_, b) => (
              <div key={b} className="mt-8 first:mt-0">
                <div className="h-11 bg-tone-2" />
                {list(rows)}
              </div>
            ))
          : list(rows)}
      </div>
    </div>
  );
}
