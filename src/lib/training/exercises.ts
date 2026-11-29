// Biblioteca de ejercicios del entrenador. Cada ejercicio se etiqueta por patron
// de movimiento, musculos, material y tipo. El lugar (casa/gym/exterior) se
// deduce del material: un ejercicio solo esta disponible donde existe TODO su
// material. Las alternativas se buscan por mismo patron + musculos en comun.

export type Location = "casa" | "gym" | "exterior";

export type Pattern =
  | "empuje_horizontal"
  | "empuje_vertical"
  | "traccion_vertical"
  | "traccion_horizontal"
  | "dominante_rodilla"
  | "dominante_cadera"
  | "gemelo"
  | "biceps"
  | "triceps"
  | "hombro_aislamiento"
  | "pecho_aislamiento"
  | "core"
  | "agarre_carga"
  | "cardio_aerobico"
  | "cardio_anaerobico"
  | "pliometria"
  | "movilidad"
  | "estiramiento";

export type Tag =
  | "fuerza"
  | "hipertrofia"
  | "resistencia"
  | "aerobico"
  | "anaerobico"
  | "calistenia"
  | "unilateral"
  | "isometrico"
  | "pliometria"
  | "movilidad"
  | "estiramiento"
  | "calentamiento";

export type Exercise = {
  name: string;
  pattern: Pattern;
  muscles: string[];
  equipment: string[];
  tags: Tag[];
  level: 1 | 2 | 3; // 1 principiante, 2 intermedio, 3 avanzado
  cue?: string;
  locations: Location[];
};

// Donde existe cada material. "casa" = lo que tiene el usuario: mancuernas
// (hasta 6 kg), barra de dominadas, escalones y muebles basicos (silla/pared).
const EQUIPMENT_LOCATIONS: Record<string, Location[]> = {
  peso_corporal: ["casa", "gym", "exterior"],
  mancuernas: ["casa", "gym"],
  barra_dominadas: ["casa", "gym", "exterior"],
  escalon: ["casa", "gym", "exterior"],
  silla: ["casa"],
  banco: ["gym", "exterior"],
  paralelas: ["gym", "exterior"],
  barra: ["gym"],
  rack: ["gym"],
  maquina: ["gym"],
  polea: ["gym"],
  kettlebell: ["gym"],
  disco: ["gym"],
  banda: ["gym"],
  anillas: ["gym"],
  cuerda_saltar: ["gym", "exterior", "casa"],
  bici_estatica: ["gym"],
  cinta: ["gym"],
  remo_ergometro: ["gym"],
  eliptica: ["gym"],
  trineo: ["gym"],
  cuerdas_batida: ["gym"],
  escaleras: ["exterior", "casa"],
  cuesta: ["exterior"],
  pista: ["exterior"],
  barra_baja: ["exterior", "gym"],
};

type Raw = Omit<Exercise, "locations">;

function x(
  name: string,
  pattern: Pattern,
  muscles: string[],
  equipment: string[],
  tags: Tag[],
  level: 1 | 2 | 3 = 1,
  cue?: string
): Raw {
  return { name, pattern, muscles, equipment, tags, level, cue };
}

