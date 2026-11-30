import type { CheckResult } from "@/lib/proposal/plan-check";

/** Pendências (barram) e avisos (não barram) da etapa, como estão gravados no servidor. */
export function CheckList({ check }: { check: CheckResult }) {
  if (!check.erros.length && !check.avisos.length) return null;
  return (
    <div className="space-y-2 text-sm">
      {check.erros.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
          <p className="font-semibold">Falta para aprovar</p>
          <ul className="ml-4 list-disc">{check.erros.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      {check.avisos.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-semibold">Atenção (não impede)</p>
          <ul className="ml-4 list-disc">{check.avisos.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
