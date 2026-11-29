import type { Tool } from "@anthropic-ai/sdk/resources/messages";
import { supabaseAdmin } from "../supabase-server";
import {
  alternativesFor,
  findExerciseByName,
  progressionFor,
  searchExercises,
  PATTERNS,
} from "./exercises";
import {
  addDays,
  exerciseSeries,
  fetchBody,
  fetchSessions,
  isValidDate,
  mondayOf,
  round,
  summarizeRange,
  todayLocal,
  weekdayEs,
  weightTrend,
  type SessionRow,
} from "./stats";
import { KNOWLEDGE_REVIEWED_AT, KNOWLEDGE_REVIEW_DAYS } from "./coach";

type ToolResult = { ok: true; data: unknown } | { ok: false; error: string };

const LOCATIONS = ["casa", "gym", "exterior", "mixto"];
const SESSION_TYPES = ["fuerza", "cardio", "hibrida", "movilidad"];

const dateProp = (desc: string) => ({
  type: "string",
  description: `${desc} Formato YYYY-MM-DD; resuelve tu las fechas relativas.`,
});

export const trainingTools: Tool[] = [
  {
    name: "get_training_context",
    description:
      "Carga TODO el contexto de entrenamiento: objetivo, rutinas activas (casa/gym/exterior) con el siguiente dia que toca y lo que levanto la ultima vez en cada ejercicio, ultimas sesiones, tendencia de peso, lesiones activas, plan nutricional y comidas de hoy, avisos de descarga y de revision semanal. Llamala SIEMPRE antes de prescribir la sesion del dia, ajustar la rutina o dar consejo de dieta.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "set_training_goal",
    description:
      "Fija o actualiza el objetivo del usuario (desactiva el anterior). Incluye en details todo lo relevante: nivel, dias/semana disponibles, material de casa, horarios, preferencias, altura, edad.",
    input_schema: {
      type: "object",
      properties: {
        goal: { type: "string", description: "Objetivo principal (ej: 'ganar masa muscular')." },
        details: { type: "string", description: "Contexto completo para programar." },
        target_weight_kg: { type: "number" },
        target_date: dateProp("Fecha objetivo opcional."),
      },
      required: ["goal"],
    },
  },
  {
    name: "save_routine",
    description:
      "Guarda una rutina nueva o una version ajustada. Desactiva la rutina activa anterior del MISMO lugar y sube la version. Usa nombres de ejercicio de la biblioteca (find_exercises).",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        location: { type: "string", enum: LOCATIONS },
        deload_every_weeks: { type: "integer", minimum: 3, maximum: 12, description: "Cada cuantas semanas toca descarga (default 5)." },
        notes: { type: "string", description: "Logica del plan y reglas de progresion." },
        days: {
          type: "array",
          description: "Dias de la rutina en orden de rotacion.",
          items: {
            type: "object",
            properties: {
              key: { type: "string", description: "Id corto del dia (ej: 'A', 'torso', 'pierna')." },
              name: { type: "string" },
              focus: { type: "string" },
              session_type: { type: "string", enum: SESSION_TYPES },
              warmup: { type: "array", items: { type: "string" } },
              exercises: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    sets: { type: "integer" },
                    reps: { type: "string", description: "Rango, ej '8-12' o '30 s'." },
                    rir: { type: "integer", description: "Repeticiones en reserva objetivo." },
                    rest_s: { type: "integer" },
                    tempo: { type: "string" },
                    notes: { type: "string" },
                  },
                  required: ["name", "sets", "reps"],
                },
              },
              cardio: { type: "string", description: "Bloque aerobico/anaerobico del dia, si lo hay." },
              cooldown: { type: "array", items: { type: "string" } },
            },
            required: ["key", "name", "exercises"],
          },
        },
      },
      required: ["name", "location", "days"],
    },
  },
  {
    name: "log_workout",
    description:
      "Registra una sesion realizada. ANTES de llamarla asegurate de tener: lugar, tipo, y por cada ejercicio series con repeticiones (o duracion/distancia) y peso si hubo carga externa; ademas el esfuerzo (RPE) y la duracion. Si falta algo, preguntalo primero. Admite sesiones atrasadas.",
    input_schema: {
      type: "object",
      properties: {
        date: dateProp("Dia de la sesion (default hoy)."),
        location: { type: "string", enum: ["casa", "gym", "exterior"] },
        session_type: { type: "string", enum: SESSION_TYPES },
        day_key: { type: "string", description: "Dia de la rutina realizado (key)." },
        routine_location: { type: "string", enum: LOCATIONS, description: "Lugar de la rutina activa a la que pertenece (para enlazarla)." },
        duration_min: { type: "integer" },
        rpe: { type: "number", minimum: 1, maximum: 10 },
        avg_hr: { type: "integer" },
        distance_km: { type: "number" },
        is_deload: { type: "boolean" },
        notes: { type: "string" },
        entries: {
          type: "array",
          description: "Un elemento por ejercicio (series iguales con 'series') o por serie suelta.",
          items: {
            type: "object",
            properties: {
              exercise: { type: "string" },
              series: { type: "integer", description: "Numero de series iguales (default 1)." },
              reps: { type: "integer" },
              weight_kg: { type: "number", description: "Omitir si es peso corporal." },
              duration_s: { type: "integer" },
              distance_m: { type: "number" },
              rpe: { type: "number" },
              notes: { type: "string" },
            },
            required: ["exercise"],
          },
        },
      },
      required: ["location", "session_type"],
    },
  },
  {
    name: "delete_workout",
    description: "Borra una sesion registrada por error (id de query_workouts). Confirma con el usuario antes.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "query_workouts",
    description:
      "Consulta sesiones pasadas con sus series: 'que hice el martes', 'ultimos entrenos', 'entrenos de casa de octubre'.",
    input_schema: {
      type: "object",
      properties: {
        from: dateProp("Desde (opcional)."),
        to: dateProp("Hasta (opcional, default hoy)."),
        exercise: { type: "string", description: "Filtra por ejercicio (texto parcial)." },
        location: { type: "string", enum: ["casa", "gym", "exterior"] },
        limit: { type: "integer", minimum: 1, maximum: 60 },
      },
    },
  },
  {
    name: "exercise_progress",
    description:
      "Evolucion de un ejercicio: mejor peso, mejores reps, 1RM estimado y volumen por sesion, semana o mes.",
    input_schema: {
      type: "object",
      properties: {
        exercise: { type: "string" },
        from: dateProp("Desde (opcional)."),
        to: dateProp("Hasta (opcional)."),
        group: { type: "string", enum: ["session", "week", "month"] },
      },
      required: ["exercise"],
    },
  },
  {
    name: "training_summary",
    description:
      "Resumen agregado de un periodo (entrenos, volumen, cardio, peso y medidas, pasos/sueno, nutricion) comparado con el periodo anterior. Para 'como voy este mes', 'evolucion del ano', 'compara octubre con noviembre'.",
    input_schema: {
      type: "object",
      properties: {
        from: dateProp("Inicio del periodo."),
        to: dateProp("Fin del periodo (default hoy)."),
      },
      required: ["from"],
    },
  },
  {
    name: "find_exercises",
    description:
      `Biblioteca de ejercicios (casa, gym, exterior, calistenia, cardio, movilidad, estiramientos). mode='search' filtra; mode='alternatives' da equivalentes de un ejercicio (mismo patron/musculos) para sustituirlo; mode='progression' da la escalera de dificultad de calistenia. Patrones: ${PATTERNS.join(", ")}.`,
    input_schema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["search", "alternatives", "progression"] },
        exercise: { type: "string", description: "Para alternatives/progression." },
        query: { type: "string" },
        pattern: { type: "string", enum: PATTERNS },
        muscle: { type: "string" },
        location: { type: "string", enum: ["casa", "gym", "exterior"] },
        tag: {
          type: "string",
          enum: ["fuerza", "hipertrofia", "resistencia", "aerobico", "anaerobico", "calistenia", "unilateral", "isometrico", "pliometria", "movilidad", "estiramiento", "calentamiento"],
        },
        max_level: { type: "integer", minimum: 1, maximum: 3 },
        exclude: { type: "array", items: { type: "string" } },
      },
      required: ["mode"],
    },
  },
  {
    name: "log_body_metrics",
    description:
      "Registra peso corporal y/o medidas (cm). Pide pesarse semanalmente en ayunas y medir brazo, pecho, muslo y cintura cada 2-4 semanas.",
    input_schema: {
      type: "object",
      properties: {
        date: dateProp("Dia de la medicion (default hoy)."),
        weight_kg: { type: "number" },
        body_fat_pct: { type: "number" },
        chest_cm: { type: "number" },
        arm_cm: { type: "number" },
        forearm_cm: { type: "number" },
        waist_cm: { type: "number" },
        hip_cm: { type: "number" },
        thigh_cm: { type: "number" },
        calf_cm: { type: "number" },
        neck_cm: { type: "number" },
        shoulders_cm: { type: "number" },
        notes: { type: "string" },
      },
    },
  },
  {
    name: "log_health_metric",
    description:
      "Registra metricas de salud: steps (pasos), sleep_h (horas de sueno), resting_hr (FC reposo), hrv, bp (tension: value=sistolica, value2=diastolica), o 'analitica:<marcador>' (ej 'analitica:colesterol_ldl', 'analitica:vitamina_d') con su unidad.",
    input_schema: {
      type: "object",
      properties: {
        date: dateProp("Dia (default hoy)."),
        kind: { type: "string" },
        value: { type: "number" },
        value2: { type: "number" },
        unit: { type: "string" },
        notes: { type: "string" },
      },
      required: ["kind", "value"],
    },
  },
  {
    name: "manage_injury",
    description:
      "Lesiones y molestias. action='add' registra (area, descripcion, severidad 1-5, movimientos a evitar); 'resolve' la cierra (id); 'list' devuelve las activas. Mientras haya una activa, evita los ejercicios que la carguen.",
    input_schema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["add", "resolve", "list"] },
        id: { type: "string" },
        area: { type: "string" },
        description: { type: "string" },
        severity: { type: "integer", minimum: 1, maximum: 5 },
        avoid: { type: "string" },
        date: dateProp("Fecha (default hoy)."),
      },
      required: ["action"],
    },
  },
  {
    name: "save_nutrition_plan",
    description:
      "Guarda el plan nutricional activo (desactiva el anterior): calorias, macros y comidas tipo. Recalculalo cuando cambie el peso o la revision semanal lo indique.",
    input_schema: {
      type: "object",
      properties: {
        kcal: { type: "integer" },
        protein_g: { type: "integer" },
        carbs_g: { type: "integer" },
        fat_g: { type: "integer" },
        meals: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "desayuno, comida, merienda, cena, pre/post entreno..." },
              time: { type: "string" },
              foods: { type: "string" },
              kcal: { type: "integer" },
              protein_g: { type: "integer" },
            },
            required: ["name", "foods"],
          },
        },
        notes: { type: "string" },
      },
      required: ["kcal"],
    },
  },
  {
    name: "log_meal",
    description:
      "Registra una comida con estimacion de calorias y proteina (si el usuario no las da, estimalas tu y dilo). Sirve para medir la adherencia al superavit.",
    input_schema: {
      type: "object",
      properties: {
        date: dateProp("Dia (default hoy)."),
        meal: { type: "string" },
        description: { type: "string" },
        kcal: { type: "integer" },
        protein_g: { type: "number" },
        carbs_g: { type: "number" },
        fat_g: { type: "number" },
      },
      required: ["description"],
    },
  },
  {
    name: "weekly_review",
    description:
      "Revision semanal: compara la semana con la anterior (entrenos, volumen, peso, nutricion, pasos/sueno) y devuelve avisos (peso que no sube, descarga pendiente...). Guarda la revision con los ajustes que decidas (adjustments). Tras revisarla, aplica los cambios con save_routine / save_nutrition_plan.",
    input_schema: {
      type: "object",
      properties: {
        week_start: dateProp("Lunes de la semana a revisar (default: la ultima semana cerrada)."),
        adjustments: { type: "string", description: "Ajustes decididos, para guardarlos con la revision." },
      },
    },
  },
];

