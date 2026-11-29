"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";

type Period = "week" | "month" | "year" | "global";
type Point = { date: string; value: number };
type FirstLast = { first: number; last: number; change: number; first_on: string; last_on: string } | null;
type Summary = {
  training: {
    sessions: number;
    by_type: Record<string, number>;
    by_location: Record<string, number>;
    sets: number;
    volume_kg: number;
    minutes: number;
    cardio_minutes: number;
    km: number;
    avg_rpe: number | null;
  };
  body: Record<string, FirstLast>;
  health: Record<string, number | null>;
  nutrition: { days_logged: number; avg_kcal: number | null; avg_protein_g: number | null };
};
type ExPoint = { date: string; best_weight: number | null; best_reps: number; best_1rm: number | null; volume: number };
type TopEx = {
  name: string;
  sessions: number;
  first: { date: string; best_weight: number | null; best_reps: number; best_1rm: number | null } | null;
  last: { date: string; best_weight: number | null; best_reps: number; best_1rm: number | null } | null;
};
type SessionSum = {
  id: string;
  date: string;
  location: string;
  type: string;
  day_key: string | null;
  duration_min: number | null;
  rpe: number | null;
  distance_km: number | null;
  deload: boolean;
  exercises: string[];
};
type Data = {
  period: Period;
  range: { from: string; to: string };
  current: Summary;
  previous: Summary | null;
  goal: { goal: string; details: string | null; target_weight_kg: number | null } | null;
  nutrition_plan: { kcal: number; protein_g: number | null; carbs_g: number | null; fat_g: number | null } | null;
  injuries: { area: string; description: string | null; severity: number; started_on: string }[];
  weight_series: Point[];
  steps_series: Point[];
  sleep_series: Point[];
  volume_series: { key: string; volume: number; sessions: number; minutes: number }[];
  exercises: { name: string; sessions: number }[];
  top_exercises: TopEx[];
  selected_exercise: string | null;
  exercise_progress: ExPoint[];
  sessions: SessionSum[];
  labs: { measured_on: string; kind: string; value: number; value2: number | null; unit: string | null }[];
};

const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "Semana" },
  { id: "month", label: "Mes" },
  { id: "year", label: "Año" },
  { id: "global", label: "Global" },
];

const MEASURES: { key: string; label: string; unit: string }[] = [
  { key: "weight_kg", label: "Peso", unit: "kg" },
  { key: "arm_cm", label: "Brazo", unit: "cm" },
  { key: "chest_cm", label: "Pecho", unit: "cm" },
  { key: "shoulders_cm", label: "Hombros", unit: "cm" },
  { key: "thigh_cm", label: "Muslo", unit: "cm" },
  { key: "calf_cm", label: "Gemelo", unit: "cm" },
  { key: "forearm_cm", label: "Antebrazo", unit: "cm" },
  { key: "neck_cm", label: "Cuello", unit: "cm" },
  { key: "waist_cm", label: "Cintura", unit: "cm" },
  { key: "hip_cm", label: "Cadera", unit: "cm" },
  { key: "body_fat_pct", label: "Grasa", unit: "%" },
];

const nf = (n: number, d = 0) => n.toLocaleString("es-ES", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const signed = (n: number, d = 1) => `${n > 0 ? "+" : ""}${nf(n, d)}`;

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
}

function shift(period: Period, ref: string, dir: number): string {
  const d = new Date(`${ref}T12:00:00Z`);
  if (period === "week") d.setUTCDate(d.getUTCDate() + 7 * dir);
  else if (period === "month") d.setUTCMonth(d.getUTCMonth() + dir, 1);
  else if (period === "year") d.setUTCFullYear(d.getUTCFullYear() + dir);
  return d.toISOString().slice(0, 10);
}

function fmtDate(date: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Date(`${date.length === 7 ? `${date}-01` : date}T12:00:00Z`).toLocaleDateString("es-ES", {
    ...opts,
    timeZone: "UTC",
  });
}

function periodLabel(period: Period, range: { from: string; to: string }) {
  if (period === "week") return `${fmtDate(range.from)} – ${fmtDate(range.to)}`;
  if (period === "month") return fmtDate(range.from, { month: "long", year: "numeric" });
  if (period === "year") return range.from.slice(0, 4);
  return `Desde ${fmtDate(range.from, { day: "numeric", month: "short", year: "numeric" })}`;
}

