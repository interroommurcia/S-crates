import { requireSession } from "@/lib/guard";
import { supabaseAdmin } from "@/lib/supabase-server";
import {
  addDays,
  exerciseSeries,
  isValidDate,
  mondayOf,
  setVolume,
  summarizeRange,
  todayLocal,
} from "@/lib/training/stats";
import { summarizeSession } from "@/lib/training/tools";

export const runtime = "nodejs";

type Period = "week" | "month" | "year" | "global";

function rangeFor(period: Period, ref: string): { from: string | null; to: string } {
  if (period === "week") {
    const from = mondayOf(ref);
    return { from, to: addDays(from, 6) };
  }
  if (period === "month") {
    const [y, m] = ref.split("-").map(Number);
    const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return { from: `${ref.slice(0, 7)}-01`, to };
  }
  if (period === "year") return { from: `${ref.slice(0, 4)}-01-01`, to: `${ref.slice(0, 4)}-12-31` };
  return { from: null, to: todayLocal() };
}

function previousRange(period: Period, from: string | null): { from: string; to: string } | null {
  if (!from || period === "global") return null;
  if (period === "week") return { from: addDays(from, -7), to: addDays(from, -1) };
  if (period === "month") {
    const prevEnd = addDays(from, -1);
    return { from: `${prevEnd.slice(0, 7)}-01`, to: prevEnd };
  }
  const y = Number(from.slice(0, 4)) - 1;
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

function bucketKey(period: Period, date: string): string {
  if (period === "week") return date;
  if (period === "month") return mondayOf(date);
  return date.slice(0, 7);
}

function strip<T extends { _raw: unknown }>(s: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _raw, ...rest } = s;
  return rest;
}

export async function GET(req: Request) {
  const denied = await requireSession();
  if (denied) return denied;

  const params = new URL(req.url).searchParams;
  const p = params.get("period");
  const period: Period = p === "week" || p === "month" || p === "year" ? p : "global";
  const refParam = params.get("ref");
  const ref = isValidDate(refParam) ? refParam : todayLocal();
  const { from, to } = rangeFor(period, ref);
  const prevR = previousRange(period, from);

  try {
    const [cur, prev, injuries, goal, plan] = await Promise.all([
      summarizeRange(from, to),
      prevR ? summarizeRange(prevR.from, prevR.to) : Promise.resolve(null),
      supabaseAdmin.from("injuries").select("area, description, severity, started_on").is("resolved_on", null),
      supabaseAdmin.from("training_goals").select("goal, details, target_weight_kg").eq("active", true).limit(1).maybeSingle(),
      supabaseAdmin.from("nutrition_plans").select("kcal, protein_g, carbs_g, fat_g").eq("active", true).limit(1).maybeSingle(),
    ]);

    const { sessions, body, health } = cur._raw;

    // Volumen por cubo (dia / semana / mes), con cubos vacios incluidos en semana.
    const buckets = new Map<string, { volume: number; sessions: number; minutes: number }>();
    if (period === "week" && from) {
      for (let i = 0; i < 7; i++) buckets.set(addDays(from, i), { volume: 0, sessions: 0, minutes: 0 });
    }
    for (const s of [...sessions].sort((a, b) => a.performed_on.localeCompare(b.performed_on))) {
      const k = bucketKey(period, s.performed_on);
      const b = buckets.get(k) ?? { volume: 0, sessions: 0, minutes: 0 };
      b.volume += (s.workout_sets ?? []).reduce((a, x) => a + setVolume(x), 0);
      b.sessions += 1;
      b.minutes += Number(s.duration_min) || 0;
      buckets.set(k, b);
    }
    const volumeSeries = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, v]) => ({ key, volume: Math.round(v.volume), sessions: v.sessions, minutes: v.minutes }));

    // Ejercicios mas frecuentes y su progresion en el periodo.
    const freq = new Map<string, number>();
    for (const s of sessions) {
      for (const ex of new Set((s.workout_sets ?? []).map((x) => x.exercise))) {
        freq.set(ex, (freq.get(ex) ?? 0) + 1);
      }
    }
    const exercises = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, sessions: n }));
    const topExercises = exercises.slice(0, 8).map((e) => {
      const ser = exerciseSeries(sessions, e.name, "session", true);
      const first = ser[0];
      const last = ser[ser.length - 1];
      return {
        ...e,
        first: first ? { date: first.date, best_weight: first.best_weight, best_reps: first.best_reps, best_1rm: first.best_1rm } : null,
        last: last ? { date: last.date, best_weight: last.best_weight, best_reps: last.best_reps, best_1rm: last.best_1rm } : null,
      };
    });
    const selected = params.get("exercise") || exercises[0]?.name || null;
    const exerciseProgress = selected
      ? exerciseSeries(sessions, selected, period === "week" || period === "month" ? "session" : "week", true)
      : [];

    // Ultimo valor por marcador de analitica (todo el historico).
    const { data: labs } = await supabaseAdmin
      .from("health_metrics")
      .select("measured_on, kind, value, value2, unit")
      .like("kind", "analitica%")
      .order("measured_on", { ascending: false })
      .limit(200);
    const latestLabs = new Map<string, unknown>();
    for (const l of labs ?? []) if (!latestLabs.has(l.kind)) latestLabs.set(l.kind, l);

    const series = (kind: string) =>
      health.filter((h) => h.kind === kind).map((h) => ({ date: h.measured_on, value: Number(h.value) }));

    return Response.json({
      period,
      range: { from: from ?? sessions[sessions.length - 1]?.performed_on ?? body[0]?.measured_on ?? to, to },
      current: strip(cur),
      previous: prev ? strip(prev) : null,
      goal: goal.data ?? null,
      nutrition_plan: plan.data ?? null,
      injuries: injuries.data ?? [],
      weight_series: body.filter((b) => b.weight_kg != null).map((b) => ({ date: b.measured_on, value: Number(b.weight_kg) })),
      steps_series: series("steps"),
      sleep_series: series("sleep_h"),
      volume_series: volumeSeries,
      exercises,
      top_exercises: topExercises,
      selected_exercise: selected,
      exercise_progress: exerciseProgress,
      sessions: sessions.slice(0, 20).map(summarizeSession),
      labs: [...latestLabs.values()],
    });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "error" },
      { status: 500 }
    );
  }
}
