import { supabaseAdmin } from "../supabase-server";

// ---------- Fechas (zona horaria del usuario) ----------
const TZ = "Europe/Madrid";

export function todayLocal(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayEs(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-ES", {
    weekday: "long",
    timeZone: "UTC",
  });
}

/** Lunes de la semana (ISO) que contiene la fecha. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = lunes
  return addDays(date, -dow);
}

export function isValidDate(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
}

export const round = (n: number, d = 1) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

/** 1RM estimado (Epley). Solo con carga externa. */
export function est1RM(weight: number | null, reps: number | null): number | null {
  if (!weight || !reps || reps <= 0) return null;
  return round(weight * (1 + Math.min(reps, 20) / 30), 1);
}

// ---------- Tipos de filas ----------
export type SetRow = {
  id: string;
  session_id: string;
  exercise: string;
  set_index: number;
  reps: number | null;
  weight_kg: number | null;
  duration_s: number | null;
  distance_m: number | null;
  rpe: number | null;
  notes: string | null;
};

export type SessionRow = {
  id: string;
  performed_on: string;
  location: string;
  session_type: string;
  routine_id: string | null;
  day_key: string | null;
  duration_min: number | null;
  rpe: number | null;
  avg_hr: number | null;
  distance_km: number | null;
  is_deload: boolean;
  notes: string | null;
  workout_sets?: SetRow[];
};

/** Paginacion para no topar con el limite de 1000 filas de Supabase. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  for (let i = 0; i < 50; i++) {
    const { data, error } = await build(i * page, i * page + page - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < page) break;
  }
  return out;
}

export async function fetchSessions(from: string | null, to: string): Promise<SessionRow[]> {
  return fetchAll<SessionRow>((a, b) => {
    let q = supabaseAdmin
      .from("workout_sessions")
      .select("*, workout_sets(*)")
      .lte("performed_on", to)
      .order("performed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(a, b);
    if (from) q = q.gte("performed_on", from);
    return q;
  });
}

type BodyRow = {
  measured_on: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  forearm_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  thigh_cm: number | null;
  calf_cm: number | null;
  neck_cm: number | null;
  shoulders_cm: number | null;
};

export async function fetchBody(from: string | null, to: string): Promise<BodyRow[]> {
  return fetchAll<BodyRow>((a, b) => {
    let q = supabaseAdmin
      .from("body_metrics")
      .select("*")
      .lte("measured_on", to)
      .order("measured_on", { ascending: true })
      .range(a, b);
    if (from) q = q.gte("measured_on", from);
    return q;
  });
}

type HealthRow = {
  measured_on: string;
  kind: string;
  value: number;
  value2: number | null;
  unit: string | null;
  notes: string | null;
};

export async function fetchHealth(from: string | null, to: string): Promise<HealthRow[]> {
  return fetchAll<HealthRow>((a, b) => {
    let q = supabaseAdmin
      .from("health_metrics")
      .select("measured_on, kind, value, value2, unit, notes")
      .lte("measured_on", to)
      .order("measured_on", { ascending: true })
      .range(a, b);
    if (from) q = q.gte("measured_on", from);
    return q;
  });
}

type MealRow = { eaten_on: string; kcal: number | null; protein_g: number | null };

export async function fetchMeals(from: string | null, to: string): Promise<MealRow[]> {
  return fetchAll<MealRow>((a, b) => {
    let q = supabaseAdmin
      .from("meal_logs")
      .select("eaten_on, kcal, protein_g")
      .lte("eaten_on", to)
      .order("eaten_on", { ascending: true })
      .range(a, b);
    if (from) q = q.gte("eaten_on", from);
    return q;
  });
}

// ---------- Agregados ----------
export function setVolume(s: SetRow): number {
  return (Number(s.reps) || 0) * (Number(s.weight_kg) || 0);
}

const MEASURE_KEYS = [
  "weight_kg",
  "body_fat_pct",
  "arm_cm",
  "chest_cm",
  "shoulders_cm",
  "thigh_cm",
  "calf_cm",
  "forearm_cm",
  "neck_cm",
  "waist_cm",
  "hip_cm",
] as const;

function firstLast(rows: BodyRow[], key: (typeof MEASURE_KEYS)[number]) {
  const vals = rows.filter((r) => r[key] != null);
  if (vals.length === 0) return null;
  const first = Number(vals[0][key]);
  const last = Number(vals[vals.length - 1][key]);
  return {
    first,
    last,
    change: round(last - first, 2),
    first_on: vals[0].measured_on,
    last_on: vals[vals.length - 1].measured_on,
  };
}

function avg(nums: number[]): number | null {
  return nums.length ? round(nums.reduce((a, b) => a + b, 0) / nums.length, 1) : null;
}

/** Resumen de un rango: entreno, cuerpo, salud y nutricion. */
export async function summarizeRange(from: string | null, to: string) {
  const [sessions, body, health, meals] = await Promise.all([
    fetchSessions(from, to),
    fetchBody(from, to),
    fetchHealth(from, to),
    fetchMeals(from, to),
  ]);

  const allSets = sessions.flatMap((s) => s.workout_sets ?? []);
  const byType: Record<string, number> = {};
  const byLocation: Record<string, number> = {};
  for (const s of sessions) {
    byType[s.session_type] = (byType[s.session_type] ?? 0) + 1;
    byLocation[s.location] = (byLocation[s.location] ?? 0) + 1;
  }
  const cardio = sessions.filter((s) => s.session_type === "cardio" || s.session_type === "hibrida");
  const rpes = sessions.map((s) => Number(s.rpe)).filter((n) => n > 0);

  const measurements: Record<string, ReturnType<typeof firstLast>> = {};
  for (const k of MEASURE_KEYS) measurements[k] = firstLast(body, k);

  // Medias diarias de salud (por tipo).
  const healthAvg: Record<string, number | null> = {};
  const kinds = new Set(health.filter((h) => !h.kind.startsWith("analitica")).map((h) => h.kind));
  for (const k of kinds) healthAvg[k] = avg(health.filter((h) => h.kind === k).map((h) => Number(h.value)));

  // Nutricion: media diaria sobre los dias con registro.
  const perDay: Record<string, { kcal: number; protein: number }> = {};
  for (const m of meals) {
    const d = (perDay[m.eaten_on] ??= { kcal: 0, protein: 0 });
    d.kcal += Number(m.kcal) || 0;
    d.protein += Number(m.protein_g) || 0;
  }
  const days = Object.values(perDay);

  return {
    range: { from, to },
    training: {
      sessions: sessions.length,
      by_type: byType,
      by_location: byLocation,
      sets: allSets.length,
      volume_kg: Math.round(allSets.reduce((a, s) => a + setVolume(s), 0)),
      reps: allSets.reduce((a, s) => a + (Number(s.reps) || 0), 0),
      minutes: sessions.reduce((a, s) => a + (Number(s.duration_min) || 0), 0),
      cardio_minutes: cardio.reduce((a, s) => a + (Number(s.duration_min) || 0), 0),
      km: round(sessions.reduce((a, s) => a + (Number(s.distance_km) || 0), 0), 2),
      avg_rpe: avg(rpes),
      deload_sessions: sessions.filter((s) => s.is_deload).length,
    },
    body: measurements,
    health: healthAvg,
    nutrition: {
      days_logged: days.length,
      avg_kcal: avg(days.map((d) => d.kcal)),
      avg_protein_g: avg(days.map((d) => d.protein)),
    },
    _raw: { sessions, body, health, meals },
  };
}