export const trainingToolNames = new Set(trainingTools.map((t) => t.name));

export async function runTrainingTool(
  name: string,
  input: Record<string, unknown>
): Promise<ToolResult> {
  try {
    switch (name) {
      case "get_training_context":
        return ok(await getTrainingContext());
      case "set_training_goal":
        return await setGoal(input);
      case "save_routine":
        return await saveRoutine(input);
      case "log_workout":
        return await logWorkout(input);
      case "delete_workout":
        return await deleteWorkout(input);
      case "query_workouts":
        return await queryWorkouts(input);
      case "exercise_progress":
        return await exerciseProgress(input);
      case "training_summary":
        return await trainingSummary(input);
      case "find_exercises":
        return findExercises(input);
      case "log_body_metrics":
        return await logBody(input);
      case "log_health_metric":
        return await logHealth(input);
      case "manage_injury":
        return await manageInjury(input);
      case "save_nutrition_plan":
        return await saveNutrition(input);
      case "log_meal":
        return await logMeal(input);
      case "weekly_review":
        return await weeklyReview(input);
      default:
        return { ok: false, error: `Training tool desconocida: ${name}` };
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function ok(data: unknown): ToolResult {
  return { ok: true, data };
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
const dateOr = (v: unknown) => (isValidDate(v) ? v : todayLocal());

// ---------- Contexto ----------
type RoutineDay = {
  key: string;
  name: string;
  focus?: string;
  session_type?: string;
  exercises: { name: string; sets: number; reps: string }[];
};

export function summarizeSession(s: SessionRow) {
  const byEx = new Map<string, string[]>();
  for (const x of (s.workout_sets ?? []).sort((a, b) => a.set_index - b.set_index)) {
    const part = [
      x.reps != null ? `${x.reps}` : null,
      x.weight_kg != null ? `x${x.weight_kg}kg` : null,
      x.duration_s != null ? `${x.duration_s}s` : null,
      x.distance_m != null ? `${x.distance_m}m` : null,
    ]
      .filter(Boolean)
      .join("");
    byEx.set(x.exercise, [...(byEx.get(x.exercise) ?? []), part]);
  }
  return {
    id: s.id,
    date: s.performed_on,
    location: s.location,
    type: s.session_type,
    day_key: s.day_key,
    duration_min: s.duration_min,
    rpe: s.rpe,
    distance_km: s.distance_km,
    deload: s.is_deload,
    notes: s.notes,
    exercises: [...byEx.entries()].map(([ex, sets]) => `${ex}: ${sets.join(", ")}`),
  };
}

export async function getTrainingContext() {
  const today = todayLocal();
  const [goal, routines, sessions, body, injuries, nutrition, mealsToday, health, lastReview] =
    await Promise.all([
      supabaseAdmin.from("training_goals").select("*").eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin.from("routines").select("*").eq("active", true).order("created_at", { ascending: false }),
      fetchSessions(addDays(today, -120), today),
      fetchBody(addDays(today, -120), today),
      supabaseAdmin.from("injuries").select("*").is("resolved_on", null),
      supabaseAdmin.from("nutrition_plans").select("*").eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin.from("meal_logs").select("meal, description, kcal, protein_g").eq("eaten_on", today),
      supabaseAdmin.from("health_metrics").select("measured_on, kind, value, value2").gte("measured_on", addDays(today, -7)).not("kind", "like", "analitica%"),
      supabaseAdmin.from("training_reviews").select("week_start, adjustments, created_at").order("week_start", { ascending: false }).limit(1).maybeSingle(),
    ]);

  // Ultima ejecucion de cada ejercicio (sesiones vienen ordenadas desc).
  const lastPerf = new Map<string, { date: string; sets: string }>();
  for (const s of sessions) {
    const sum = summarizeSession(s);
    for (const line of sum.exercises) {
      const idx = line.indexOf(": ");
      const ex = line.slice(0, idx).toLowerCase();
      if (!lastPerf.has(ex)) lastPerf.set(ex, { date: s.performed_on, sets: line.slice(idx + 2) });
    }
  }

  const routinesOut = (routines.data ?? []).map((r) => {
    const days = ((r.plan?.days ?? []) as RoutineDay[]).filter(Boolean);
    // La rotacion es comun a casa y gym: si comparten keys de dia, el ultimo
    // dia hecho en cualquier lugar decide el siguiente.
    const last = sessions.find((s) => s.day_key && days.some((d) => d.key === s.day_key));
    const lastIdx = last ? days.findIndex((d) => d.key === last.day_key) : -1;
    const next = days.length ? days[(lastIdx + 1) % days.length] : null;
    const since = r.last_deload_at && r.last_deload_at > r.created_at.slice(0, 10) ? r.last_deload_at : r.created_at.slice(0, 10);
    const weeks = Math.floor((Date.parse(today) - Date.parse(since)) / (7 * 86400000));
    return {
      id: r.id,
      name: r.name,
      location: r.location,
      version: r.version,
      notes: r.notes,
      plan: r.plan,
      last_session: last ? { date: last.performed_on, day_key: last.day_key } : null,
      next_day: next
        ? {
            key: next.key,
            name: next.name,
            last_performance: (next.exercises ?? []).map((e) => ({
              exercise: e.name,
              target: `${e.sets}x${e.reps}`,
              last: lastPerf.get(e.name.toLowerCase()) ?? null,
            })),
          }
        : null,
      weeks_since_deload: weeks,
      deload_due: weeks >= (r.deload_every_weeks ?? 5),
    };
  });

  // Revision semanal pendiente: la ultima semana cerrada sin revision.
  const reviewWeek = weekdayEs(today) === "domingo" ? mondayOf(today) : addDays(mondayOf(today), -7);
  const hadActivity = sessions.some((s) => s.performed_on >= reviewWeek && s.performed_on <= addDays(reviewWeek, 6));
  const reviewDue = hadActivity && (!lastReview.data || lastReview.data.week_start < reviewWeek);

  const healthAvg: Record<string, number> = {};
  const hRows = health.data ?? [];
  for (const k of new Set(hRows.map((h) => h.kind))) {
    const v = hRows.filter((h) => h.kind === k).map((h) => Number(h.value));
    healthAvg[k] = round(v.reduce((a, b) => a + b, 0) / v.length, 1);
  }

  const meals = mealsToday.data ?? [];
  const knowledgeAge = Math.floor((Date.parse(today) - Date.parse(KNOWLEDGE_REVIEWED_AT)) / 86400000);

  return {
    today,
    weekday: weekdayEs(today),
    goal: goal.data ?? null,
    routines: routinesOut,
    recent_sessions: sessions.slice(0, 8).map(summarizeSession),
    sessions_last_7d: sessions.filter((s) => s.performed_on > addDays(today, -7)).length,
    weight: weightTrend(body, today),
    latest_measurements: [...body].reverse().find((b) => b.arm_cm != null || b.chest_cm != null || b.thigh_cm != null) ?? null,
    injuries_active: injuries.data ?? [],
    nutrition_plan: nutrition.data ?? null,
    meals_today: {
      items: meals,
      kcal: meals.reduce((a, m) => a + (Number(m.kcal) || 0), 0),
      protein_g: round(meals.reduce((a, m) => a + (Number(m.protein_g) || 0), 0), 0),
    },
    health_avg_last_7d: healthAvg,
    weekly_review: { due: reviewDue, week_start: reviewWeek, last: lastReview.data ?? null },
    knowledge: {
      reviewed_at: KNOWLEDGE_REVIEWED_AT,
      days_since_review: knowledgeAge,
      review_due: knowledgeAge >= KNOWLEDGE_REVIEW_DAYS,
    },
    missing_setup: [
      !goal.data && "objetivo",
      (routines.data ?? []).length === 0 && "rutina",
      !nutrition.data && "plan nutricional",
      body.every((b) => b.weight_kg == null) && "peso corporal",
    ].filter(Boolean),
  };
}

// ---------- Escrituras ----------
async function setGoal(input: Record<string, unknown>): Promise<ToolResult> {
  const goal = str(input.goal);
  if (!goal) return { ok: false, error: "goal vacio" };
  await supabaseAdmin.from("training_goals").update({ active: false }).eq("active", true);
  const { data, error } = await supabaseAdmin
    .from("training_goals")
    .insert({
      goal,
      details: str(input.details),
      target_weight_kg: num(input.target_weight_kg),
      target_date: isValidDate(input.target_date) ? input.target_date : null,
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return ok(data);
}

async function saveRoutine(input: Record<string, unknown>): Promise<ToolResult> {
  const name = str(input.name);
  const location = LOCATIONS.includes(String(input.location)) ? String(input.location) : null;
  const days = Array.isArray(input.days) ? (input.days as RoutineDay[]) : [];
  if (!name || !location) return { ok: false, error: "name y location son obligatorios" };
  if (days.length === 0 || days.some((d) => !d?.key || !Array.isArray(d.exercises) || d.exercises.length === 0))
    return { ok: false, error: "cada dia necesita key y al menos un ejercicio" };

  const unknown = days
    .flatMap((d) => d.exercises.map((e) => e.name))
    .filter((n) => !findExerciseByName(n));

  const { data: prev } = await supabaseAdmin
    .from("routines")
    .select("id, version")
    .eq("location", location)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  await supabaseAdmin.from("routines").update({ active: false }).eq("location", location).eq("active", true);

  const { data, error } = await supabaseAdmin
    .from("routines")
    .insert({
      name,
      location,
      plan: { days },
      version: (prev?.version ?? 0) + 1,
      deload_every_weeks: Math.max(3, Math.min(12, Number(input.deload_every_weeks) || 5)),
      notes: str(input.notes),
    })
    .select("id, name, location, version")
    .single();
  if (error) return { ok: false, error: error.message };
  return ok({ ...data, days: days.length, exercises_not_in_library: unknown });
}

type Entry = {
  exercise?: string;
  series?: number;
  reps?: number;
  weight_kg?: number;
  duration_s?: number;
  distance_m?: number;
  rpe?: number;
  notes?: string;
};

async function logWorkout(input: Record<string, unknown>): Promise<ToolResult> {
  const location = ["casa", "gym", "exterior"].includes(String(input.location)) ? String(input.location) : null;
  const session_type = SESSION_TYPES.includes(String(input.session_type)) ? String(input.session_type) : null;
  if (!location || !session_type) return { ok: false, error: "location y session_type son obligatorios" };

  const entries = Array.isArray(input.entries) ? (input.entries as Entry[]) : [];
  const incomplete = entries
    .filter((e) => !str(e.exercise) || (num(e.reps) == null && num(e.duration_s) == null && num(e.distance_m) == null))
    .map((e) => e.exercise ?? "(sin nombre)");
  if (incomplete.length)
    return { ok: false, error: `Faltan repeticiones, duracion o distancia en: ${incomplete.join(", ")}. Preguntalo al usuario.` };
  if (entries.length === 0 && num(input.duration_min) == null && num(input.distance_km) == null)
    return { ok: false, error: "Sesion vacia: faltan ejercicios o duracion/distancia. Preguntalo al usuario." };

  const date = dateOr(input.date);
  let routine_id: string | null = null;
  const routineLoc = str(input.routine_location) ?? (input.day_key ? location : null);
  if (routineLoc) {
    const { data: r } = await supabaseAdmin
      .from("routines")
      .select("id")
      .eq("active", true)
      .eq("location", routineLoc)
      .limit(1)
      .maybeSingle();
    routine_id = r?.id ?? null;
  }

  const is_deload = input.is_deload === true;
  const { data: session, error } = await supabaseAdmin
    .from("workout_sessions")
    .insert({
      performed_on: date,
      location,
      session_type,
      routine_id,
      day_key: str(input.day_key),
      duration_min: num(input.duration_min),
      rpe: num(input.rpe),
      avg_hr: num(input.avg_hr),
      distance_km: num(input.distance_km),
      is_deload,
      notes: str(input.notes),
    })
    .select("id, performed_on")
    .single();
  if (error) return { ok: false, error: error.message };

  const rows: Record<string, unknown>[] = [];
  const counter = new Map<string, number>();
  for (const e of entries) {
    const n = Math.max(1, Math.min(20, Number(e.series) || 1));
    const ex = str(e.exercise)!;
    for (let i = 0; i < n; i++) {
      const idx = (counter.get(ex) ?? 0) + 1;
      counter.set(ex, idx);
      rows.push({
        session_id: session.id,
        exercise: ex,
        set_index: idx,
        reps: num(e.reps),
        weight_kg: num(e.weight_kg),
        duration_s: num(e.duration_s),
        distance_m: num(e.distance_m),
        rpe: num(e.rpe),
        notes: str(e.notes),
      });
    }
  }
  if (rows.length) {
    const { error: setErr } = await supabaseAdmin.from("workout_sets").insert(rows);
    if (setErr) {
      await supabaseAdmin.from("workout_sessions").delete().eq("id", session.id);
      return { ok: false, error: setErr.message };
    }
  }
  if (is_deload && routine_id) {
    await supabaseAdmin.from("routines").update({ last_deload_at: date }).eq("id", routine_id);
  }

  const missing_optional = [
    num(input.rpe) == null && "RPE/esfuerzo",
    num(input.duration_min) == null && "duracion",
  ].filter(Boolean);
  return ok({
    session_id: session.id,
    date: session.performed_on,
    sets_saved: rows.length,
    linked_routine: !!routine_id,
    not_in_library: [...counter.keys()].filter((n) => !findExerciseByName(n)),
    missing_optional,
  });
}

async function deleteWorkout(input: Record<string, unknown>): Promise<ToolResult> {
  const id = str(input.id);
  if (!id) return { ok: false, error: "id vacio" };
  const { error } = await supabaseAdmin.from("workout_sessions").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return ok({ deleted: id });
}

async function queryWorkouts(input: Record<string, unknown>): Promise<ToolResult> {
  const to = isValidDate(input.to) ? input.to : todayLocal();
  const from = isValidDate(input.from) ? input.from : null;
  const limit = Math.max(1, Math.min(60, Number(input.limit) || 15));
  let sessions = await fetchSessions(from, to);
  if (input.location) sessions = sessions.filter((s) => s.location === input.location);
  const exercise = str(input.exercise)?.toLowerCase();
  if (exercise) {
    sessions = sessions
      .map((s) => ({ ...s, workout_sets: (s.workout_sets ?? []).filter((x) => x.exercise.toLowerCase().includes(exercise)) }))
      .filter((s) => (s.workout_sets ?? []).length > 0);
  }
  return ok({ count: sessions.length, sessions: sessions.slice(0, limit).map(summarizeSession) });
}

async function exerciseProgress(input: Record<string, unknown>): Promise<ToolResult> {
  const exercise = str(input.exercise);
  if (!exercise) return { ok: false, error: "exercise vacio" };
  const sessions = await fetchSessions(
    isValidDate(input.from) ? input.from : null,
    isValidDate(input.to) ? input.to : todayLocal()
  );
  const group = input.group === "week" || input.group === "month" ? input.group : "session";
  const series = exerciseSeries(sessions, exercise, group);
  if (series.length === 0) return ok({ exercise, points: [], note: "Sin registros de ese ejercicio en el periodo." });
  const first = series[0];
  const last = series[series.length - 1];
  return ok({
    exercise,
    group,
    points: series.slice(-40),
    change: {
      best_weight: first.best_weight != null && last.best_weight != null ? round(last.best_weight - first.best_weight, 1) : null,
      best_1rm: first.best_1rm != null && last.best_1rm != null ? round(last.best_1rm - first.best_1rm, 1) : null,
      best_reps: last.best_reps - first.best_reps,
    },
  });
}

function stripRaw<T extends { _raw: unknown }>(s: T): Omit<T, "_raw"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _raw, ...rest } = s;
  return rest;
}

async function trainingSummary(input: Record<string, unknown>): Promise<ToolResult> {
  if (!isValidDate(input.from)) return { ok: false, error: "from obligatorio (YYYY-MM-DD)" };
  const from = input.from;
  const to = isValidDate(input.to) ? input.to : todayLocal();
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const [cur, prev] = await Promise.all([
    summarizeRange(from, to),
    summarizeRange(addDays(from, -days), addDays(from, -1)),
  ]);
  return ok({ current: stripRaw(cur), previous_period: stripRaw(prev) });
}

function findExercises(input: Record<string, unknown>): ToolResult {
  const mode = String(input.mode ?? "search");
  const location = str(input.location) ?? undefined;
  if (mode === "alternatives") {
    const ex = str(input.exercise);
    if (!ex) return { ok: false, error: "exercise obligatorio" };
    const { base, alternatives } = alternativesFor(ex, location);
    if (!base) return ok({ note: "No esta en la biblioteca; busca por patron o musculo.", alternatives: [] });
    return ok({ base, alternatives });
  }
  if (mode === "progression") {
    const ex = str(input.exercise);
    if (!ex) return { ok: false, error: "exercise obligatorio" };
    const found = findExerciseByName(ex);
    const p = progressionFor(found?.name ?? ex);
    return ok(p ?? { note: "Sin escalera de progresion definida para ese ejercicio." });
  }
  const results = searchExercises({
    query: str(input.query) ?? undefined,
    pattern: str(input.pattern) ?? undefined,
    muscle: str(input.muscle) ?? undefined,
    location,
    tag: str(input.tag) ?? undefined,
    max_level: num(input.max_level) ?? undefined,
    exclude: Array.isArray(input.exclude) ? (input.exclude as string[]) : undefined,
  });
  return ok({ count: results.length, exercises: results });
}

const BODY_FIELDS = [
  "weight_kg",
  "body_fat_pct",
  "chest_cm",
  "arm_cm",
  "forearm_cm",
  "waist_cm",
  "hip_cm",
  "thigh_cm",
  "calf_cm",
  "neck_cm",
  "shoulders_cm",
] as const;

async function logBody(input: Record<string, unknown>): Promise<ToolResult> {
  const row: Record<string, unknown> = { measured_on: dateOr(input.date), notes: str(input.notes) };
  let any = false;
  for (const f of BODY_FIELDS) {
    const v = num(input[f]);
    if (v != null && v > 0) {
      row[f] = v;
      any = true;
    }
  }
  if (!any) return { ok: false, error: "Ningun valor: pide peso o medidas." };
  const { data, error } = await supabaseAdmin.from("body_metrics").insert(row).select("*").single();
  if (error) return { ok: false, error: error.message };
  return ok(data);
}

async function logHealth(input: Record<string, unknown>): Promise<ToolResult> {
  const kind = str(input.kind)?.toLowerCase();
  const value = num(input.value);
  if (!kind || value == null) return { ok: false, error: "kind y value obligatorios" };
  const { data, error } = await supabaseAdmin
    .from("health_metrics")
    .insert({
      measured_on: dateOr(input.date),
      kind,
      value,
      value2: num(input.value2),
      unit: str(input.unit),
      notes: str(input.notes),
      source: "manual",
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return ok(data);
}

async function manageInjury(input: Record<string, unknown>): Promise<ToolResult> {
  const action = String(input.action);
  if (action === "list") {
    const { data, error } = await supabaseAdmin.from("injuries").select("*").is("resolved_on", null);
    if (error) return { ok: false, error: error.message };
    return ok(data);
  }
  if (action === "resolve") {
    const id = str(input.id);
    if (!id) return { ok: false, error: "id obligatorio" };
    const { data, error } = await supabaseAdmin
      .from("injuries")
      .update({ resolved_on: dateOr(input.date) })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return { ok: false, error: error.message };
    return ok(data);
  }
  const area = str(input.area);
  if (!area) return { ok: false, error: "area obligatoria" };
  const { data, error } = await supabaseAdmin
    .from("injuries")
    .insert({
      area,
      description: str(input.description),
      severity: Math.max(1, Math.min(5, Number(input.severity) || 2)),
      avoid: str(input.avoid),
      started_on: dateOr(input.date),
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return ok(data);
}

async function saveNutrition(input: Record<string, unknown>): Promise<ToolResult> {
  const kcal = num(input.kcal);
  if (!kcal || kcal < 800 || kcal > 6000) return { ok: false, error: "kcal fuera de rango" };
  await supabaseAdmin.from("nutrition_plans").update({ active: false }).eq("active", true);
  const { data, error } = await supabaseAdmin
    .from("nutrition_plans")
    .insert({
      kcal: Math.round(kcal),
      protein_g: num(input.protein_g),
      carbs_g: num(input.carbs_g),
      fat_g: num(input.fat_g),
      meals: Array.isArray(input.meals) ? input.meals : null,
      notes: str(input.notes),
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };
  return ok(data);
}

async function logMeal(input: Record<string, unknown>): Promise<ToolResult> {
  const description = str(input.description);
  if (!description) return { ok: false, error: "description obligatoria" };
  const date = dateOr(input.date);
  const { data, error } = await supabaseAdmin
    .from("meal_logs")
    .insert({
      eaten_on: date,
      meal: str(input.meal),
      description,
      kcal: num(input.kcal),
      protein_g: num(input.protein_g),
      carbs_g: num(input.carbs_g),
      fat_g: num(input.fat_g),
    })
    .select("*")
    .single();
  if (error) return { ok: false, error: error.message };

  const [{ data: dayMeals }, { data: plan }] = await Promise.all([
    supabaseAdmin.from("meal_logs").select("kcal, protein_g").eq("eaten_on", date),
    supabaseAdmin.from("nutrition_plans").select("kcal, protein_g").eq("active", true).limit(1).maybeSingle(),
  ]);
  const kcalDay = (dayMeals ?? []).reduce((a, m) => a + (Number(m.kcal) || 0), 0);
  const protDay = (dayMeals ?? []).reduce((a, m) => a + (Number(m.protein_g) || 0), 0);
  return ok({
    saved: data,
    day_totals: { kcal: kcalDay, protein_g: round(protDay, 0) },
    remaining: plan
      ? { kcal: plan.kcal - kcalDay, protein_g: plan.protein_g != null ? round(plan.protein_g - protDay, 0) : null }
      : null,
  });
}

async function weeklyReview(input: Record<string, unknown>): Promise<ToolResult> {
  const today = todayLocal();
  const ws = isValidDate(input.week_start)
    ? mondayOf(input.week_start)
    : weekdayEs(today) === "domingo"
      ? mondayOf(today)
      : addDays(mondayOf(today), -7);
  const we = addDays(ws, 6);

  const [cur, prev, routinesRes, planRes, goalRes] = await Promise.all([
    summarizeRange(ws, we),
    summarizeRange(addDays(ws, -7), addDays(ws, -1)),
    supabaseAdmin.from("routines").select("id, name, location, created_at, last_deload_at, deload_every_weeks").eq("active", true),
    supabaseAdmin.from("nutrition_plans").select("kcal, protein_g").eq("active", true).limit(1).maybeSingle(),
    supabaseAdmin.from("training_goals").select("goal").eq("active", true).limit(1).maybeSingle(),
  ]);

  const avgW = (rows: { weight_kg: number | null }[]) => {
    const v = rows.filter((r) => r.weight_kg != null).map((r) => Number(r.weight_kg));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const wNow = avgW(cur._raw.body);
  const wPrev = avgW(prev._raw.body);
  const weightChangePct = wNow != null && wPrev != null ? round(((wNow - wPrev) / wPrev) * 100, 2) : null;
  const bulking = /musc|masa|volumen|ganar|hipertrof|engordar/i.test(goalRes.data?.goal ?? "");

  const flags: string[] = [];
  if (wNow == null) flags.push("Sin peso registrado esta semana: pedir pesarse en ayunas.");
  if (bulking && weightChangePct != null && weightChangePct < 0.25)
    flags.push(`Peso +${weightChangePct}% (< 0,25 %/semana): subir ~150-250 kcal/dia.`);
  if (bulking && weightChangePct != null && weightChangePct > 0.75)
    flags.push(`Peso +${weightChangePct}% (> 0,75 %/semana): demasiado rapido, bajar ~150 kcal/dia.`);
  if (cur.training.sessions < prev.training.sessions)
    flags.push(`Menos sesiones que la semana anterior (${cur.training.sessions} vs ${prev.training.sessions}).`);
  const plan = planRes.data;
  if (plan && cur.nutrition.avg_kcal != null && cur.nutrition.avg_kcal < plan.kcal * 0.9)
    flags.push(`Calorias medias ${cur.nutrition.avg_kcal} vs plan ${plan.kcal}: no se esta cumpliendo el superavit.`);
  if (plan?.protein_g && cur.nutrition.avg_protein_g != null && cur.nutrition.avg_protein_g < plan.protein_g * 0.9)
    flags.push(`Proteina media ${cur.nutrition.avg_protein_g} g vs objetivo ${plan.protein_g} g.`);
  const sleep = cur.health["sleep_h"];
  if (sleep != null && sleep < 7) flags.push(`Sueno medio ${sleep} h (< 7 h): limita la recuperacion y el crecimiento.`);
  for (const r of routinesRes.data ?? []) {
    const since = r.last_deload_at && r.last_deload_at > r.created_at.slice(0, 10) ? r.last_deload_at : r.created_at.slice(0, 10);
    const weeks = Math.floor((Date.parse(today) - Date.parse(since)) / (7 * 86400000));
    if (weeks >= (r.deload_every_weeks ?? 5)) flags.push(`Rutina ${r.location}: ${weeks} semanas sin descarga, toca semana suave.`);
  }

  const summary = {
    week: { from: ws, to: we },
    current: stripRaw(cur),
    previous: stripRaw(prev),
    weight_avg_kg: wNow != null ? round(wNow, 2) : null,
    weight_change_pct: weightChangePct,
    nutrition_plan: plan ?? null,
    flags,
  };

  // Sin adjustments no se pisan los ya guardados en una llamada anterior.
  const adjustments = str(input.adjustments);
  const { error } = await supabaseAdmin
    .from("training_reviews")
    .upsert({ week_start: ws, summary, ...(adjustments ? { adjustments } : {}) }, { onConflict: "week_start" });
  if (error) return { ok: false, error: error.message };
  return ok(summary);
}
