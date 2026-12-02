"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  SERIES,
  SURFACE,
  GRID,
  AXIS,
  INK,
  INK_DIM,
  CHART_FONT,
  niceScale,
  fmtTick,
  barPath,
  monthTick,
  monthName,
  useChartWidth,
} from "@/lib/chart";

type TxType = "income" | "expense" | "tax";

type Tx = {
  id: string;
  amount: number;
  type: TxType;
  category: string;
  subcategory: string | null;
  description: string | null;
  account: string;
  ledger: "personal" | "empresa";
  receipt_path: string | null;
  pending: boolean;
  archived?: boolean;
  recurring_id: string | null;
  apartado: "estilo_vida" | "ahorro" | "deuda" | null;
  occurred_at: string;
};

type Apartado = "estilo_vida" | "ahorro" | "deuda";
const APARTADO_LABEL: Record<Apartado, string> = {
  estilo_vida: "Estilo de vida",
  ahorro: "Ahorro",
  deuda: "Deuda",
};


type Recurring = {
  id: string;
  amount: number;
  type: "expense" | "tax";
  category: string;
  subcategory: string | null;
  description: string | null;
  account: string;
  ledger: "personal" | "empresa";
  day_of_month: number;
};

type SourceBucket = { personal: number; empresa: number; rentas: number };
type SeriesPoint = {
  month: string;
  income: number;
  expense: number;
  tax: number;
  projected?: boolean;
  incomeBy?: SourceBucket;
  expenseBy?: SourceBucket;
};

type Report = {
  period: { from: string; to: string };
  income: number;
  expense: number;
  tax: number;
  balance: number;
  transaction_count: number;
  expenses_by_category: { category: string; amount: number }[];
  taxes_by_category: { category: string; amount: number }[];
};

const EXPENSE_CATEGORIES = [
  "alimentacion", "restaurantes", "transporte", "vivienda", "suministros",
  "salud", "ocio", "ropa", "educacion", "viajes", "regalos",
  "suscripciones", "impuestos", "trabajo", "ahorro", "otros",
];
const INCOME_CATEGORIES = [
  "salario", "freelance", "ventas", "alquiler", "intereses", "regalo", "ahorro", "otros",
];
const TAX_CATEGORIES = [
  "iva", "irpf", "seguridad_social", "sociedades", "municipales", "otros",
];

const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

type LedgerFilter = "conjunto" | "personal" | "empresa";

