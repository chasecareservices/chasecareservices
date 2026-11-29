/** Shown in a dashboard while the next page's information is being fetched. */
export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[40vh] flex-col items-center justify-center gap-3 py-16 text-brand-800">
      <span
        aria-hidden="true"
        className="size-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700 motion-reduce:animate-none"
      />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  );
}
