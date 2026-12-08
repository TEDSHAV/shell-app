import { people_on_tarea, unique_people } from "./people";
import { PLAN_KANBAN_COLUMNS, kanban_column_of_tarea } from "./plan-kanban";
import { is_tarea_done } from "./task-progress";
import type { PlanObjetivoCover, PlanParticipante, PlanTarea } from "./types";

export function tarea_de_asignado(tarea: PlanTarea, ids: number[]): boolean {
  if (ids.length === 0) return true;
  const people = people_on_tarea(tarea);
  if (people.length === 0) return ids.includes(0);
  return people.some((person) => ids.includes(person.usuario_id));
}

export function personas_del_mes(
  objetivos: PlanObjetivoCover[],
  sueltas: PlanTarea[],
): PlanParticipante[] {
  return unique_people([
    ...objetivos.flatMap((item) => item.responsables),
    ...objetivos.flatMap((item) => item.tareas).flatMap(people_on_tarea),
    ...sueltas.flatMap(people_on_tarea),
  ]).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function objetivos_de_personas(
  objetivos: PlanObjetivoCover[],
  ids: number[],
): PlanObjetivoCover[] {
  if (ids.length === 0) return objetivos;
  const personas = new Set(ids.filter((id) => id > 0));
  const sin_asignar = ids.includes(0);
  return objetivos.filter((item) => {
    if (item.responsables.length === 0) return sin_asignar;
    return item.responsables.some((person) => personas.has(person.usuario_id));
  });
}

export function reubicar_tareas(
  objetivos: PlanObjetivoCover[],
  sueltas: PlanTarea[],
  puestos: Record<number, number | null>,
): { objetivos: PlanObjetivoCover[]; sueltas: PlanTarea[] } {
  const ids = Object.keys(puestos);
  if (ids.length === 0) return { objetivos, sueltas };
  const moved = new Map<number, PlanTarea>();
  const next_objetivos = objetivos.map((item) => ({
    ...item,
    tareas: item.tareas.filter((tarea) => {
      if (!(tarea.id in puestos)) return true;
      moved.set(tarea.id, { ...tarea, objetivo_id: puestos[tarea.id] ?? null });
      return false;
    }),
  }));
  const next_sueltas = sueltas.filter((tarea) => {
    if (!(tarea.id in puestos)) return true;
    moved.set(tarea.id, { ...tarea, objetivo_id: puestos[tarea.id] ?? null });
    return false;
  });
  for (const [id, tarea] of moved) {
    const destino = puestos[id];
    if (destino == null) {
      next_sueltas.unshift(tarea);
      continue;
    }
    const objetivo = next_objetivos.find((item) => item.id === destino);
    objetivo?.tareas.unshift(tarea);
  }
  return { objetivos: next_objetivos, sueltas: next_sueltas };
}

export function filtrar_tareas(tareas: PlanTarea[], ids: number[]): PlanTarea[] {
  return tareas.filter((tarea) => tarea_de_asignado(tarea, ids));
}

export type MesColumna = {
  key: string;
  title: string;
  numero: number | null;
  tone: "objetivo" | "plus" | "todo" | "progress" | "done";
  cumplido: boolean;
  objetivo_id: number | null;
  avance: number | null;
  tareas: PlanTarea[];
};

export function columnas_objetivo(
  objetivos: PlanObjetivoCover[],
  ids: number[],
  start: number,
  size: number,
): MesColumna[] {
  return objetivos.slice(start, start + size).map((item) => ({
    key: `obj-${item.id}`,
    title: item.titulo,
    numero: item.orden,
    tone: "objetivo",
    cumplido: item.avance >= 100,
    objetivo_id: item.id,
    avance: item.avance,
    tareas: filtrar_tareas(item.tareas, ids),
  }));
}

export function columna_plus(sueltas: PlanTarea[], ids: number[]): MesColumna {
  return {
    key: "plus",
    title: "Plus",
    numero: null,
    tone: "plus",
    cumplido: false,
    objetivo_id: null,
    avance: null,
    tareas: filtrar_tareas(sueltas, ids),
  };
}

export function columnas_estado(
  objetivos: PlanObjetivoCover[],
  sueltas: PlanTarea[],
  ids: number[],
): MesColumna[] {
  const all = filtrar_tareas(
    [...objetivos.flatMap((item) => item.tareas), ...sueltas],
    ids,
  );
  return PLAN_KANBAN_COLUMNS.map((column) => ({
    key: column.id,
    title: column.label,
    numero: null,
    tone: column.id,
    cumplido: false,
    objetivo_id: null,
    avance: null,
    tareas: all.filter((tarea) => kanban_column_of_tarea(tarea) === column.id),
  }));
}

function clave_fecha(tarea: PlanTarea): string {
  return (tarea.fecha_fin || tarea.fecha_inicio || "9999-99-99").slice(0, 10);
}

export function partir_carril(tareas: PlanTarea[]): {
  pendientes: PlanTarea[];
  hechas: PlanTarea[];
} {
  const pendientes: PlanTarea[] = [];
  const hechas: PlanTarea[] = [];
  for (const tarea of tareas) {
    (is_tarea_done(tarea) ? hechas : pendientes).push(tarea);
  }
  const por_fecha = (a: PlanTarea, b: PlanTarea) =>
    clave_fecha(a).localeCompare(clave_fecha(b));
  pendientes.sort(por_fecha);
  hechas.sort(por_fecha);
  return { pendientes, hechas };
}

export function dia_de_tarea(tarea: PlanTarea, mes: string): string | null {
  const raw = (tarea.fecha_fin || tarea.fecha_inicio || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !raw.startsWith(`${mes}-`)) return null;
  return raw;
}

export function celdas_del_mes(mes: string): Array<string | null> {
  const [year, month] = mes.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let index = 0; index < offset; index += 1) cells.push(null);
  for (let day = 1; day <= last; day += 1) {
    cells.push(`${mes}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Inicios de cada página. La última se alinea al final si no cierra en tres. */
export function inicios_de_pagina(total: number, size: number): number[] {
  const page = Math.max(1, size);
  if (total <= page) return [0];
  const starts: number[] = [];
  for (let cursor = 0; cursor + page < total; cursor += page) {
    starts.push(cursor);
  }
  const last = total - page;
  if (starts[starts.length - 1] !== last) starts.push(last);
  return starts;
}

export function inicio_vecino(
  total: number,
  size: number,
  start: number,
  direction: 1 | -1,
): number {
  const starts = inicios_de_pagina(total, size);
  let index = 0;
  for (let cursor = 1; cursor < starts.length; cursor += 1) {
    if (Math.abs(starts[cursor] - start) < Math.abs(starts[index] - start)) {
      index = cursor;
    }
  }
  const next = index + direction;
  if (next < 0 || next >= starts.length) return starts[index] ?? 0;
  return starts[next] ?? 0;
}

export function etiqueta_fecha(tarea: PlanTarea): string {
  return (
    tarea.fecha_fin?.slice(0, 10) ||
    tarea.fecha_inicio?.slice(0, 10) ||
    tarea.trimestre ||
    "Sin fecha"
  );
}