const RAW: Raw[] = [
  // ---------------- EMPUJE HORIZONTAL (pecho) ----------------
  x("Press banca con barra", "empuje_horizontal", ["pecho", "triceps", "hombro_anterior"], ["barra", "banco", "rack"], ["fuerza", "hipertrofia"], 2),
  x("Press banca inclinado con barra", "empuje_horizontal", ["pecho", "hombro_anterior", "triceps"], ["barra", "banco", "rack"], ["fuerza", "hipertrofia"], 2),
  x("Press con mancuernas en banco", "empuje_horizontal", ["pecho", "triceps", "hombro_anterior"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Press inclinado con mancuernas", "empuje_horizontal", ["pecho", "hombro_anterior", "triceps"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Press en maquina de pecho", "empuje_horizontal", ["pecho", "triceps"], ["maquina"], ["hipertrofia"], 1),
  x("Fondos en paralelas", "empuje_horizontal", ["pecho", "triceps", "hombro_anterior"], ["paralelas"], ["fuerza", "hipertrofia", "calistenia"], 2, "Inclina el torso adelante para mas pecho."),
  x("Fondos en anillas", "empuje_horizontal", ["pecho", "triceps", "hombro_anterior"], ["anillas"], ["fuerza", "calistenia"], 3),
  x("Flexion inclinada (manos elevadas)", "empuje_horizontal", ["pecho", "triceps"], ["escalon"], ["calistenia", "hipertrofia"], 1),
  x("Flexion", "empuje_horizontal", ["pecho", "triceps", "hombro_anterior"], ["peso_corporal"], ["calistenia", "hipertrofia", "resistencia"], 1),
  x("Flexion declinada (pies en escalon)", "empuje_horizontal", ["pecho", "hombro_anterior", "triceps"], ["escalon"], ["calistenia", "hipertrofia"], 2),
  x("Flexion con deficit (manos en escalones)", "empuje_horizontal", ["pecho", "triceps"], ["escalon"], ["calistenia", "hipertrofia"], 2, "Mayor rango = mas estimulo con poco peso."),
  x("Flexion diamante", "empuje_horizontal", ["triceps", "pecho"], ["peso_corporal"], ["calistenia", "hipertrofia"], 2),
  x("Flexion abierta", "empuje_horizontal", ["pecho", "hombro_anterior"], ["peso_corporal"], ["calistenia", "hipertrofia"], 1),
  x("Flexion con tempo 4-0-1", "empuje_horizontal", ["pecho", "triceps"], ["peso_corporal"], ["calistenia", "hipertrofia"], 1, "Bajada de 4 s: compensa la falta de carga."),
  x("Flexion con mancuernas en la espalda (lastrada)", "empuje_horizontal", ["pecho", "triceps"], ["mancuernas"], ["calistenia", "hipertrofia"], 2),
  x("Flexion arquero", "empuje_horizontal", ["pecho", "triceps"], ["peso_corporal"], ["calistenia", "fuerza", "unilateral"], 3),
  x("Flexion pseudo planche", "empuje_horizontal", ["pecho", "hombro_anterior"], ["peso_corporal"], ["calistenia", "fuerza"], 3),
  x("Flexion explosiva con palmada", "empuje_horizontal", ["pecho", "triceps"], ["peso_corporal"], ["calistenia", "pliometria", "anaerobico"], 2),
  x("Fondos entre sillas", "empuje_horizontal", ["triceps", "pecho"], ["silla"], ["calistenia", "hipertrofia"], 1),
  x("Flexion en barra baja de parque", "empuje_horizontal", ["pecho", "triceps"], ["barra_baja"], ["calistenia"], 1),

  // ---------------- PECHO AISLAMIENTO ----------------
  x("Aperturas con mancuernas", "pecho_aislamiento", ["pecho"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Aperturas con mancuernas en el suelo", "pecho_aislamiento", ["pecho"], ["mancuernas"], ["hipertrofia"], 1, "Con 6 kg: pausa abajo y 15-25 reps."),
  x("Cruces en polea", "pecho_aislamiento", ["pecho"], ["polea"], ["hipertrofia"], 1),
  x("Contractor de pecho (pec deck)", "pecho_aislamiento", ["pecho"], ["maquina"], ["hipertrofia"], 1),
  x("Pullover con mancuerna", "pecho_aislamiento", ["pecho", "dorsal"], ["mancuernas"], ["hipertrofia"], 1),
  x("Press squeeze con mancuernas", "pecho_aislamiento", ["pecho", "triceps"], ["mancuernas"], ["hipertrofia"], 1, "Aprieta las mancuernas entre si todo el recorrido."),

  // ---------------- EMPUJE VERTICAL (hombro) ----------------
  x("Press militar con barra", "empuje_vertical", ["hombro_anterior", "hombro_lateral", "triceps"], ["barra", "rack"], ["fuerza", "hipertrofia"], 2),
  x("Press de hombro con mancuernas", "empuje_vertical", ["hombro_anterior", "hombro_lateral", "triceps"], ["mancuernas"], ["hipertrofia"], 1),
  x("Press Arnold", "empuje_vertical", ["hombro_anterior", "hombro_lateral"], ["mancuernas"], ["hipertrofia"], 1),
  x("Press de hombro en maquina", "empuje_vertical", ["hombro_anterior", "triceps"], ["maquina"], ["hipertrofia"], 1),
  x("Press landmine", "empuje_vertical", ["hombro_anterior", "pecho"], ["barra", "disco"], ["hipertrofia", "unilateral"], 1),
  x("Flexion pica", "empuje_vertical", ["hombro_anterior", "triceps"], ["peso_corporal"], ["calistenia", "hipertrofia"], 1),
  x("Flexion pica con pies elevados", "empuje_vertical", ["hombro_anterior", "triceps"], ["escalon"], ["calistenia", "hipertrofia"], 2),
  x("Flexion en pino contra la pared (negativa)", "empuje_vertical", ["hombro_anterior", "triceps", "trapecio"], ["peso_corporal"], ["calistenia", "fuerza"], 3),
  x("Flexion en pino contra la pared", "empuje_vertical", ["hombro_anterior", "triceps", "trapecio"], ["peso_corporal"], ["calistenia", "fuerza"], 3),

  // ---------------- HOMBRO AISLAMIENTO ----------------
  x("Elevaciones laterales con mancuernas", "hombro_aislamiento", ["hombro_lateral"], ["mancuernas"], ["hipertrofia"], 1, "Ideal en casa: 6 kg bastan para laterales."),
  x("Elevaciones laterales en polea", "hombro_aislamiento", ["hombro_lateral"], ["polea"], ["hipertrofia", "unilateral"], 1),
  x("Elevaciones laterales en maquina", "hombro_aislamiento", ["hombro_lateral"], ["maquina"], ["hipertrofia"], 1),
  x("Elevaciones laterales inclinado (lean-away)", "hombro_aislamiento", ["hombro_lateral"], ["mancuernas"], ["hipertrofia", "unilateral"], 1),
  x("Pajaros con mancuernas", "hombro_aislamiento", ["hombro_posterior", "romboides"], ["mancuernas"], ["hipertrofia"], 1),
  x("Face pull en polea", "hombro_aislamiento", ["hombro_posterior", "trapecio", "romboides"], ["polea"], ["hipertrofia"], 1),
  x("Reverse pec deck", "hombro_aislamiento", ["hombro_posterior"], ["maquina"], ["hipertrofia"], 1),
  x("Elevaciones frontales con mancuernas", "hombro_aislamiento", ["hombro_anterior"], ["mancuernas"], ["hipertrofia"], 1),
  x("Encogimientos con mancuernas", "hombro_aislamiento", ["trapecio"], ["mancuernas"], ["hipertrofia"], 1),
  x("Y-T-W en el suelo", "hombro_aislamiento", ["hombro_posterior", "trapecio", "romboides"], ["peso_corporal"], ["hipertrofia", "movilidad"], 1),
  x("Rotacion externa con mancuerna", "hombro_aislamiento", ["manguito_rotador"], ["mancuernas"], ["movilidad", "calentamiento"], 1, "Salud del hombro, muy util si hay molestias."),

  // ---------------- TRACCION VERTICAL ----------------
  x("Dominadas prono", "traccion_vertical", ["dorsal", "biceps", "romboides"], ["barra_dominadas"], ["calistenia", "fuerza", "hipertrofia"], 2),
  x("Dominadas supinas (chin-up)", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas"], ["calistenia", "fuerza", "hipertrofia"], 2),
  x("Dominadas neutras", "traccion_vertical", ["dorsal", "biceps", "braquial"], ["barra_dominadas"], ["calistenia", "hipertrofia"], 2),
  x("Dominadas negativas", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas"], ["calistenia", "fuerza"], 1, "Bajada de 4-6 s; progresion hacia la dominada completa."),
  x("Dominadas con salto asistido", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas"], ["calistenia"], 1),
  x("Dominadas lastradas (mancuerna entre los pies)", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas", "mancuernas"], ["calistenia", "fuerza", "hipertrofia"], 3),
  x("Dominadas arquero", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas"], ["calistenia", "fuerza", "unilateral"], 3),
  x("Dominadas con pausa arriba", "traccion_vertical", ["dorsal", "biceps"], ["barra_dominadas"], ["calistenia", "hipertrofia", "isometrico"], 2),
  x("Colgarse activo (scapular pull)", "traccion_vertical", ["dorsal", "trapecio"], ["barra_dominadas"], ["calistenia", "calentamiento"], 1),
  x("Jalon al pecho", "traccion_vertical", ["dorsal", "biceps"], ["polea"], ["hipertrofia"], 1),
  x("Jalon agarre estrecho", "traccion_vertical", ["dorsal", "biceps"], ["polea"], ["hipertrofia"], 1),
  x("Jalon unilateral en polea", "traccion_vertical", ["dorsal"], ["polea"], ["hipertrofia", "unilateral"], 1),
  x("Dominadas asistidas en maquina", "traccion_vertical", ["dorsal", "biceps"], ["maquina"], ["hipertrofia"], 1),
  x("Pullover en polea alta", "traccion_vertical", ["dorsal"], ["polea"], ["hipertrofia"], 1),

  // ---------------- TRACCION HORIZONTAL ----------------
  x("Remo con barra", "traccion_horizontal", ["dorsal", "romboides", "trapecio", "biceps"], ["barra"], ["fuerza", "hipertrofia"], 2),
  x("Remo con mancuerna a una mano", "traccion_horizontal", ["dorsal", "romboides", "biceps"], ["mancuernas"], ["hipertrofia", "unilateral"], 1),
  x("Remo con mancuernas apoyado en pecho", "traccion_horizontal", ["romboides", "dorsal", "hombro_posterior"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Remo en polea baja", "traccion_horizontal", ["dorsal", "romboides", "biceps"], ["polea"], ["hipertrofia"], 1),
  x("Remo en maquina", "traccion_horizontal", ["dorsal", "romboides"], ["maquina"], ["hipertrofia"], 1),
  x("Remo T", "traccion_horizontal", ["dorsal", "romboides", "trapecio"], ["barra", "disco"], ["fuerza", "hipertrofia"], 2),
  x("Remo australiano (invertido) en barra baja", "traccion_horizontal", ["dorsal", "romboides", "biceps"], ["barra_baja"], ["calistenia", "hipertrofia"], 1),
  x("Remo invertido en anillas", "traccion_horizontal", ["dorsal", "romboides", "biceps"], ["anillas"], ["calistenia", "hipertrofia"], 1),
  x("Remo invertido bajo mesa", "traccion_horizontal", ["dorsal", "romboides", "biceps"], ["peso_corporal"], ["calistenia", "hipertrofia"], 1, "En casa sin barra baja: mesa robusta y estable."),
  x("Remo con mancuerna con pausa de 2 s", "traccion_horizontal", ["dorsal", "romboides"], ["mancuernas"], ["hipertrofia", "unilateral"], 1, "La pausa compensa el poco peso."),
  x("Front lever tuck (isometrico)", "traccion_horizontal", ["dorsal", "abdomen"], ["barra_dominadas"], ["calistenia", "isometrico", "fuerza"], 3),

  // ---------------- BICEPS ----------------
  x("Curl con barra", "biceps", ["biceps"], ["barra"], ["hipertrofia"], 1),
  x("Curl con mancuernas", "biceps", ["biceps"], ["mancuernas"], ["hipertrofia"], 1),
  x("Curl martillo", "biceps", ["braquial", "antebrazo", "biceps"], ["mancuernas"], ["hipertrofia"], 1),
  x("Curl inclinado con mancuernas", "biceps", ["biceps"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Curl concentrado", "biceps", ["biceps"], ["mancuernas"], ["hipertrofia", "unilateral"], 1),
  x("Curl spider", "biceps", ["biceps"], ["mancuernas", "banco"], ["hipertrofia"], 1),
  x("Curl en polea", "biceps", ["biceps"], ["polea"], ["hipertrofia"], 1),
  x("Curl predicador en maquina", "biceps", ["biceps"], ["maquina"], ["hipertrofia"], 1),
  x("Curl con mancuerna 21s", "biceps", ["biceps"], ["mancuernas"], ["hipertrofia", "resistencia"], 1, "7 bajas + 7 altas + 7 completas: util con 6 kg."),
  x("Chin-up isometrico a 90 grados", "biceps", ["biceps", "dorsal"], ["barra_dominadas"], ["calistenia", "isometrico"], 2),
  x("Curl de biceps en barra baja (bodyweight curl)", "biceps", ["biceps"], ["barra_baja"], ["calistenia", "hipertrofia"], 2),

  // ---------------- TRICEPS ----------------
  x("Press frances con barra Z", "triceps", ["triceps"], ["barra", "banco"], ["hipertrofia"], 1),
  x("Extension de triceps por encima de la cabeza con mancuerna", "triceps", ["triceps"], ["mancuernas"], ["hipertrofia"], 1),
  x("Patada de triceps", "triceps", ["triceps"], ["mancuernas"], ["hipertrofia", "unilateral"], 1),
  x("Extension de triceps en polea (cuerda)", "triceps", ["triceps"], ["polea"], ["hipertrofia"], 1),
  x("Extension por encima de la cabeza en polea", "triceps", ["triceps"], ["polea"], ["hipertrofia"], 1),
  x("Press cerrado con barra", "triceps", ["triceps", "pecho"], ["barra", "banco", "rack"], ["fuerza", "hipertrofia"], 2),
  x("Fondos en banco/escalon", "triceps", ["triceps"], ["escalon"], ["calistenia", "hipertrofia"], 1),
  x("Extension de triceps en barra (bodyweight skull crusher)", "triceps", ["triceps"], ["barra_baja"], ["calistenia", "hipertrofia"], 2),
  x("Extension de triceps en el suelo con mancuernas (skull crusher)", "triceps", ["triceps"], ["mancuernas"], ["hipertrofia"], 1),

  // ---------------- DOMINANTE DE RODILLA (cuadriceps) ----------------
  x("Sentadilla trasera con barra", "dominante_rodilla", ["cuadriceps", "gluteo", "aductores"], ["barra", "rack"], ["fuerza", "hipertrofia"], 2),
  x("Sentadilla frontal", "dominante_rodilla", ["cuadriceps", "gluteo", "abdomen"], ["barra", "rack"], ["fuerza", "hipertrofia"], 3),
  x("Sentadilla hack", "dominante_rodilla", ["cuadriceps", "gluteo"], ["maquina"], ["hipertrofia"], 1),
  x("Prensa de piernas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["maquina"], ["hipertrofia"], 1),
  x("Extension de cuadriceps", "dominante_rodilla", ["cuadriceps"], ["maquina"], ["hipertrofia"], 1),
  x("Sentadilla goblet", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas"], ["hipertrofia"], 1),
  x("Sentadilla goblet con tempo y pausa", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas"], ["hipertrofia"], 1, "3 s bajada + 2 s pausa: multiplica el estimulo con 6 kg."),
  x("Sentadilla bulgara", "dominante_rodilla", ["cuadriceps", "gluteo"], ["silla"], ["hipertrofia", "unilateral", "calistenia"], 2, "La reina de la pierna en casa."),
  x("Sentadilla bulgara en escalon", "dominante_rodilla", ["cuadriceps", "gluteo"], ["escalon"], ["hipertrofia", "unilateral", "calistenia"], 2),
  x("Sentadilla bulgara con mancuernas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas", "escalon"], ["hipertrofia", "unilateral"], 2),
  x("Sentadilla bulgara con barra o mancuernas pesadas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas", "banco"], ["fuerza", "hipertrofia", "unilateral"], 2),
  x("Zancada atras", "dominante_rodilla", ["cuadriceps", "gluteo"], ["peso_corporal"], ["hipertrofia", "unilateral", "calistenia"], 1),
  x("Zancada atras con deficit en escalon", "dominante_rodilla", ["cuadriceps", "gluteo"], ["escalon"], ["hipertrofia", "unilateral"], 2),
  x("Zancadas caminando con mancuernas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas"], ["hipertrofia", "unilateral"], 1),
  x("Step-up al escalon", "dominante_rodilla", ["cuadriceps", "gluteo"], ["escalon"], ["hipertrofia", "unilateral"], 1),
  x("Step-up con mancuernas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas", "escalon"], ["hipertrofia", "unilateral"], 1),
  x("Sentadilla pistol a caja/escalon", "dominante_rodilla", ["cuadriceps", "gluteo"], ["escalon"], ["calistenia", "unilateral", "fuerza"], 2),
  x("Sentadilla pistol", "dominante_rodilla", ["cuadriceps", "gluteo"], ["peso_corporal"], ["calistenia", "unilateral", "fuerza"], 3),
  x("Sentadilla del patinador (skater squat)", "dominante_rodilla", ["cuadriceps", "gluteo"], ["peso_corporal"], ["calistenia", "unilateral"], 2),
  x("Sentadilla sissy", "dominante_rodilla", ["cuadriceps"], ["peso_corporal"], ["calistenia", "hipertrofia"], 2, "Aislamiento de cuadriceps sin maquina."),
  x("Sentadilla con peso corporal", "dominante_rodilla", ["cuadriceps", "gluteo"], ["peso_corporal"], ["calistenia", "resistencia", "calentamiento"], 1),
  x("Sentadilla isometrica en pared", "dominante_rodilla", ["cuadriceps"], ["peso_corporal"], ["isometrico", "resistencia"], 1),
  x("Sentadilla 1 y 1/4 con mancuernas", "dominante_rodilla", ["cuadriceps", "gluteo"], ["mancuernas"], ["hipertrofia"], 2),
  x("Subida de escaleras con mancuernas", "dominante_rodilla", ["cuadriceps", "gluteo", "cardiovascular"], ["mancuernas", "escaleras"], ["hipertrofia", "resistencia"], 1),

  // ---------------- DOMINANTE DE CADERA (gluteo/isquios) ----------------
  x("Peso muerto convencional", "dominante_cadera", ["isquios", "gluteo", "lumbar", "trapecio"], ["barra", "disco"], ["fuerza"], 2),
  x("Peso muerto rumano con barra", "dominante_cadera", ["isquios", "gluteo", "lumbar"], ["barra"], ["fuerza", "hipertrofia"], 2),
  x("Peso muerto rumano con mancuernas", "dominante_cadera", ["isquios", "gluteo"], ["mancuernas"], ["hipertrofia"], 1),
  x("Peso muerto rumano a una pierna", "dominante_cadera", ["isquios", "gluteo"], ["mancuernas"], ["hipertrofia", "unilateral"], 2, "Con 6 kg en casa es mucho mas eficaz que a dos piernas."),
  x("Hip thrust con barra", "dominante_cadera", ["gluteo", "isquios"], ["barra", "banco"], ["fuerza", "hipertrofia"], 1),
  x("Hip thrust a una pierna en escalon/sofa", "dominante_cadera", ["gluteo", "isquios"], ["escalon"], ["hipertrofia", "unilateral", "calistenia"], 1),
  x("Puente de gluteo con mancuerna", "dominante_cadera", ["gluteo"], ["mancuernas"], ["hipertrofia"], 1),
  x("Curl femoral tumbado", "dominante_cadera", ["isquios"], ["maquina"], ["hipertrofia"], 1),
  x("Curl femoral sentado", "dominante_cadera", ["isquios"], ["maquina"], ["hipertrofia"], 1),
  x("Curl nordico (negativo)", "dominante_cadera", ["isquios"], ["peso_corporal"], ["calistenia", "fuerza"], 3, "Pies anclados bajo un mueble o sofa; bajada lenta."),
  x("Curl femoral deslizante (toalla en el suelo)", "dominante_cadera", ["isquios", "gluteo"], ["peso_corporal"], ["calistenia", "hipertrofia"], 1),
  x("Buenos dias con mancuerna", "dominante_cadera", ["isquios", "lumbar"], ["mancuernas"], ["hipertrofia"], 1),
  x("Swing con kettlebell", "dominante_cadera", ["gluteo", "isquios", "cardiovascular"], ["kettlebell"], ["anaerobico", "resistencia"], 1),
  x("Hiperextensiones", "dominante_cadera", ["lumbar", "gluteo", "isquios"], ["maquina"], ["hipertrofia"], 1),
  x("Patada de gluteo en polea", "dominante_cadera", ["gluteo"], ["polea"], ["hipertrofia", "unilateral"], 1),
  x("Abduccion de cadera en maquina", "dominante_cadera", ["gluteo_medio"], ["maquina"], ["hipertrofia"], 1),

  // ---------------- GEMELO ----------------
  x("Elevacion de talones de pie en escalon", "gemelo", ["gemelo"], ["escalon"], ["hipertrofia"], 1, "Rango completo + pausa de 2 s abajo."),
  x("Elevacion de talones a una pierna con mancuerna", "gemelo", ["gemelo"], ["mancuernas", "escalon"], ["hipertrofia", "unilateral"], 1),
  x("Elevacion de talones en maquina", "gemelo", ["gemelo"], ["maquina"], ["hipertrofia"], 1),
  x("Elevacion de talones sentado", "gemelo", ["soleo"], ["maquina"], ["hipertrofia"], 1),
  x("Gemelo en prensa", "gemelo", ["gemelo"], ["maquina"], ["hipertrofia"], 1),

  // ---------------- CORE ----------------
  x("Plancha", "core", ["abdomen"], ["peso_corporal"], ["isometrico", "resistencia"], 1),
  x("Plancha lateral", "core", ["oblicuos"], ["peso_corporal"], ["isometrico"], 1),
  x("Rueda abdominal", "core", ["abdomen"], ["maquina"], ["fuerza"], 2),
  x("Elevacion de piernas colgado", "core", ["abdomen", "flexores_cadera"], ["barra_dominadas"], ["calistenia", "hipertrofia"], 2),
  x("Elevacion de rodillas colgado", "core", ["abdomen"], ["barra_dominadas"], ["calistenia"], 1),
  x("Toes to bar", "core", ["abdomen", "dorsal"], ["barra_dominadas"], ["calistenia", "fuerza"], 3),
  x("L-sit en paralelas", "core", ["abdomen", "triceps"], ["paralelas"], ["calistenia", "isometrico"], 3),
  x("L-sit en el suelo (tuck)", "core", ["abdomen"], ["peso_corporal"], ["calistenia", "isometrico"], 2),
  x("Hollow body hold", "core", ["abdomen"], ["peso_corporal"], ["calistenia", "isometrico"], 1),
  x("Dead bug", "core", ["abdomen"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Pallof press", "core", ["oblicuos", "abdomen"], ["polea"], ["isometrico"], 1),
  x("Crunch en polea", "core", ["abdomen"], ["polea"], ["hipertrofia"], 1),
  x("Crunch con mancuerna", "core", ["abdomen"], ["mancuernas"], ["hipertrofia"], 1),
  x("Russian twist con mancuerna", "core", ["oblicuos"], ["mancuernas"], ["resistencia"], 1),
  x("Ab wheel con mancuernas (rollout)", "core", ["abdomen"], ["mancuernas"], ["fuerza"], 2),
  x("Dragon flag (negativo)", "core", ["abdomen"], ["banco"], ["calistenia", "fuerza"], 3),

  // ---------------- AGARRE / CARGAS ----------------
  x("Paseo del granjero", "agarre_carga", ["antebrazo", "trapecio", "abdomen"], ["mancuernas"], ["fuerza", "resistencia"], 1),
  x("Colgarse de la barra (dead hang)", "agarre_carga", ["antebrazo", "dorsal"], ["barra_dominadas"], ["isometrico", "movilidad"], 1, "Tambien descomprime la columna."),
  x("Curl de muneca con mancuerna", "agarre_carga", ["antebrazo"], ["mancuernas"], ["hipertrofia"], 1),
  x("Empuje de trineo", "agarre_carga", ["cuadriceps", "gluteo", "cardiovascular"], ["trineo"], ["anaerobico", "fuerza"], 1),

  // ---------------- PLIOMETRIA ----------------
  x("Salto al escalon (box jump)", "pliometria", ["cuadriceps", "gluteo", "gemelo"], ["escalon"], ["pliometria", "anaerobico"], 2),
  x("Sentadilla con salto", "pliometria", ["cuadriceps", "gluteo"], ["peso_corporal"], ["pliometria", "anaerobico"], 1),
  x("Zancadas con salto alternas", "pliometria", ["cuadriceps", "gluteo"], ["peso_corporal"], ["pliometria", "anaerobico", "unilateral"], 2),
  x("Saltos a la comba", "pliometria", ["gemelo", "cardiovascular"], ["cuerda_saltar"], ["pliometria", "aerobico", "anaerobico"], 1),
  x("Saltos laterales sobre linea", "pliometria", ["gemelo", "cuadriceps"], ["peso_corporal"], ["pliometria", "anaerobico"], 1),

  // ---------------- CARDIO AEROBICO (zona 2) ----------------
  x("Caminar rapido", "cardio_aerobico", ["cardiovascular"], ["peso_corporal"], ["aerobico"], 1, "Zona 2: puedes hablar en frases."),
  x("Carrera suave zona 2", "cardio_aerobico", ["cardiovascular"], ["peso_corporal"], ["aerobico"], 1),
  x("Rodaje en pista", "cardio_aerobico", ["cardiovascular"], ["pista"], ["aerobico"], 1),
  x("Bici estatica zona 2", "cardio_aerobico", ["cardiovascular"], ["bici_estatica"], ["aerobico"], 1),
  x("Cinta inclinada caminando", "cardio_aerobico", ["cardiovascular", "gluteo"], ["cinta"], ["aerobico"], 1),
  x("Eliptica", "cardio_aerobico", ["cardiovascular"], ["eliptica"], ["aerobico"], 1),
  x("Remo ergometro continuo", "cardio_aerobico", ["cardiovascular", "dorsal"], ["remo_ergometro"], ["aerobico"], 1),
  x("Subir y bajar escaleras a ritmo continuo", "cardio_aerobico", ["cardiovascular", "cuadriceps"], ["escaleras"], ["aerobico"], 1),
  x("Step continuo en escalon", "cardio_aerobico", ["cardiovascular"], ["escalon"], ["aerobico"], 1),
  x("Comba a ritmo suave", "cardio_aerobico", ["cardiovascular", "gemelo"], ["cuerda_saltar"], ["aerobico"], 1),

  // ---------------- CARDIO ANAEROBICO (HIIT/sprints) ----------------
  x("Sprints en llano", "cardio_anaerobico", ["cardiovascular", "isquios", "gluteo"], ["pista"], ["anaerobico"], 2),
  x("Sprints en cuesta", "cardio_anaerobico", ["cardiovascular", "gluteo", "cuadriceps"], ["cuesta"], ["anaerobico", "fuerza"], 2, "Menos impacto que en llano; muy buen estimulo de pierna."),
  x("Sprints en escaleras", "cardio_anaerobico", ["cardiovascular", "cuadriceps", "gluteo"], ["escaleras"], ["anaerobico"], 2),
  x("Intervalos en bici estatica (30/30)", "cardio_anaerobico", ["cardiovascular", "cuadriceps"], ["bici_estatica"], ["anaerobico"], 1),
  x("Intervalos en remo ergometro", "cardio_anaerobico", ["cardiovascular", "dorsal"], ["remo_ergometro"], ["anaerobico"], 2),
  x("Burpees", "cardio_anaerobico", ["cardiovascular", "pecho", "cuadriceps"], ["peso_corporal"], ["anaerobico", "calistenia"], 1),
  x("Mountain climbers", "cardio_anaerobico", ["cardiovascular", "abdomen"], ["peso_corporal"], ["anaerobico"], 1),
  x("Thrusters con mancuernas", "cardio_anaerobico", ["cuadriceps", "hombro_anterior", "cardiovascular"], ["mancuernas"], ["anaerobico"], 1),
  x("Cuerdas de batida", "cardio_anaerobico", ["hombro_anterior", "cardiovascular"], ["cuerdas_batida"], ["anaerobico"], 1),
  x("Comba doble salto (double unders)", "cardio_anaerobico", ["gemelo", "cardiovascular"], ["cuerda_saltar"], ["anaerobico"], 3),

  // ---------------- MOVILIDAD (calentamiento) ----------------
  x("Gato-camello", "movilidad", ["columna"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Rotaciones toracicas en cuadrupedia", "movilidad", ["columna_toracica"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Circulos de hombro y brazos", "movilidad", ["hombro"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Dislocaciones de hombro con toalla", "movilidad", ["hombro"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("World's greatest stretch", "movilidad", ["cadera", "columna_toracica", "isquios"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("90/90 de cadera", "movilidad", ["cadera"], ["peso_corporal"], ["movilidad"], 1),
  x("Balanceos de pierna", "movilidad", ["cadera"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Sentadilla profunda sostenida (deep squat hold)", "movilidad", ["cadera", "tobillo"], ["peso_corporal"], ["movilidad"], 1),
  x("Movilidad de tobillo rodilla a pared", "movilidad", ["tobillo"], ["peso_corporal"], ["movilidad", "calentamiento"], 1),
  x("Activacion de gluteo (puente + abduccion)", "movilidad", ["gluteo"], ["peso_corporal"], ["calentamiento"], 1),
  x("Rotaciones de muneca", "movilidad", ["muneca"], ["peso_corporal"], ["movilidad", "calentamiento"], 1, "Imprescindible antes de flexiones y calistenia."),

  // ---------------- ESTIRAMIENTOS (vuelta a la calma) ----------------
  x("Estiramiento de pectoral en marco de puerta", "estiramiento", ["pecho", "hombro_anterior"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de dorsal en barra", "estiramiento", ["dorsal"], ["barra_dominadas"], ["estiramiento"], 1),
  x("Estiramiento de triceps por encima de la cabeza", "estiramiento", ["triceps"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de biceps en pared", "estiramiento", ["biceps"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de cuadriceps de pie", "estiramiento", ["cuadriceps"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de flexor de cadera en zancada", "estiramiento", ["flexores_cadera"], ["peso_corporal"], ["estiramiento"], 1, "Clave si pasas muchas horas sentado."),
  x("Estiramiento de isquios tumbado", "estiramiento", ["isquios"], ["peso_corporal"], ["estiramiento"], 1),
  x("Figura 4 (piriforme)", "estiramiento", ["gluteo"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de gemelo en escalon", "estiramiento", ["gemelo"], ["escalon"], ["estiramiento"], 1),
  x("Postura del nino", "estiramiento", ["dorsal", "lumbar"], ["peso_corporal"], ["estiramiento"], 1),
  x("Cobra", "estiramiento", ["abdomen", "columna"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de aductores (mariposa)", "estiramiento", ["aductores"], ["peso_corporal"], ["estiramiento"], 1),
  x("Estiramiento de trapecio y cuello", "estiramiento", ["trapecio"], ["peso_corporal"], ["estiramiento"], 1),
];

function locationsFor(equipment: string[]): Location[] {
  let locs: Location[] = ["casa", "gym", "exterior"];
  for (const e of equipment) {
    const avail = EQUIPMENT_LOCATIONS[e] ?? ["gym"];
    locs = locs.filter((l) => avail.includes(l));
  }
  return locs;
}

export const EXERCISES: Exercise[] = RAW.map((r) => ({
  ...r,
  locations: locationsFor(r.equipment),
}));

// Progresiones de calistenia: de mas facil a mas dificil.
export const PROGRESSIONS: Record<string, string[]> = {
  flexion: [
    "Flexion inclinada (manos elevadas)",
    "Flexion",
    "Flexion con deficit (manos en escalones)",
    "Flexion declinada (pies en escalon)",
    "Flexion diamante",
    "Flexion arquero",
    "Flexion pseudo planche",
  ],
  dominada: [
    "Colgarse activo (scapular pull)",
    "Dominadas negativas",
    "Dominadas con salto asistido",
    "Dominadas supinas (chin-up)",
    "Dominadas prono",
    "Dominadas con pausa arriba",
    "Dominadas lastradas (mancuerna entre los pies)",
    "Dominadas arquero",
  ],
  pierna: [
    "Sentadilla con peso corporal",
    "Zancada atras",
    "Step-up al escalon",
    "Sentadilla bulgara",
    "Sentadilla pistol a caja/escalon",
    "Sentadilla del patinador (skater squat)",
    "Sentadilla pistol",
  ],
  hombro: [
    "Flexion pica",
    "Flexion pica con pies elevados",
    "Flexion en pino contra la pared (negativa)",
    "Flexion en pino contra la pared",
  ],
  core: [
    "Plancha",
    "Hollow body hold",
    "Elevacion de rodillas colgado",
    "Elevacion de piernas colgado",
    "L-sit en el suelo (tuck)",
    "Toes to bar",
  ],
  isquios: [
    "Curl femoral deslizante (toalla en el suelo)",
    "Peso muerto rumano a una pierna",
    "Curl nordico (negativo)",
  ],
};

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findExerciseByName(name: string): Exercise | null {
  const q = norm(name);
  if (!q) return null;
  const exact = EXERCISES.find((e) => norm(e.name) === q);
  if (exact) return exact;
  const words = q.split(" ").filter((w) => w.length > 2);
  let best: Exercise | null = null;
  let bestScore = 0;
  for (const e of EXERCISES) {
    const n = norm(e.name);
    const score = words.filter((w) => n.includes(w)).length;
    if (score > bestScore) {
      best = e;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

export type ExerciseFilter = {
  query?: string;
  pattern?: string;
  muscle?: string;
  location?: string;
  tag?: string;
  max_level?: number;
  exclude?: string[];
};

export function searchExercises(f: ExerciseFilter, limit = 25): Exercise[] {
  const q = f.query ? norm(f.query) : "";
  const exclude = new Set((f.exclude ?? []).map(norm));
  return EXERCISES.filter((e) => {
    if (exclude.has(norm(e.name))) return false;
    if (f.pattern && e.pattern !== f.pattern) return false;
    if (f.muscle && !e.muscles.some((m) => m.includes(norm(f.muscle!)))) return false;
    if (f.location && !e.locations.includes(f.location as Location)) return false;
    if (f.tag && !e.tags.includes(f.tag as Tag)) return false;
    if (f.max_level && e.level > f.max_level) return false;
    if (q && !norm(e.name).includes(q) && !e.muscles.some((m) => m.includes(q))) return false;
    return true;
  }).slice(0, limit);
}

// Alternativas: mismo patron, ordenadas por musculos en comun; opcionalmente
// filtradas por lugar. Si no hay del mismo patron, busca por musculo principal.
export function alternativesFor(
  name: string,
  location?: string,
  limit = 8
): { base: Exercise | null; alternatives: Exercise[] } {
  const base = findExerciseByName(name);
  if (!base) return { base: null, alternatives: [] };
  const overlap = (e: Exercise) => e.muscles.filter((m) => base.muscles.includes(m)).length;
  const okLoc = (e: Exercise) => !location || e.locations.includes(location as Location);

  let alts = EXERCISES.filter((e) => e.name !== base.name && e.pattern === base.pattern && okLoc(e));
  if (alts.length < 3) {
    const main = base.muscles[0];
    alts = alts.concat(
      EXERCISES.filter(
        (e) => e.name !== base.name && e.pattern !== base.pattern && e.muscles[0] === main && okLoc(e)
      )
    );
  }
  alts.sort((a, b) => overlap(b) - overlap(a) || a.level - b.level);
  return { base, alternatives: alts.slice(0, limit) };
}

export function progressionFor(name: string): { chain: string; steps: string[]; index: number } | null {
  const n = norm(name);
  for (const [chain, steps] of Object.entries(PROGRESSIONS)) {
    const idx = steps.findIndex((s) => norm(s) === n);
    if (idx >= 0) return { chain, steps, index: idx };
  }
  return null;
}

export const PATTERNS: Pattern[] = [
  "empuje_horizontal",
  "empuje_vertical",
  "traccion_vertical",
  "traccion_horizontal",
  "dominante_rodilla",
  "dominante_cadera",
  "gemelo",
  "biceps",
  "triceps",
  "hombro_aislamiento",
  "pecho_aislamiento",
  "core",
  "agarre_carga",
  "cardio_aerobico",
  "cardio_anaerobico",
  "pliometria",
  "movilidad",
  "estiramiento",
];