function bucketLabel(period: Period, key: string) {
  if (period === "week") return fmtDate(key, { weekday: "short" });
  if (period === "month") return `Sem ${fmtDate(key)}`;
  return fmtDate(key, { month: "short", year: "2-digit" });
}

// ---------- Graficas (SVG propio, sin dependencias) ----------
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceDomain(values: number[], pad = 0.1): [number, number] {
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  return [min - span * pad, max + span * pad];
}

function LineChart({
  points,
  unit,
  decimals = 1,
  label,
}: {
  points: Point[];
  unit: string;
  decimals?: number;
  label: string;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 200;
  const M = { t: 12, r: 12, b: 26, l: 44 };
  if (points.length === 0)
    return (
      <div ref={wrap}>
        <Empty text="Sin datos en este periodo." />
      </div>
    );

  const xs = points.map((p) => Date.parse(p.date));
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const [yMin, yMax] = niceDomain(points.map((p) => p.value));
  const x = (t: number) => M.l + (xMax === xMin ? (width - M.l - M.r) / 2 : ((t - xMin) / (xMax - xMin)) * (width - M.l - M.r));
  const y = (v: number) => M.t + (1 - (v - yMin) / (yMax - yMin)) * (H - M.t - M.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(xs[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const ticks = [0, 1, 2, 3].map((i) => yMin + ((yMax - yMin) * i) / 3);
  const xLabels = points.length === 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const nearest = (clientX: number, rect: DOMRect) => {
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(xs[i]) - px) < Math.abs(x(xs[best]) - px)) best = i;
    return best;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1));
    if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? points.length) - 1));
  };
  const hp = hover != null ? points[hover] : null;

  return (
    <div ref={wrap} className="relative">
      <svg
        width={width}
        height={H}
        role="img"
        aria-label={label}
        tabIndex={0}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 rounded"
        onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setHover(null)}
        onFocus={() => setHover(points.length - 1)}
        onBlur={() => setHover(null)}
        onKeyDown={onKey}
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={M.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--viz-muted)">
              {nf(t, decimals)}
            </text>
          </g>
        ))}
        {xLabels.map((i) => (
          <text
            key={i}
            x={x(xs[i])}
            y={H - 6}
            textAnchor={i === 0 && points.length > 1 ? "start" : i === points.length - 1 && points.length > 1 ? "end" : "middle"}
            fontSize={11}
            fill="var(--viz-muted)"
          >
            {fmtDate(points[i].date)}
          </text>
        ))}
        <path d={path} fill="none" stroke="var(--viz-series)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.length <= 40 &&
          points.map((p, i) => (
            <circle key={i} cx={x(xs[i])} cy={y(p.value)} r={4} fill="var(--viz-series)" stroke="var(--viz-surface)" strokeWidth={2} />
          ))}
        {hp && hover != null && (
          <g pointerEvents="none">
            <line x1={x(xs[hover])} x2={x(xs[hover])} y1={M.t} y2={H - M.b} stroke="var(--viz-muted)" strokeWidth={1} />
            <circle cx={x(xs[hover])} cy={y(hp.value)} r={5} fill="var(--viz-series)" stroke="var(--viz-surface)" strokeWidth={2} />
          </g>
        )}
      </svg>
      {hp && hover != null && (
        <Tooltip left={x(xs[hover])} width={width} value={`${nf(hp.value, decimals)} ${unit}`} sub={fmtDate(hp.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })} />
      )}
    </div>
  );
}

