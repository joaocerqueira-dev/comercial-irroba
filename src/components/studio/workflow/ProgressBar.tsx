import type { StreamProgress } from "./runStream";

export function ProgressBar({ value }: { value: StreamProgress }) {
  return (
    <div role="status" className="space-y-1 text-sm text-zinc-700">
      <p>{value.message}</p>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-200">
        <div className="h-full bg-brand-600 transition-all" style={{ width: `${value.progress}%` }} />
      </div>
    </div>
  );
}

export function Notices({ items }: { items: string[] }) {
  return items.map((m) => (
    <p key={m} role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      {m}
    </p>
  ));
}