/** Progresion de un ejercicio agrupada por sesion, semana o mes. */
export function exerciseSeries(
  sessions: SessionRow[],
  exercise: string,
  group: "session" | "week" | "month" = "session",
  exact = false
) {
  const q = exercise.toLowerCase();
  const match = (name: string) => (exact ? name.toLowerCase() === q : name.toLowerCase().includes(q));
  const buckets = new Map<
    string,
    { date: string; best_weight: number | null; best_reps: number; best_1rm: number | null; volume: number; sets: number; reps: number }
  >();
  const ordered = [...sessions].sort((a, b) => a.performed_on.localeCompare(b.performed_on));
  for (const s of ordered) {
    const sets = (s.workout_sets ?? []).filter((x) => match(x.exercise));
    if (sets.length === 0) continue;
    const key =
      group === "week" ? mondayOf(s.performed_on) : group === "month" ? s.performed_on.slice(0, 7) : `${s.performed_on}#${s.id}`;
    const b = buckets.get(key) ?? {
      date: group === "session" ? s.performed_on : key,
      best_weight: null,
      best_reps: 0,
      best_1rm: null,
      volume: 0,
      sets: 0,
      reps: 0,
    };
    for (const x of sets) {
      const w = x.weight_kg == null ? null : Number(x.weight_kg);
      const r = Number(x.reps) || 0;
      if (w != null && (b.best_weight == null || w > b.best_weight)) b.best_weight = w;
      if (r > b.best_reps) b.best_reps = r;
      const rm = est1RM(w, r);
      if (rm != null && (b.best_1rm == null || rm > b.best_1rm)) b.best_1rm = rm;
      b.volume += setVolume(x);
      b.sets += 1;
      b.reps += r;
    }
    buckets.set(key, b);
  }
  return [...buckets.values()].map((b) => ({ ...b, volume: Math.round(b.volume) }));
}

/** Tendencia de peso: media de los ultimos 7 dias vs los 7 anteriores (en % semanal). */
export function weightTrend(body: { measured_on: string; weight_kg: number | null }[], today: string) {
  const w = body.filter((b) => b.weight_kg != null);
  if (w.length === 0) return null;
  const inRange = (a: string, b: string) =>
    w.filter((x) => x.measured_on > a && x.measured_on <= b).map((x) => Number(x.weight_kg));
  const now = inRange(addDays(today, -7), today);
  const prev = inRange(addDays(today, -14), addDays(today, -7));
  const last = w[w.length - 1];
  const nowAvg = avg(now);
  const prevAvg = avg(prev);
  return {
    last_weight_kg: Number(last.weight_kg),
    last_on: last.measured_on,
    avg_last_7d: nowAvg,
    avg_prev_7d: prevAvg,
    weekly_change_pct:
      nowAvg != null && prevAvg != null ? round(((nowAvg - prevAvg) / prevAvg) * 100, 2) : null,
  };
}