function BarChart({
  bars,
  unit,
  label,
}: {
  bars: { label: string; value: number; sub?: string }[];
  unit: string;
  label: string;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 200;
  const M = { t: 12, r: 8, b: 26, l: 52 };
  if (bars.length === 0 || bars.every((b) => b.value === 0))
    return (
      <div ref={wrap}>
        <Empty text="Sin volumen registrado en este periodo." />
      </div>
    );

  const max = Math.max(...bars.map((b) => b.value)) * 1.1;
  const slot = (width - M.l - M.r) / bars.length;
  const bw = Math.max(4, Math.min(48, slot - 2));
  const y = (v: number) => M.t + (1 - v / max) * (H - M.t - M.b);
  const base = H - M.b;
  const ticks = [0, 1, 2, 3].map((i) => (max * i) / 3);
  const every = Math.ceil(bars.length / Math.max(1, Math.floor((width - M.l) / 56)));

  const barPath = (x0: number, top: number) => {
    const h = base - top;
    const r = Math.min(4, h, bw / 2);
    return `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z`;
  };
  const hb = hover != null ? bars[hover] : null;

  return (
    <div ref={wrap} className="relative">
      <svg width={width} height={H} role="img" aria-label={label} className="block" onPointerLeave={() => setHover(null)}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={M.l} x2={width - M.r} y1={y(t)} y2={y(t)} stroke="var(--viz-grid)" strokeWidth={1} />
            <text x={M.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--viz-muted)">
              {t >= 1000 ? `${nf(t / 1000, 1)}k` : nf(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x0 = M.l + i * slot + (slot - bw) / 2;
          const top = y(b.value);
          return (
            <g
              key={i}
              tabIndex={0}
              role="img"
              aria-label={`${b.label}: ${nf(b.value)} ${unit}`}
              className="outline-none"
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
            >
              <rect x={M.l + i * slot} y={M.t} width={slot} height={base - M.t} fill="transparent" />
              {b.value > 0 && (
                <path d={barPath(x0, top)} fill="var(--viz-series)" opacity={hover == null || hover === i ? 1 : 0.55} />
              )}
              {i % every === 0 && (
                <text x={x0 + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--viz-muted)">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={M.l} x2={width - M.r} y1={base} y2={base} stroke="var(--viz-axis)" strokeWidth={1} />
      </svg>
      {hb && hover != null && (
        <Tooltip left={M.l + hover * slot + slot / 2} width={width} value={`${nf(hb.value)} ${unit}`} sub={[hb.label, hb.sub].filter(Boolean).join(" · ")} />
      )}
    </div>
  );
}

function Tooltip({ left, width, value, sub }: { left: number; width: number; value: string; sub: string }) {
  const x = Math.min(Math.max(left, 70), width - 70);
  return (
    <div
      className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-white/10 bg-neutral-950/95 px-3 py-2 text-center shadow-lg"
      style={{ left: x }}
    >
      <div className="text-sm font-semibold text-white tabular-nums">{value}</div>
      <div className="text-[11px] text-neutral-400 whitespace-nowrap">{sub}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-neutral-500">{text}</p>;
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return null;
  return (
    <details className="mt-2 text-xs text-neutral-400">
      <summary className="cursor-pointer select-none hover:text-neutral-200">Ver tabla</summary>
      <div className="mt-2 max-h-56 overflow-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-neutral-500">
              {head.map((h) => (
                <th key={h} className="py-1 pr-3 text-left font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-white/5">
                {r.map((c, j) => (
                  <td key={j} className="py-1 pr-3 text-neutral-300">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------- Piezas ----------
function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/5 bg-neutral-900/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-200">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, delta, hint }: { label: string; value: string; delta?: string | null; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-neutral-900/70 p-3">
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="mt-1 text-xl font-semibold text-white tabular-nums">{value}</div>
      {(delta || hint) && (
        <div className="mt-0.5 text-[11px] text-neutral-500 tabular-nums">
          {delta}
          {delta && hint ? " · " : ""}
          {hint}
        </div>
      )}
    </div>
  );
}

function vsPrev(cur: number, prev: number | null | undefined, d = 0) {
  if (prev == null) return null;
  return `${signed(cur - prev, d)} vs anterior`;
}

const TYPE_LABEL: Record<string, string> = { fuerza: "Fuerza", cardio: "Cardio", hibrida: "Híbrida", movilidad: "Movilidad" };
const LOC_LABEL: Record<string, string> = { casa: "Casa", gym: "Gym", exterior: "Exterior" };

export default function SaludPage() {
  const [period, setPeriod] = useState<Period>("month");
  const [ref, setRef] = useState(today);
  const [exercise, setExercise] = useState<string>("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const key = `${period}|${ref}|${exercise}`;
  const loading = loadedKey !== key;

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams({ period, ref });
    if (exercise) q.set("exercise", exercise);
    fetch(`/api/health?${q}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "error");
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "error");
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(`${period}|${ref}|${exercise}`);
      });
    return () => {
      cancelled = true;
    };
  }, [period, ref, exercise]);

  const c = data?.current;
  const p = data?.previous;
  const weight = c?.body.weight_kg;
  const arm = c?.body.arm_cm;
  const isEmpty =
    data && c && c.training.sessions === 0 && data.weight_series.length === 0 && Object.values(c.body).every((v) => !v);
  const progressMetric = data?.exercise_progress.some((e) => e.best_1rm != null) ? "best_1rm" : "best_reps";

  return (
    <main className="viz-root min-h-[100dvh] bg-neutral-950 text-white">
      <style>{`
        .viz-root {
          --viz-surface: #171717;
          --viz-series: #3987e5;
          --viz-grid: rgba(255,255,255,0.06);
          --viz-axis: rgba(255,255,255,0.18);
          --viz-muted: #a3a3a3;
        }
      `}</style>
      <header className="flex flex-wrap items-center gap-3 border-b border-neutral-800 px-4 py-3">
        <Link
          href="/"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-500 to-orange-600 text-base font-bold"
        >
          S
        </Link>
        <div className="min-w-0">
          <h1 className="text-base font-semibold leading-tight">Salud</h1>
          <p className="text-xs leading-tight text-neutral-400">Entreno, cuerpo y nutrición</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-900 p-0.5">
            {PERIODS.map((x) => (
              <button
                key={x.id}
                onClick={() => setPeriod(x.id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  period === x.id ? "bg-amber-600 text-white" : "text-neutral-400 hover:text-white"
                }`}
              >
                {x.label}
              </button>
            ))}
          </div>
          <Link href="/" className="text-sm text-neutral-400 transition-colors hover:text-amber-500">
            ← Chat
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 py-5">
        {period !== "global" && (
          <div className="flex items-center justify-between">
            <button onClick={() => setRef(shift(period, ref, -1))} className="rounded-lg px-3 py-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-white" aria-label="Periodo anterior">
              ‹
            </button>
            <span className="text-sm font-medium capitalize text-neutral-200">
              {data ? periodLabel(period, data.range) : "…"}
            </span>
            <button
              onClick={() => setRef(shift(period, ref, 1))}
              disabled={shift(period, ref, 1) > today() && period !== "year"}
              className="rounded-lg px-3 py-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-white disabled:opacity-30"
              aria-label="Periodo siguiente"
            >
              ›
            </button>
          </div>
        )}

        {error ? (
          <p className="text-sm text-neutral-400">
            No se pudieron cargar los datos ({error}). ¿Está ejecutada la migración <code>supabase-schema-v25.sql</code>?
          </p>
        ) : loading && !data ? (
          <p className="text-sm text-neutral-500">Cargando…</p>
        ) : data && c ? (
          <>
            {(data.goal || data.nutrition_plan) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.goal && (
                  <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <div className="text-xs text-amber-400/80">Objetivo</div>
                    <div className="mt-1 font-semibold first-letter:uppercase">{data.goal.goal}</div>
                    {data.goal.target_weight_kg && (
                      <div className="mt-1 text-xs text-neutral-400">Peso objetivo: {nf(data.goal.target_weight_kg, 1)} kg</div>
                    )}
                  </div>
                )}
                {data.nutrition_plan && (
                  <div className="rounded-2xl border border-white/5 bg-neutral-900/70 p-4">
                    <div className="text-xs text-neutral-400">Plan nutricional</div>
                    <div className="mt-1 font-semibold tabular-nums">{nf(data.nutrition_plan.kcal)} kcal/día</div>
                    <div className="mt-1 text-xs text-neutral-400 tabular-nums">
                      {[
                        data.nutrition_plan.protein_g && `P ${data.nutrition_plan.protein_g} g`,
                        data.nutrition_plan.carbs_g && `H ${data.nutrition_plan.carbs_g} g`,
                        data.nutrition_plan.fat_g && `G ${data.nutrition_plan.fat_g} g`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isEmpty && (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-neutral-400">
                Aún no hay datos en este periodo. Cuéntale a Sócrates tu entreno, tu peso o tus medidas
                (“hoy hice 4×10 de dominadas”, “peso 64,2”) y aparecerán aquí.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                label="Sesiones"
                value={nf(c.training.sessions)}
                delta={vsPrev(c.training.sessions, p?.training.sessions)}
                hint={Object.entries(c.training.by_location)
                  .map(([k, v]) => `${LOC_LABEL[k] ?? k} ${v}`)
                  .join(" · ")}
              />
              <Stat
                label="Volumen"
                value={`${nf(c.training.volume_kg)} kg`}
                delta={vsPrev(c.training.volume_kg, p?.training.volume_kg)}
                hint={`${nf(c.training.sets)} series`}
              />
              <Stat
                label="Peso corporal"
                value={weight ? `${nf(weight.last, 1)} kg` : "—"}
                delta={weight && weight.first_on !== weight.last_on ? `${signed(weight.change)} kg en el periodo` : null}
              />
              <Stat
                label="Brazo"
                value={arm ? `${nf(arm.last, 1)} cm` : "—"}
                delta={arm && arm.first_on !== arm.last_on ? `${signed(arm.change)} cm` : null}
              />
              <Stat
                label="Cardio"
                value={`${nf(c.training.cardio_minutes)} min`}
                delta={vsPrev(c.training.cardio_minutes, p?.training.cardio_minutes)}
                hint={c.training.km ? `${nf(c.training.km, 1)} km` : undefined}
              />
              <Stat label="Esfuerzo medio" value={c.training.avg_rpe != null ? `RPE ${nf(c.training.avg_rpe, 1)}` : "—"} />
              <Stat
                label="Pasos/día"
                value={c.health.steps != null ? nf(c.health.steps) : "—"}
                hint={c.health.sleep_h != null ? `Sueño ${nf(c.health.sleep_h, 1)} h` : undefined}
              />
              <Stat
                label="Calorías/día"
                value={c.nutrition.avg_kcal != null ? nf(c.nutrition.avg_kcal) : "—"}
                hint={c.nutrition.avg_protein_g != null ? `Proteína ${nf(c.nutrition.avg_protein_g)} g` : undefined}
              />
            </div>

            <Card title="Peso corporal (kg)">
              <LineChart points={data.weight_series} unit="kg" label="Evolución del peso corporal" />
              <DataTable head={["Fecha", "Peso (kg)"]} rows={data.weight_series.map((w) => [w.date, nf(w.value, 1)])} />
            </Card>

            <Card title={`Volumen entrenado por ${period === "week" ? "día" : period === "month" ? "semana" : "mes"} (kg)`}>
              <BarChart
                label="Volumen entrenado"
                unit="kg"
                bars={data.volume_series.map((v) => ({
                  label: bucketLabel(period, v.key),
                  value: v.volume,
                  sub: `${v.sessions} ses.${v.minutes ? ` · ${v.minutes} min` : ""}`,
                }))}
              />
              <DataTable
                head={["Periodo", "Volumen (kg)", "Sesiones", "Minutos"]}
                rows={data.volume_series.map((v) => [bucketLabel(period, v.key), nf(v.volume), v.sessions, v.minutes])}
              />
            </Card>

            <Card
              title="Progresión por ejercicio"
              right={
                data.exercises.length > 0 && (
                  <select
                    value={data.selected_exercise ?? ""}
                    onChange={(e) => setExercise(e.target.value)}
                    className="max-w-[220px] rounded-lg border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-sm"
                  >
                    {data.exercises.map((e) => (
                      <option key={e.name} value={e.name}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                )
              }
            >
              <p className="mb-2 text-xs text-neutral-500">
                {progressMetric === "best_1rm" ? "1RM estimado (kg)" : "Mejores repeticiones (peso corporal)"}
              </p>
              <LineChart
                label={`Progresión de ${data.selected_exercise ?? ""}`}
                unit={progressMetric === "best_1rm" ? "kg" : "reps"}
                decimals={progressMetric === "best_1rm" ? 1 : 0}
                points={data.exercise_progress
                  .map((e) => ({ date: e.date, value: Number(progressMetric === "best_1rm" ? e.best_1rm : e.best_reps) }))
                  .filter((e) => !isNaN(e.value))}
              />
              {data.top_exercises.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm tabular-nums">
                    <thead>
                      <tr className="text-xs text-neutral-500">
                        <th className="py-1 pr-3 text-left font-medium">Ejercicio</th>
                        <th className="py-1 pr-3 text-right font-medium">Sesiones</th>
                        <th className="py-1 pr-3 text-right font-medium">Inicio</th>
                        <th className="py-1 text-right font-medium">Ahora</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top_exercises.map((e) => {
                        const fmt = (x: TopEx["first"]) =>
                          !x ? "—" : x.best_weight != null ? `${nf(x.best_weight, 1)} kg × ${x.best_reps}` : `${x.best_reps} reps`;
                        return (
                          <tr key={e.name} className="border-t border-white/5">
                            <td className="py-1.5 pr-3 text-neutral-200">{e.name}</td>
                            <td className="py-1.5 pr-3 text-right text-neutral-400">{e.sessions}</td>
                            <td className="py-1.5 pr-3 text-right text-neutral-400">{fmt(e.first)}</td>
                            <td className="py-1.5 text-right text-neutral-100">{fmt(e.last)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Medidas corporales">
              {MEASURES.some((m) => c.body[m.key]) ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {MEASURES.filter((m) => c.body[m.key]).map((m) => {
                    const v = c.body[m.key]!;
                    return (
                      <div key={m.key} className="rounded-xl bg-neutral-950/60 px-3 py-2">
                        <div className="text-xs text-neutral-400">{m.label}</div>
                        <div className="font-semibold tabular-nums">
                          {nf(v.last, 1)} {m.unit}
                        </div>
                        {v.first_on !== v.last_on && (
                          <div className="text-[11px] text-neutral-500 tabular-nums">
                            {signed(v.change)} {m.unit} desde {fmtDate(v.first_on)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <Empty text="Sin medidas. Mide brazo, pecho, muslo y cintura cada 2-4 semanas y díselo a Sócrates." />
              )}
            </Card>

            {(data.steps_series.length > 0 || data.sleep_series.length > 0) && (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.steps_series.length > 0 && (
                  <Card title="Pasos">
                    <LineChart points={data.steps_series} unit="pasos" decimals={0} label="Pasos diarios" />
                  </Card>
                )}
                {data.sleep_series.length > 0 && (
                  <Card title="Sueño (h)">
                    <LineChart points={data.sleep_series} unit="h" label="Horas de sueño" />
                  </Card>
                )}
              </div>
            )}

            <Card title="Sesiones">
              {data.sessions.length === 0 ? (
                <Empty text="Sin sesiones en este periodo." />
              ) : (
                <ul className="space-y-2">
                  {data.sessions.map((s) => (
                    <li key={s.id} className="rounded-xl bg-neutral-950/60 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <span className="font-medium text-neutral-100">
                          {fmtDate(s.date, { weekday: "short", day: "numeric", month: "short" })}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-neutral-300">
                          {LOC_LABEL[s.location] ?? s.location}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-neutral-300">
                          {TYPE_LABEL[s.type] ?? s.type}
                        </span>
                        {s.deload && <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-neutral-300">Descarga</span>}
                        <span className="ml-auto text-xs text-neutral-500 tabular-nums">
                          {[s.duration_min && `${s.duration_min} min`, s.distance_km && `${nf(s.distance_km, 1)} km`, s.rpe && `RPE ${s.rpe}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                      {s.exercises.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs text-neutral-400">
                          {s.exercises.map((e, i) => (
                            <li key={i} className="break-words">
                              {e}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {(data.injuries.length > 0 || data.labs.length > 0) && (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.injuries.length > 0 && (
                  <Card title="Lesiones y molestias activas">
                    <ul className="space-y-2 text-sm">
                      {data.injuries.map((i, k) => (
                        <li key={k}>
                          <span className="font-medium text-neutral-100">{i.area}</span>{" "}
                          <span className="text-xs text-neutral-500">· severidad {i.severity}/5 · desde {fmtDate(i.started_on)}</span>
                          {i.description && <div className="text-xs text-neutral-400">{i.description}</div>}
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
                {data.labs.length > 0 && (
                  <Card title="Analíticas (último valor)">
                    <ul className="space-y-1 text-sm tabular-nums">
                      {data.labs.map((l) => (
                        <li key={l.kind} className="flex justify-between gap-3">
                          <span className="text-neutral-300 first-letter:uppercase">
                            {l.kind.replace(/^analitica:/, "").replace(/_/g, " ")}
                          </span>
                          <span className="text-neutral-100">
                            {nf(l.value, 2)}
                            {l.value2 != null ? `/${nf(l.value2, 2)}` : ""} {l.unit ?? ""}{" "}
                            <span className="text-xs text-neutral-500">({fmtDate(l.measured_on, { month: "short", year: "2-digit" })})</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
    </main>
  );
}
