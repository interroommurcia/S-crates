-- Ejecutar en Supabase SQL Editor DESPUES de v24. No borra datos.
-- Entrenador + dietista + apartado Salud.

-- Objetivo activo (fuerza/cardio/nutricion). Solo uno con active = true.
create table if not exists training_goals (
  id uuid default gen_random_uuid() primary key,
  goal text not null,                 -- ej: 'ganar masa muscular'
  details text,                       -- contexto: nivel, dias/semana, material, horarios
  target_weight_kg numeric,
  target_date date,
  active boolean not null default true,
  created_at timestamptz default now()
);

-- Rutinas versionadas por lugar. Al guardar una nueva del mismo lugar, la anterior se desactiva.
create table if not exists routines (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  location text not null default 'gym',   -- casa | gym | exterior | mixto
  plan jsonb not null,                    -- { days: [{ key, name, focus, exercises: [...] }] }
  version integer not null default 1,
  deload_every_weeks integer not null default 5,
  last_deload_at date,
  notes text,
  active boolean not null default true,
  created_at timestamptz default now()
);

-- Sesiones de entrenamiento (fuerza, cardio, hibrida, movilidad).
create table if not exists workout_sessions (
  id uuid default gen_random_uuid() primary key,
  performed_on date not null default current_date,
  location text not null default 'gym',   -- casa | gym | exterior
  session_type text not null default 'fuerza', -- fuerza | cardio | hibrida | movilidad
  routine_id uuid references routines(id) on delete set null,
  day_key text,                           -- dia de la rutina realizado (ej: 'A', 'torso')
  duration_min integer,
  rpe numeric,                            -- esfuerzo global 1-10
  avg_hr integer,
  distance_km numeric,
  is_deload boolean not null default false,
  notes text,
  created_at timestamptz default now()
);

create table if not exists workout_sets (
  id uuid default gen_random_uuid() primary key,
  session_id uuid not null references workout_sessions(id) on delete cascade,
  exercise text not null,
  set_index integer not null default 1,
  reps integer,
  weight_kg numeric,                      -- null = peso corporal
  duration_s integer,                     -- isometricos, planchas, intervalos
  distance_m numeric,
  rpe numeric,
  notes text
);

-- Peso y medidas corporales (los "centimetros").
create table if not exists body_metrics (
  id uuid default gen_random_uuid() primary key,
  measured_on date not null default current_date,
  weight_kg numeric,
  body_fat_pct numeric,
  chest_cm numeric,
  arm_cm numeric,
  forearm_cm numeric,
  waist_cm numeric,
  hip_cm numeric,
  thigh_cm numeric,
  calf_cm numeric,
  neck_cm numeric,
  shoulders_cm numeric,
  notes text,
  created_at timestamptz default now()
);

-- Metricas de salud genericas: pasos, sueno, FC reposo, tension, analiticas...
-- source = 'manual' | 'auto' (fase 2: sincronizacion con la pulsera).
create table if not exists health_metrics (
  id uuid default gen_random_uuid() primary key,
  measured_on date not null default current_date,
  kind text not null,                     -- steps | sleep_h | resting_hr | hrv | bp | analitica:<marcador> | ...
  value numeric not null,
  value2 numeric,                         -- ej: diastolica en tension
  unit text,
  source text not null default 'manual',
  notes text,
  created_at timestamptz default now()
);

-- Lesiones y molestias: el entrenador las evita mientras esten activas.
create table if not exists injuries (
  id uuid default gen_random_uuid() primary key,
  area text not null,                     -- hombro derecho, rodilla, lumbar...
  description text,
  severity integer default 2,             -- 1 leve .. 5 grave
  avoid text,                             -- movimientos a evitar
  started_on date not null default current_date,
  resolved_on date,
  created_at timestamptz default now()
);

-- Plan nutricional activo (dietista).
create table if not exists nutrition_plans (
  id uuid default gen_random_uuid() primary key,
  kcal integer not null,
  protein_g integer,
  carbs_g integer,
  fat_g integer,
  meals jsonb,                            -- propuesta de comidas tipo
  notes text,
  active boolean not null default true,
  created_at timestamptz default now()
);

-- Registro de comidas (opcional, para seguir la adherencia al plan).
create table if not exists meal_logs (
  id uuid default gen_random_uuid() primary key,
  eaten_on date not null default current_date,
  meal text,                              -- desayuno | comida | cena | snack | pre/post entreno
  description text not null,
  kcal integer,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  created_at timestamptz default now()
);

-- Revisiones semanales (una por semana, lunes como inicio).
create table if not exists training_reviews (
  id uuid default gen_random_uuid() primary key,
  week_start date not null unique,
  summary jsonb not null,
  adjustments text,
  created_at timestamptz default now()
);

create index if not exists workout_sessions_date_idx on workout_sessions (performed_on desc);
create index if not exists workout_sets_session_idx on workout_sets (session_id);
create index if not exists workout_sets_exercise_idx on workout_sets (lower(exercise));
create index if not exists body_metrics_date_idx on body_metrics (measured_on desc);
create index if not exists health_metrics_kind_date_idx on health_metrics (kind, measured_on desc);
create index if not exists meal_logs_date_idx on meal_logs (eaten_on desc);
create index if not exists routines_active_idx on routines (active, location);

alter table training_goals enable row level security;
alter table routines enable row level security;
alter table workout_sessions enable row level security;
alter table workout_sets enable row level security;
alter table body_metrics enable row level security;
alter table health_metrics enable row level security;
alter table injuries enable row level security;
alter table nutrition_plans enable row level security;
alter table meal_logs enable row level security;
alter table training_reviews enable row level security;

-- Sin policies (como v18): el backend usa service_role, que se salta RLS;
-- anon/authenticated quedan sin acceso a los datos de salud.
revoke all on training_goals, routines, workout_sessions, workout_sets, body_metrics,
  health_metrics, injuries, nutrition_plans, meal_logs, training_reviews
  from anon, authenticated;

-- Correccion de v24: sus policies "using (true)" sin "to service_role" volvian a
-- abrir documents/doc_chunks a la anon key. Se eliminan (service_role no las necesita).
drop policy if exists "service_role_documents" on documents;
drop policy if exists "service_role_doc_chunks" on doc_chunks;
revoke all on documents, doc_chunks from anon, authenticated;
revoke execute on function match_doc_chunks(vector, uuid, int, float) from anon, authenticated, public;

-- Comprobacion: debe devolver 0 filas (ninguna policy en public)
select tablename, policyname from pg_policies where schemaname = 'public';
