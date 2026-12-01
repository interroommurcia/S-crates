"use client";

import { useEffect, useRef, useState } from "react";

// Paleta de series validada para fondo oscuro (banda de luminosidad, croma,
// separacion CVD >= 8 y contraste >= 3:1 sobre neutral-900).
// Ingresos/gastos/impuestos ya no son verde/rosa brillantes: ese par daba
// delta-E 4.6 en deuteranopia, indistinguible para daltonismo rojo-verde.
export const SERIES = {
  income: "#0d9488",
  expense: "#e11d48",
  tax: "#d97706",
  net: "#e5e5e5",
} as const;

// Superficie sobre la que se dibujan los graficos (bg-neutral-900): se usa
// para los anillos de 2px de los marcadores y los huecos entre marcas.
export const SURFACE = "#171717";
export const GRID = "#262626";
export const AXIS = "#525252";
export const INK = "#a3a3a3";
export const INK_DIM = "#737373";

export const CHART_FONT = 11;

// Dominio "redondo": pasos de 1/2/5 x 10^n para que los ticks sean
// 0 / 1.000 / 2.000 en vez de 0 / 1.025 / 2.050.
export function niceScale(rawMin: number, rawMax: number, count = 6) {
  const lo = Math.min(0, rawMin);
  const hi = Math.max(rawMax, lo + 1);
  const raw = (hi - lo) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  return { min, max, step, ticks };
}

export function fmtTick(v: number, withUnit = false) {
  const a = Math.abs(v);
  const s =
    a >= 1000
      ? `${(v / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })}k`
      : `${Math.round(v)}`;
  return withUnit ? `${s} €` : s;
}

// Barra con solo el extremo de dato redondeado; el que apoya en la base
// queda recto (una barra con las cuatro esquinas redondeadas "flota").
export function barPath(x: number, w: number, yVal: number, yBase: number, r = 3) {
  const up = yVal <= yBase;
  const h = Math.abs(yBase - yVal);
  const rr = Math.min(r, w / 2, h);
  if (h <= 0.5) return `M${x} ${yBase}h${w}`;
  return up
    ? `M${x} ${yBase}V${yVal + rr}a${rr} ${rr} 0 0 1 ${rr} ${-rr}h${w - 2 * rr}a${rr} ${rr} 0 0 1 ${rr} ${rr}V${yBase}Z`
    : `M${x} ${yBase}V${yVal - rr}a${rr} ${rr} 0 0 0 ${rr} ${rr}h${w - 2 * rr}a${rr} ${rr} 0 0 0 ${rr} ${-rr}V${yBase}Z`;
}

// Etiqueta de mes; muestra el año en el primer punto y en cada cambio de año
// (con 12 meses o en vista acumulada salian dos "ene" identicos).
export function monthTick(months: string[], i: number) {
  const d = new Date(`${months[i]}-01T00:00:00Z`);
  const label = d.toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
  const year = months[i].slice(0, 4);
  const showYear = i === 0 || months[i - 1].slice(0, 4) !== year;
  return showYear ? `${label} ${year.slice(2)}` : label;
}

export function monthName(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
  });
}

// Ancho real en px del contenedor: el viewBox se dibuja 1:1 con los pixeles
// de pantalla, asi las fuentes no se escalan a 7px en movil y las posiciones
// del tooltip en px coinciden con las barras.
export function useChartWidth(min = 300) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWidth(Math.max(min, Math.round(el.clientWidth)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return { ref, width };
}