export default function Finanzas() {
  const [month, setMonth] = useState(currentMonth);
  const [range, setRange] = useState<6 | 12>(6);
  const [scope, setScope] = useState<"global" | "month">("global");
  const [ledger, setLedger] = useState<LedgerFilter>("personal");
  const [report, setReport] = useState<Report | null>(null);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showRecurring, setShowRecurring] = useState(false);
  const [editTx, setEditTx] = useState<Tx | null>(null);
  const [txFilter, setTxFilter] = useState<"todos" | "proximamente" | "fijos">("todos");
  const [source, setSource] = useState<"todos" | keyof SourceBucket>("todos");
  const [movOpen, setMovOpen] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [archivedTxs, setArchivedTxs] = useState<Tx[]>([]);
  const [archivedQ, setArchivedQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = ledger === "conjunto" ? "" : `&ledger=${ledger}`;
      const res = await fetch(`/api/finance?month=${month}&months=${range}&scope=${scope}${q}`);
      if (!res.ok) return; // 500 transitorio: conserva datos previos
      const data = await res.json();
      setReport(data.report);
      setTxs(data.transactions ?? []);
      setSeries(data.series ?? []);
    } catch {
      /* red: conserva datos previos */
    } finally {
      setLoading(false);
    }
  }, [month, ledger, range, scope]);

  useEffect(() => {
    load();
  }, [load]);

  // El origen (personal/empresa/rentas) es un filtro, no un apilado de tonos
  // dentro de cada barra: personal/empresa/rentas son categorias sin orden
  // natural, y la rampa de luminosidad dejaba el tramo oscuro casi invisible.
  const hasBreakdown = series.some((d) => d.incomeBy || d.expenseBy);
  const chartSeries = useMemo(
    () =>
      source === "todos"
        ? series
        : series.map((d) => ({
            month: d.month,
            income: d.incomeBy?.[source] ?? 0,
            expense: d.expenseBy?.[source] ?? 0,
            tax: 0,
            projected: d.projected,
          })),
    [series, source]
  );

  const loadArchived = useCallback(async () => {
    try {
      const res = await fetch(`/api/finance/archived?q=${encodeURIComponent(archivedQ)}`);
      if (res.ok) setArchivedTxs((await res.json()).transactions ?? []);
    } catch {
      /* red: conserva datos previos */
    }
  }, [archivedQ]);

  useEffect(() => {
    if (showArchived) loadArchived();
  }, [showArchived, loadArchived]);

  async function archive(id: string, on = true) {
    await fetch("/api/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, archived: on }),
    });
    load();
    if (showArchived) loadArchived();
  }

  async function remove(id: string) {
    if (!confirm("¿Borrar este movimiento?")) return;
    await fetch("/api/finance", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  }

  async function markCobrado(id: string) {
    if (!confirm("¿Seguro que has cobrado este ingreso?")) return;
    await fetch("/api/finance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, pending: false, date: new Date().toISOString().slice(0, 10) }),
    });
    load();
  }

  const maxCat = report?.expenses_by_category[0]?.amount ?? 0;
  const pendingCount = txs.filter((t) => t.pending).length;
  const fijosCount = txs.filter((t) => t.recurring_id).length;
  const visibleTxs =
    txFilter === "proximamente"
      ? txs.filter((t) => t.pending)
      : txFilter === "fijos"
      ? txs.filter((t) => t.recurring_id)
      : txs;

  return (
    <main className="min-h-screen bg-neutral-950 text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-neutral-800">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-lg font-bold"
          >
            S
          </Link>
          <div>
            <h1 className="text-lg font-semibold">Finanzas</h1>
            <p className="text-xs text-neutral-400">Contabilidad personal</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            href="/finanzas/ratios"
            className="text-sm text-neutral-400 hover:text-amber-500 transition-colors"
          >
            Ratios
          </Link>
          <Link
            href="/finanzas/rentas"
            className="text-sm text-neutral-400 hover:text-amber-500 transition-colors"
          >
            Rentas
          </Link>
          <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-900 p-0.5">
            {(["global", "month"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-md text-sm transition-colors ${
                  scope === s ? "bg-amber-600 text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                {s === "global" ? "Global" : "Mes"}
              </button>
            ))}
          </div>
          {scope === "month" && (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
            />
          )}
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-neutral-800 bg-neutral-900 p-1">
            {(["personal", "empresa", "conjunto"] as LedgerFilter[]).map((l) => (
              <button
                key={l}
                onClick={() => setLedger(l)}
                className={`px-3 sm:px-4 py-1.5 rounded-lg text-sm capitalize transition-colors ${
                  ledger === l
                    ? "bg-amber-600 text-white"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowRecurring(true)}
              className="shrink-0 rounded-xl border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 px-4 py-2 text-sm font-medium transition-colors"
            >
              Fijos
            </button>
            <button
              onClick={() => setShowForm(true)}
              className="shrink-0 rounded-xl bg-amber-600 hover:bg-amber-500 px-4 py-2 text-sm font-medium transition-colors"
            >
              + Añadir
            </button>
          </div>
        </div>

        <NotesPostit />

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card label="Ingresos" value={report?.income ?? 0} accent="text-emerald-400" />
          <Card label="Gastos" value={report?.expense ?? 0} accent="text-rose-400" />
          <Card label="Impuestos" value={report?.tax ?? 0} accent="text-amber-400" />
          <Card
            label="Balance"
            value={report?.balance ?? 0}
            accent={(report?.balance ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"}
          />
        </section>

        <section className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-neutral-300">
              Evolución · ingresos, gastos e impuestos
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {hasBreakdown && (
                <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-950 p-0.5">
                  {(["todos", "personal", "empresa", "rentas"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setSource(s)}
                      className={`px-2.5 py-1 rounded-md text-xs capitalize transition-colors ${
                        source === s ? "bg-amber-600 text-white" : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {scope === "month" && (
                <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-950 p-0.5">
                  {([6, 12] as const).map((r) => (
                    <button
                      key={r}
                      onClick={() => setRange(r)}
                      className={`px-3 py-1 rounded-md text-xs transition-colors ${
                        range === r ? "bg-amber-600 text-white" : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      {r === 6 ? "6 meses" : "1 año"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <MonthlyChart data={chartSeries} accumulate={scope === "global"} />
          {source !== "todos" && (
            <p className="mt-2 text-center text-[11px] text-neutral-500">
              Los impuestos no se desglosan por origen: en esta vista no se muestran.
            </p>
          )}
        </section>

        <section className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
          <h2 className="text-sm font-semibold text-neutral-300 mb-4">Gastos por categoría</h2>
          {loading ? (
            <p className="text-neutral-500 text-sm">Cargando…</p>
          ) : report && report.expenses_by_category.length > 0 ? (
            <div className="space-y-3">
              {report.expenses_by_category.map((c) => (
                <div key={c.category}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="capitalize text-neutral-300">{c.category}</span>
                    <span className="text-neutral-400">{eur(c.amount)}</span>
                  </div>
                  <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-600 rounded-full"
                      style={{ width: `${maxCat ? (c.amount / maxCat) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-neutral-500 text-sm">Sin gastos este mes.</p>
          )}
        </section>

        {report && report.taxes_by_category.length > 0 && (
          <section className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
            <h2 className="text-sm font-semibold text-neutral-300 mb-4">Impuestos por categoría</h2>
            <div className="space-y-3">
              {report.taxes_by_category.map((c) => (
                <div key={c.category}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="uppercase text-neutral-300">{c.category.replace("_", " ")}</span>
                    <span className="text-neutral-400">{eur(c.amount)}</span>
                  </div>
                  <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-yellow-500 rounded-full"
                      style={{
                        width: `${
                          report.taxes_by_category[0].amount
                            ? (c.amount / report.taxes_by_category[0].amount) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-neutral-300">
              {showArchived ? "Archivados" : "Movimientos"} (
              {showArchived ? archivedTxs.length : visibleTxs.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {!showArchived && (
                <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-950 p-0.5">
                  {(["todos", "proximamente", "fijos"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setTxFilter(f)}
                      className={`px-3 py-1 rounded-md text-xs transition-colors ${
                        txFilter === f ? "bg-amber-600 text-white" : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      {f === "todos"
                        ? "Todos"
                        : f === "proximamente"
                        ? `Próximamente${pendingCount ? ` (${pendingCount})` : ""}`
                        : `Fijos${fijosCount ? ` (${fijosCount})` : ""}`}
                    </button>
                  ))}
                </div>
              )}
              <button
                onClick={() => {
                  setShowArchived((s) => !s);
                  setMovOpen(true);
                }}
                className="rounded-lg border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 px-3 py-1 text-xs text-neutral-300 transition-colors"
              >
                {showArchived ? "← Movimientos" : "Archivados"}
              </button>
              <button
                onClick={() => setMovOpen((o) => !o)}
                className="text-xs text-neutral-400 hover:text-white transition-colors px-2 py-1"
              >
                {movOpen ? "Plegar" : "Desplegar"}
              </button>
            </div>
          </div>

          {!movOpen ? null : showArchived ? (
            <div className="space-y-3">
              <input
                type="text"
                value={archivedQ}
                onChange={(e) => setArchivedQ(e.target.value)}
                placeholder="Buscar nombre o referencia catastral…"
                className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
              />
              {archivedTxs.length === 0 ? (
                <p className="text-neutral-500 text-sm">
                  {archivedQ ? "Sin resultados." : "No hay movimientos archivados."}
                </p>
              ) : (
                <div className="divide-y divide-neutral-800">
                  {archivedTxs.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 py-3">
                      <div
                        onClick={() => setEditTx(t)}
                        className="flex-1 min-w-0 cursor-pointer"
                      >
                        <p className="text-sm truncate">
                          <span className="capitalize">{t.category}</span>
                          {t.description ? (
                            <span className="text-neutral-400"> · {t.description}</span>
                          ) : null}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {t.subcategory ? (
                            <span className="text-neutral-400">{t.subcategory} · </span>
                          ) : null}
                          {t.occurred_at} · {t.account}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-medium tabular-nums ${
                          t.type === "income"
                            ? "text-emerald-400"
                            : t.type === "tax"
                            ? "text-amber-400"
                            : "text-rose-400"
                        }`}
                      >
                        {t.type === "income" ? "+" : "−"}
                        {eur(t.amount)}
                      </span>
                      <button
                        onClick={() => archive(t.id, false)}
                        className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 px-2.5 py-1 text-xs font-medium transition-colors"
                      >
                        Desarchivar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : visibleTxs.length === 0 && !loading ? (
            <p className="text-neutral-500 text-sm">
              {txFilter === "proximamente"
                ? "Sin ingresos por cobrar."
                : txFilter === "fijos"
                ? "Sin gastos fijos este mes."
                : "Sin movimientos. Registra gastos hablando con Sócrates: “gasté 40 en el super”."}
            </p>
          ) : (
            <div className="divide-y divide-neutral-800">
              {visibleTxs.map((t) => (
                <div key={t.id} className="flex items-center gap-3 py-3 group">
                  <div
                    onClick={() => setEditTx(t)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <p className="text-sm truncate">
                      <span className="capitalize">{t.category}</span>
                      {t.pending ? (
                        <span className="ml-2 rounded-full bg-amber-500/15 text-amber-400 px-2 py-0.5 text-[10px] font-medium align-middle">
                          Próximamente
                        </span>
                      ) : null}
                      {t.recurring_id ? (
                        <span className="ml-2 rounded-full bg-sky-500/15 text-sky-400 px-2 py-0.5 text-[10px] font-medium align-middle">
                          Fijo
                        </span>
                      ) : null}
                      {t.apartado ? (
                        <span className="ml-2 rounded-full bg-violet-500/15 text-violet-300 px-2 py-0.5 text-[10px] font-medium align-middle">
                          {APARTADO_LABEL[t.apartado]}
                        </span>
                      ) : null}
                      {t.description ? (
                        <span className="text-neutral-400"> · {t.description}</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {t.subcategory ? (
                        <span className="text-neutral-400">{t.subcategory} · </span>
                      ) : null}
                      {t.occurred_at} · {t.account}
                      {t.receipt_path ? (
                        <>
                          {" · "}
                          <a
                            href={`/api/finance/receipt?path=${encodeURIComponent(t.receipt_path)}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-amber-400 hover:underline"
                          >
                            📎 factura
                          </a>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-medium tabular-nums ${
                      t.pending
                        ? "text-neutral-500 line-through"
                        : t.type === "income"
                        ? "text-emerald-400"
                        : t.type === "tax"
                        ? "text-amber-400"
                        : "text-rose-400"
                    }`}
                  >
                    {t.type === "income" ? "+" : "−"}
                    {eur(t.amount)}
                  </span>
                  {t.pending ? (
                    <button
                      onClick={() => markCobrado(t.id)}
                      className="shrink-0 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-xs font-medium transition-colors"
                    >
                      Cobrado
                    </button>
                  ) : null}
                  <button
                    onClick={() => archive(t.id, true)}
                    className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-950 hover:bg-neutral-800 px-2.5 py-1 text-xs font-medium transition-colors"
                  >
                    Archivar
                  </button>
                  <button
                    onClick={() => remove(t.id)}
                    className="hidden sm:block opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-rose-400 transition text-xs"
                    aria-label="Borrar"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {showForm && (
        <NewTxForm
          defaultLedger={ledger === "conjunto" ? "personal" : ledger}
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
        />
      )}

      {editTx && (
        <NewTxForm
          defaultLedger={editTx.ledger}
          editTx={editTx}
          onClose={() => setEditTx(null)}
          onSaved={() => {
            setEditTx(null);
            load();
          }}
        />
      )}

      {showRecurring && (
        <RecurringModal
          defaultLedger={ledger === "conjunto" ? "personal" : ledger}
          onClose={() => setShowRecurring(false)}
          onChanged={load}
        />
      )}
    </main>
  );
}

function NewTxForm({
  defaultLedger,
  editTx,
  onClose,
  onSaved,
}: {
  defaultLedger: "personal" | "empresa";
  editTx?: Tx | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<TxType>(editTx?.type ?? "expense");
  const [ledger, setLedger] = useState<"personal" | "empresa">(editTx?.ledger ?? defaultLedger);
  const [amount, setAmount] = useState(editTx ? String(editTx.amount).replace(".", ",") : "");
  const [category, setCategory] = useState(editTx?.category ?? EXPENSE_CATEGORIES[0]);
  const [subcategory, setSubcategory] = useState(editTx?.subcategory ?? "");
  const [description, setDescription] = useState(editTx?.description ?? "");
  const [account, setAccount] = useState(editTx?.account ?? "banco");
  const [apartado, setApartado] = useState<Apartado | "">(editTx?.apartado ?? "");
  const [date, setDate] = useState(editTx?.occurred_at ?? (() => new Date().toISOString().slice(0, 10)));
  const [pending, setPending] = useState(editTx?.pending ?? false);
  const [fixed, setFixed] = useState(
    editTx ? editTx.type === "income" && !!editTx.recurring_id : false
  );
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const catsFor = (t: TxType) =>
    t === "expense" ? EXPENSE_CATEGORIES : t === "tax" ? TAX_CATEGORIES : INCOME_CATEGORIES;
  const cats = catsFor(type);

  function changeType(t: TxType) {
    setType(t);
    setCategory(catsFor(t)[0]);
    if (t !== "income") {
      setPending(false);
      setFixed(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!(value > 0)) {
      setError("Introduce un importe válido.");
      return;
    }
    if (file && file.type !== "application/pdf") {
      setError("La factura debe ser un PDF.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editTx) {
        const res = await fetch("/api/finance", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editTx.id,
            amount: value,
            type,
            ledger,
            category,
            subcategory: subcategory.trim() || null,
            description: description.trim() || null,
            account: account.trim() || undefined,
            apartado: apartado || null,
            date,
            pending,
            fixed: type === "income" ? fixed : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "No se pudo guardar.");
          return;
        }
        onSaved();
        return;
      }

      let receipt_path: string | undefined;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        const up = await fetch("/api/finance/receipt", { method: "POST", body: fd });
        const upData = await up.json();
        if (!up.ok) {
          setError(upData.error ?? "No se pudo subir el PDF.");
          return;
        }
        receipt_path = upData.path;
      }

      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: value,
          type,
          ledger,
          category,
          subcategory: subcategory.trim() || undefined,
          description: description.trim() || undefined,
          account: account.trim() || undefined,
          apartado: apartado || undefined,
          date,
          pending,
          fixed: type === "income" ? fixed : undefined,
          receipt_path,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo guardar.");
        return;
      }
      onSaved();
    } catch {
      setError("Error de red.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="w-full sm:max-w-md bg-neutral-900 border border-neutral-800 rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{editTx ? "Editar movimiento" : "Nuevo movimiento"}</h2>
          <button type="button" onClick={onClose} className="text-neutral-500 hover:text-white">
            ✕
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["expense", "income", "tax"] as const).map((t) => {
            const active =
              t === "expense" ? "bg-rose-600" : t === "income" ? "bg-emerald-600" : "bg-amber-600";
            const label = t === "expense" ? "Gasto" : t === "income" ? "Ingreso" : "Impuesto";
            return (
              <button
                key={t}
                type="button"
                onClick={() => changeType(t)}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                  type === t ? `${active} text-white` : "bg-neutral-800 text-neutral-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(["personal", "empresa"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLedger(l)}
              className={`py-2 rounded-lg text-sm capitalize transition-colors ${
                ledger === l ? "bg-amber-600 text-white" : "bg-neutral-800 text-neutral-400 hover:text-white"
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-xs text-neutral-400">Importe (€)</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            autoFocus
            className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-neutral-400">Categoría</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm capitalize"
            >
              {cats.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-neutral-400">Fecha</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>

        {type === "income" && (
          <div className="space-y-2">
            <label className="flex items-center gap-2 rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pending}
                onChange={(e) => {
                  setPending(e.target.checked);
                  if (e.target.checked) setFixed(false);
                }}
                className="accent-amber-500"
              />
              <span className="text-sm">
                Próximamente <span className="text-neutral-500">(por cobrar — no cuenta hasta marcarlo cobrado)</span>
              </span>
            </label>
            <label className="flex items-center gap-2 rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={fixed}
                onChange={(e) => {
                  setFixed(e.target.checked);
                  if (e.target.checked) setPending(false);
                }}
                className="accent-emerald-500"
              />
              <span className="text-sm">
                Ingreso fijo <span className="text-neutral-500">(se repite cada mes y entra en la proyección)</span>
              </span>
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-neutral-400">Subcategoría</span>
            <input
              type="text"
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              placeholder="opcional"
              className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs text-neutral-400">Cuenta</span>
            <input
              type="text"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="banco"
              className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-neutral-400">
            Apartado <span className="text-neutral-600">(para ratios)</span>
          </span>
          <select
            value={apartado}
            onChange={(e) => setApartado(e.target.value as Apartado | "")}
            className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">— ninguno</option>
            <option value="estilo_vida">Estilo de vida</option>
            <option value="ahorro">Ahorro</option>
            <option value="deuda">Deuda (amortización)</option>
          </select>
          {apartado === "deuda" && type !== "expense" ? (
            <span className="mt-1 block text-[11px] text-amber-400/80">
              La deuda solo baja con gastos (pagos). Un ingreso en “Deuda” no la amortiza.
            </span>
          ) : null}
        </label>

        <label className="block">
          <span className="text-xs text-neutral-400">Descripción</span>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="opcional"
            className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
          />
        </label>

        {!editTx && (
          <label className="block">
            <span className="text-xs text-neutral-400">Factura (PDF, opcional)</span>
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1 w-full text-sm text-neutral-400 file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-800 file:px-3 file:py-1.5 file:text-sm file:text-white hover:file:bg-neutral-700"
            />
          </label>
        )}

        {error && <p className="text-sm text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 py-2.5 text-sm font-medium transition-colors"
        >
          {saving ? "Guardando…" : editTx ? "Guardar cambios" : "Guardar movimiento"}
        </button>
      </form>
    </div>
  );
}

const INCOME_BASE = SERIES.income;
const EXPENSE_BASE = SERIES.expense;
const TAX_BASE = SERIES.tax;
const NET_COLOR = SERIES.net;

function MonthlyChart({ data, accumulate = false }: { data: SeriesPoint[]; accumulate?: boolean }) {
  const [visible, setVisible] = useState({ income: true, expense: true, tax: true, net: true });
  const [hover, setHover] = useState<number | null>(null);
  const { ref, width } = useChartWidth(320);
  const toggle = (k: keyof typeof visible) => setVisible((v) => ({ ...v, [k]: !v[k] }));

  // El viewBox va 1:1 con los pixeles reales: nada se reescala, asi que las
  // fuentes se leen igual en movil y el tooltip se posiciona en px exactos.
  const W = width;
  const H = 230;
  const pad = { top: 16, bottom: 38, left: 56, right: 14 };
  const chartH = H - pad.top - pad.bottom;
  const chartW = Math.max(1, W - pad.left - pad.right);

  const months = data.map((d) => d.month);
  const perMonthNet = data.map((d) => d.income - d.expense - d.tax);
  // En "global" la línea es el saldo acumulado (running total); si no, neto por mes.
  let run = 0;
  const net = accumulate ? perMonthNet.map((v) => (run += v)) : perMonthNet;
  const barMax = Math.max(
    0,
    ...data.flatMap((d) => [
      visible.income ? d.income : 0,
      visible.expense ? d.expense : 0,
      visible.tax ? d.tax : 0,
    ])
  );
  const netVals = visible.net && net.length > 0 ? net : [0];
  const { min, max, ticks } = niceScale(Math.min(0, ...netVals), Math.max(barMax, ...netVals));
  const span = max - min || 1;
  const y = (v: number) => pad.top + chartH * (1 - (v - min) / span);
  const baseY = y(0);

  const groupW = chartW / Math.max(1, data.length);
  const barW = Math.max(3, Math.min(18, groupW / 4.2));
  const cx = (i: number) => pad.left + groupW * i + groupW / 2;

  // El indice de hover se acota al rango vigente: al cambiar 12 → 6 meses el
  // indice anterior puede quedar fuera.
  const hi = hover != null && hover >= 0 && hover < data.length ? hover : null;
  const hd = hi != null ? data[hi] : null;

  const bar = (key: string, xc: number, v: number, color: string, projected: boolean) =>
    v > 0 ? (
      <path
        key={key}
        d={barPath(xc, barW, y(v), baseY)}
        fill={color}
        fillOpacity={projected ? 0.4 : 1}
      />
    ) : null;

  const netPts = net.map((v, i) => `${cx(i)},${y(v)}`);
  const firstProj = data.findIndex((d) => d.projected);
  const splitIdx = firstProj === -1 ? net.length : firstProj; // primer proyectado
  const lastIdx = net.length - 1;

  const legendBtn = (k: keyof typeof visible, label: string, swatch: React.ReactNode) => (
    <button
      type="button"
      onClick={() => toggle(k)}
      title="Mostrar / ocultar"
      className={`flex items-center gap-1.5 cursor-pointer rounded-md px-2 py-0.5 border transition-colors ${
        visible[k]
          ? "border-neutral-700 text-neutral-200 hover:bg-neutral-800"
          : "border-neutral-800 text-neutral-500 hover:text-neutral-300"
      }`}
    >
      {swatch}
      <span className={visible[k] ? "" : "line-through"}>{label}</span>
    </button>
  );

  // Un unico manejador de puntero cubre raton y tactil (antes solo habia
  // onMouseEnter, asi que en el movil no habia forma de leer los valores).
  const pick = (clientX: number, target: SVGSVGElement) => {
    const r = target.getBoundingClientRect();
    const i = Math.floor(((clientX - r.left) * (W / r.width) - pad.left) / groupW);
    setHover(i >= 0 && i < data.length ? i : null);
  };
  const onKey = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      setHover((h) => Math.min(data.length - 1, Math.max(0, (h ?? (d > 0 ? -1 : data.length)) + d)));
    } else if (e.key === "Escape") {
      setHover(null);
    }
  };

  const tipLeft = hi != null ? Math.min(Math.max(cx(hi), 76), Math.max(76, W - 76)) : 0;

  return (
    <div ref={ref} className="relative w-full">
      {data.length === 0 ? (
        <p className="text-neutral-500 text-sm">Sin datos.</p>
      ) : (
        <>
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            tabIndex={0}
            aria-label={`Evolución mensual de ingresos, gastos e impuestos. ${data.length} meses. Usa las flechas para recorrer los meses.`}
            className="block outline-none focus-visible:ring-1 focus-visible:ring-neutral-600 rounded"
            style={{ touchAction: "pan-y" }}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
            onPointerLeave={() => setHover(null)}
            onBlur={() => setHover(null)}
            onKeyDown={onKey}
          >
            {ticks.map((t, i) => (
              <g key={i}>
                <line
                  x1={pad.left}
                  y1={y(t)}
                  x2={W - pad.right}
                  y2={y(t)}
                  stroke={GRID}
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={y(t) + 4}
                  textAnchor="end"
                  fontSize={CHART_FONT}
                  fill={INK_DIM}
                  className="tabular-nums"
                >
                  {fmtTick(t, i === ticks.length - 1)}
                </text>
              </g>
            ))}
            {min < 0 && (
              <line
                x1={pad.left}
                y1={baseY}
                x2={W - pad.right}
                y2={baseY}
                stroke={AXIS}
                strokeWidth={1}
              />
            )}

            {hi != null && (
              <rect
                x={pad.left + groupW * hi}
                y={pad.top}
                width={groupW}
                height={chartH}
                fill="#ffffff"
                opacity={0.04}
              />
            )}

            {data.map((d, i) => {
              const c = cx(i);
              const proj = !!d.projected;
              return (
                <g key={d.month}>
                  {visible.income && bar(`inc-${i}`, c - barW * 1.5 - 2, d.income, INCOME_BASE, proj)}
                  {visible.expense && bar(`exp-${i}`, c - barW / 2, d.expense, EXPENSE_BASE, proj)}
                  {visible.tax && bar(`tax-${i}`, c + barW / 2 + 2, d.tax, TAX_BASE, proj)}
                  <text
                    x={c}
                    y={H - 20}
                    textAnchor="middle"
                    fontSize={CHART_FONT}
                    fill={INK}
                  >
                    {monthTick(months, i)}
                  </text>
                  {proj && (
                    <text x={c} y={H - 7} textAnchor="middle" fontSize={9} fill={INK_DIM}>
                      proy.
                    </text>
                  )}
                </g>
              );
            })}

            {visible.net && (
              <>
                <polyline
                  points={netPts.slice(0, splitIdx + 1).join(" ")}
                  fill="none"
                  stroke={NET_COLOR}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {splitIdx < net.length - 1 && (
                  <polyline
                    points={netPts.slice(splitIdx).join(" ")}
                    fill="none"
                    stroke={NET_COLOR}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                    opacity={0.7}
                  />
                )}
                {/* Marcador solo en el ultimo punto y en el mes activo: un
                    punto en cada mes era ruido y quedaba por debajo de 8px. */}
                {[lastIdx, hi].map((i) =>
                  i == null || i < 0 ? null : (
                    <circle
                      key={`dot-${i}`}
                      cx={cx(i)}
                      cy={y(net[i])}
                      r={4}
                      fill={NET_COLOR}
                      stroke={SURFACE}
                      strokeWidth={2}
                    />
                  )
                )}
              </>
            )}
          </svg>

          {hd && hi != null && (
            <div
              className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-lg border border-neutral-700 bg-neutral-950/95 px-3 py-2 text-[11px] shadow-xl"
              style={{ left: tipLeft, minWidth: 140 }}
            >
              <p className="mb-1 font-medium text-neutral-200">
                {monthName(hd.month)}
                {hd.projected ? <span className="text-neutral-500"> · proyección</span> : null}
              </p>
              <TipRow color={INCOME_BASE} label="Ingresos" value={hd.income} />
              <TipRow color={EXPENSE_BASE} label="Gastos" value={hd.expense} />
              <TipRow color={TAX_BASE} label="Impuestos" value={hd.tax} />
              <div className="mt-1 border-t border-neutral-800 pt-1">
                <TipRow
                  color={NET_COLOR}
                  label={accumulate ? "Saldo acum." : "Neto"}
                  value={accumulate ? net[hi] : hd.income - hd.expense - hd.tax}
                  bold
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 justify-center mt-3 text-xs text-neutral-400">
            {legendBtn(
              "income",
              "Ingresos",
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: INCOME_BASE }} />
            )}
            {legendBtn(
              "expense",
              "Gastos",
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: EXPENSE_BASE }} />
            )}
            {legendBtn(
              "tax",
              "Impuestos",
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: TAX_BASE }} />
            )}
            {legendBtn(
              "net",
              accumulate ? "Saldo acum." : "Neto",
              <span className="inline-block w-4 border-t-2 border-neutral-200" />
            )}
            <span className="flex items-center gap-1.5 px-2 py-0.5">
              <span
                className="w-3 h-3 rounded-sm inline-block border border-neutral-600 opacity-40"
                style={{ background: "#9ca3af" }}
              />
              Proyección
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function TipRow({
  color,
  label,
  value,
  bold,
}: {
  color: string;
  label: string;
  value: number;
  bold?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-neutral-400">
        <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: color }} />
        {label}
      </span>
      <span className={`tabular-nums ${bold ? "font-semibold text-neutral-100" : "text-neutral-300"}`}>
        {eur(value)}
      </span>
    </div>
  );
}


function RecurringModal({
  defaultLedger,
  onClose,
  onChanged,
}: {
  defaultLedger: "personal" | "empresa";
  onClose: () => void;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<Recurring[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<"expense" | "tax">("expense");
  const [ledger, setLedger] = useState<"personal" | "empresa">(defaultLedger);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [account, setAccount] = useState("banco");
  const [day, setDay] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cats = type === "tax" ? TAX_CATEGORIES : EXPENSE_CATEGORIES;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/finance/recurring");
      if (res.ok) {
        const all = ((await res.json()).recurring ?? []) as Recurring[];
        setItems(all.filter((r) => (r.type as string) !== "income")); // ingresos fijos se gestionan en el movimiento
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function changeType(t: "expense" | "tax") {
    setType(t);
    setCategory((t === "tax" ? TAX_CATEGORIES : EXPENSE_CATEGORIES)[0]);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount.replace(",", "."));
    if (!(value > 0)) {
      setError("Introduce un importe válido.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: value,
          type,
          ledger,
          category,
          description: description.trim() || undefined,
          account: account.trim() || undefined,
          day_of_month: Number(day) || 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo guardar.");
        return;
      }
      setAmount("");
      setDescription("");
      await load();
      onChanged();
    } catch {
      setError("Error de red.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este gasto fijo?")) return;
    const purge = confirm(
      "¿Borrar también los movimientos ya registrados de este fijo?\n\nAceptar = sí (para unificar duplicados)\nCancelar = conservarlos"
    );
    await fetch("/api/finance/recurring", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, purge }),
    });
    await load();
    onChanged();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-neutral-900 border border-neutral-800 rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Gastos fijos mensuales</h2>
          <button type="button" onClick={onClose} className="text-neutral-500 hover:text-white">
            ✕
          </button>
        </div>

        <p className="text-xs text-neutral-500">
          Se registran solos cada mes en el día indicado.
        </p>

        {loading ? (
          <p className="text-neutral-500 text-sm">Cargando…</p>
        ) : items.length === 0 ? (
          <p className="text-neutral-500 text-sm">Sin gastos fijos todavía.</p>
        ) : (
          <div className="divide-y divide-neutral-800">
            {items.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-2 group">
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">
                    <span className="capitalize">{r.category}</span>
                    {r.description ? (
                      <span className="text-neutral-400"> · {r.description}</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-neutral-500">
                    día {r.day_of_month} · {r.ledger} · {r.account}
                    {r.type === "tax" ? " · impuesto" : ""}
                  </p>
                </div>
                <span className="text-sm font-medium tabular-nums text-rose-400">
                  {eur(r.amount)}
                </span>
                <button
                  onClick={() => remove(r.id)}
                  className="opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-rose-400 transition text-xs"
                  aria-label="Eliminar"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={add} className="space-y-3 border-t border-neutral-800 pt-4">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "tax"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => changeType(t)}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                  type === t
                    ? t === "tax"
                      ? "bg-amber-600 text-white"
                      : "bg-rose-600 text-white"
                    : "bg-neutral-800 text-neutral-400 hover:text-white"
                }`}
              >
                {t === "tax" ? "Impuesto" : "Gasto"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(["personal", "empresa"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLedger(l)}
                className={`py-2 rounded-lg text-sm capitalize transition-colors ${
                  ledger === l ? "bg-amber-600 text-white" : "bg-neutral-800 text-neutral-400 hover:text-white"
                }`}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-neutral-400">Importe (€)</span>
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-neutral-400">Día del mes</span>
              <input
                type="number"
                min={1}
                max={28}
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-neutral-400">Categoría</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm capitalize"
              >
                {cats.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-neutral-400">Cuenta</span>
              <input
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="banco"
                className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-neutral-400">Descripción</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ej: alquiler, Netflix"
              className="mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>

          {error && <p className="text-sm text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 py-2.5 text-sm font-medium transition-colors"
          >
            {saving ? "Guardando…" : "Añadir gasto fijo"}
          </button>
        </form>
      </div>
    </div>
  );
}

type Note = {
  id: string;
  content: string;
  color: string;
  created_at: string;
  deleted_at?: string | null;
};

const NOTE_COLORS: Record<string, string> = {
  amber: "bg-amber-200 text-amber-950 shadow-amber-900/30",
  rose: "bg-rose-200 text-rose-950 shadow-rose-900/30",
  sky: "bg-sky-200 text-sky-950 shadow-sky-900/30",
  emerald: "bg-emerald-200 text-emerald-950 shadow-emerald-900/30",
};
const COLOR_CYCLE = ["amber", "rose", "sky", "emerald"];

const TRASH_DAYS = 3;

// Nota-tabla: se guarda como una nota normal cuyo "color" es el tipo de tabla
// y el contenido es un JSON con las filas. Cada tipo tiene columnas fijas.
type TableKind = "table" | "ofertas";

const TABLE_KINDS = {
  table: {
    titulo: "Facturación por inmueble",
    cols: ["Ref. Catastral", "Cliente", "E/P", "Fac. Env.", "Cobrado"],
    keys: ["ref", "cliente", "ep", "fac", "cobrado"],
  },
  ofertas: {
    titulo: "Mesa De Ofertas Clientes",
    cols: ["Cliente", "Inmueble", "Oferta", "Estado", "Fecha"],
    keys: ["cliente", "inmueble", "oferta", "estado", "fecha"],
  },
} as const satisfies Record<string, { titulo: string; cols: string[]; keys: string[] }>;

const TABLE_KIND_LIST = ["table", "ofertas"] as const;
const isTableKind = (color: string): color is TableKind =>
  (TABLE_KIND_LIST as readonly string[]).includes(color);
const otherKind = (k: TableKind): TableKind => (k === "table" ? "ofertas" : "table");

type TableRow = Record<string, string>;

function emptyRow(kind: TableKind): TableRow {
  return Object.fromEntries(TABLE_KINDS[kind].keys.map((k) => [k, ""]));
}

function parseRows(content: string, kind: TableKind): TableRow[] {
  try {
    const r = JSON.parse(content);
    if (Array.isArray(r) && r.length) return r as TableRow[];
  } catch {
    /* contenido vacío o inválido */
  }
  return [emptyRow(kind)];
}

function NoteTable({
  note,
  onSave,
  onRemove,
}: {
  note: Note;
  onSave: (id: string, content: string) => void;
  onRemove: (id: string) => void;
}) {
  const kind: TableKind = isTableKind(note.color) ? note.color : "table";
  const { titulo, cols, keys } = TABLE_KINDS[kind];
  const [rows, setRows] = useState<TableRow[]>(() => parseRows(note.content, kind));

  const persist = (next: TableRow[]) => {
    setRows(next);
    onSave(note.id, JSON.stringify(next));
  };
  const setCell = (i: number, key: string, value: string) =>
    persist(rows.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  const addRow = () => persist([...rows, emptyRow(kind)]);
  const delRow = (i: number) => persist(rows.filter((_, idx) => idx !== i) || []);

  return (
    <div className="w-full rounded-lg border border-neutral-700 bg-neutral-950/60 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-neutral-400">{titulo}</span>
        <button
          onClick={() => onRemove(note.id)}
          className="text-xs text-neutral-500 hover:text-rose-400 transition-colors"
          aria-label="Borrar tabla"
        >
          ✕
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-neutral-400">
              {cols.map((c) => (
                <th key={c} className="border-b border-neutral-700 px-2 py-1.5 font-medium whitespace-nowrap">
                  {c}
                </th>
              ))}
              <th className="border-b border-neutral-700 px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="group">
                {keys.map((k) => (
                  <td key={k} className="border-b border-neutral-800 px-1 py-0.5">
                    <textarea
                      rows={1}
                      value={row[k] ?? ""}
                      onChange={(e) => {
                        setCell(i, k, e.target.value);
                        e.target.style.height = "auto";
                        e.target.style.height = `${e.target.scrollHeight}px`;
                      }}
                      ref={(el) => {
                        if (el) {
                          el.style.height = "auto";
                          el.style.height = `${el.scrollHeight}px`;
                        }
                      }}
                      className="w-full min-w-[6rem] resize-none overflow-hidden rounded bg-transparent px-1.5 py-1 leading-snug text-neutral-100 focus:bg-neutral-800 focus:outline-none"
                    />
                  </td>
                ))}
                <td className="border-b border-neutral-800 px-1 text-center">
                  <button
                    onClick={() => delRow(i)}
                    className="text-neutral-600 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition"
                    aria-label="Borrar fila"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        onClick={addRow}
        className="mt-2 rounded-lg border border-neutral-700 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-800 transition-colors"
      >
        + Fila
      </button>
    </div>
  );
}

function daysLeft(deletedAt: string) {
  const ms = new Date(deletedAt).getTime() + TRASH_DAYS * 86400000 - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

function NotesPostit() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [trash, setTrash] = useState<Note[]>([]);
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<"notes" | "trash">("notes");
  // Solo se ve una tabla a la vez; el boton alterna entre los dos tipos.
  const [tableKind, setTableKind] = useState<TableKind>("table");

  const load = useCallback(async () => {
    try {
      const [a, t] = await Promise.all([
        fetch("/api/notes"),
        fetch("/api/notes?trash=1"),
      ]);
      if (a.ok) setNotes(await a.json());
      if (t.ok) setTrash(await t.json());
    } catch {
      /* red: conserva notas previas */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function add(color?: string, content = "") {
    const c = color ?? COLOR_CYCLE[notes.length % COLOR_CYCLE.length];
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, color: c }),
    });
    if (res.ok) {
      const created = await res.json();
      setNotes((prev) => [created, ...prev]);
    }
  }

  async function save(id: string, content: string) {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, content } : n)));
    await fetch("/api/notes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, content }),
    }).catch(() => {});
  }

  // Borrado a mano: pasa a la papelera (se puede recuperar 3 días).
  async function remove(id: string) {
    const note = notes.find((n) => n.id === id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (note)
      setTrash((prev) => [{ ...note, deleted_at: new Date().toISOString() }, ...prev]);
    await fetch("/api/notes", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => {});
  }

  async function restore(id: string) {
    const note = trash.find((n) => n.id === id);
    setTrash((prev) => prev.filter((n) => n.id !== id));
    if (note) setNotes((prev) => [{ ...note, deleted_at: null }, ...prev]);
    await fetch("/api/notes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, restore: true }),
    }).catch(() => {});
  }

  async function removeForever(id: string) {
    if (!confirm("¿Borrar esta nota para siempre? No se podrá recuperar.")) return;
    setTrash((prev) => prev.filter((n) => n.id !== id));
    await fetch("/api/notes", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, hard: true }),
    }).catch(() => {});
  }

  return (
    <section className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-neutral-300">
          Notas{" "}
          <span className="text-neutral-500 font-normal">
            · solo se borran a mano · papelera {TRASH_DAYS} días
          </span>
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setView((v) => (v === "notes" ? "trash" : "notes"))}
            className="text-xs text-neutral-400 hover:text-white transition-colors"
          >
            {view === "notes" ? `Papelera (${trash.length})` : "← Notas"}
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="text-xs text-neutral-400 hover:text-white transition-colors"
          >
            {open ? "Ocultar" : "Mostrar"}
          </button>
          {view === "notes" && (
            <>
              <button
                onClick={() => setTableKind(otherKind)}
                title="Cambiar de tabla"
                className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-800 transition-colors"
              >
                {TABLE_KINDS[otherKind(tableKind)].titulo} ⇄
              </button>
              <button
                onClick={() => add(tableKind, JSON.stringify([emptyRow(tableKind)]))}
                className="rounded-lg bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 text-xs font-medium transition-colors"
              >
                + Tabla
              </button>
              <button
                onClick={() => add()}
                className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-medium transition-colors"
              >
                + Nota
              </button>
            </>
          )}
        </div>
      </div>

      {open && view === "notes" &&
        (notes.length === 0 ? (
          <p className="text-neutral-500 text-sm">Sin notas. Añade un post-it.</p>
        ) : (
          <div className="space-y-4">
            {notes.filter((n) => n.color === tableKind).length === 0 ? (
              <p className="text-neutral-500 text-sm">
                Sin tablas en «{TABLE_KINDS[tableKind].titulo}». Pulsa + Tabla para crear una.
              </p>
            ) : (
              notes
                .filter((n) => n.color === tableKind)
                .map((n) => (
                  <NoteTable key={n.id} note={n} onSave={save} onRemove={remove} />
                ))
            )}
            <div className="flex flex-wrap gap-4">
            {notes.filter((n) => !isTableKind(n.color)).map((n, i) => (
              <div
                key={n.id}
                className={`group relative w-44 h-44 rounded-sm p-3 shadow-lg ${
                  NOTE_COLORS[n.color] ?? NOTE_COLORS.amber
                } ${i % 2 ? "rotate-1" : "-rotate-1"}`}
              >
                <button
                  onClick={() => remove(n.id)}
                  className="absolute top-1 right-1.5 text-black/30 hover:text-black/70 opacity-0 group-hover:opacity-100 transition text-sm"
                  aria-label="Borrar nota"
                >
                  ✕
                </button>
                <textarea
                  defaultValue={n.content}
                  onBlur={(e) => {
                    if (e.target.value !== n.content) save(n.id, e.target.value);
                  }}
                  placeholder="Escribe…"
                  className="w-full h-full resize-none bg-transparent text-sm leading-snug placeholder-black/30 focus:outline-none"
                />
              </div>
            ))}
            </div>
          </div>
        ))}

      {open && view === "trash" &&
        (trash.length === 0 ? (
          <p className="text-neutral-500 text-sm">La papelera está vacía.</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {trash.map((n, i) => (
              <div
                key={n.id}
                className={`relative w-44 h-44 rounded-sm p-3 shadow-lg opacity-70 ${
                  NOTE_COLORS[n.color] ?? NOTE_COLORS.amber
                } ${i % 2 ? "rotate-1" : "-rotate-1"}`}
              >
                <div className="w-full h-[calc(100%-2.5rem)] overflow-hidden text-sm leading-snug whitespace-pre-wrap">
                  {n.content || <span className="text-black/30">(vacía)</span>}
                </div>
                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-black/50">
                    {n.deleted_at ? `${daysLeft(n.deleted_at)}d` : ""}
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => restore(n.id)}
                      className="text-[11px] font-medium text-black/70 hover:text-black underline"
                    >
                      Restaurar
                    </button>
                    <button
                      onClick={() => removeForever(n.id)}
                      className="text-[11px] font-medium text-rose-900/70 hover:text-rose-900 underline"
                    >
                      Borrar ya
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
    </section>
  );
}

function Card({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-5">
      <p className="text-xs text-neutral-400 mb-1">{label}</p>
      <p className={`text-2xl font-semibold tabular-nums ${accent}`}>{eur(value)}</p>
    </div>
  );
}
