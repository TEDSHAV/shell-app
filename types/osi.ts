export type OSIDateFilterType = "planificada" | "reagendada" | "ejecutada";

export interface OSIListFilters {
  nroOsi?: string;
  companyName?: string;
  ciudad?: string;
  ejecutivo?: string;
  dateFilterType?: OSIDateFilterType;
  dateFrom?: string;
  dateTo?: string;
  executionDateFrom?: string;
  executionDateTo?: string;
  issueDateFrom?: string;
  issueDateTo?: string;
  status?: string;
  tipoServicio?: "capacitacion" | "servicios_tecnicos";
}

export interface OSIStatusOption {
  id: number;
  nombre_estado: string;
  color_hex: string | null;
  orden: number | null;
  es_estado_final: boolean | null;
}

export interface OsiNota {
  id: number;
  osiId: number;
  nota: string;
  createdAt: string;
  autorNombre: string | null;
}

export interface OSIListItem {
  id_osi: number | null;
  nro_osi: string | null;
  nombre_empresa: string | null;
  servicio: string | null;
  tipo_servicio: string | null;
  ciudad_ejecucion: string | null;
  ejecutivo_negocios: string | null;
  fecha_inicio_real: string | null;
  fecha_fin_real: string | null;
  fecha_emision?: string | null;
  /** Planned date range from osi_sesion.fecha (falls back to fecha_inicio_real/fecha_fin_real). */
  fecha_planificada_inicio?: string | null;
  fecha_planificada_fin?: string | null;
  /** Rescheduled date range across sessions (if any session has a confirmed rescheduled date). */
  fecha_reagendada_inicio?: string | null;
  fecha_reagendada_fin?: string | null;
  /** True when at least one session is rescheduled without a confirmed date yet ("Por confirmar"). */
  reagendada_por_confirmar?: boolean;
  /** Executed date range across sessions (if at least one session has fecha_ejecutada). */
  fecha_ejecutada_inicio?: string | null;
  fecha_ejecutada_fin?: string | null;
  /** Count of sessions with an executed date recorded. */
  sesiones_ejecutadas_count?: number;
  participantes: number | null;
  id_estatus: number | null;
  status_name: string;
  status_color: string;
  oculto_para_cliente: boolean;
  sesiones_ejecucion: number | null;
  total_sesiones: number | null;
  // Notes and observations from capacitacion_osi_notas
  notas?: OsiNota[];
  // Tracking / Envio info from capacitacion_proceso_steps (sobre_enviado_zoom)
  nro_guia_zoom?: string | null;
  guias_envio?: OsiGuiaEnvio[];
  // Comentarios vinculados a la OSI (comentario_entidad_vinculos)
  comentarios_count?: number;
  /** Certificados listos (activos, sin anular) con el N° de la OSI. */
  certificados_count?: number;
}

export interface OsiGuiaEnvio {
  nro_sesion: number;
  guia: string;
  fecha?: string | null;
}

export interface OSIListResult {
  osis: OSIListItem[];
  totalCount: number;
  error?: string;
}

export interface OSIListFilterOptions {
  companies: { id_empresa: number; nombre_empresa: string }[];
  ejecutivos: string[];
  cityOptions: { id: number; nombre_ciudad: string }[];
  statuses: OSIStatusOption[];
  accessFilter: OSIAccessFilter;
}

/** Mirrors OSIAccessFilter from actions/osi.ts to avoid a circular import. */
export type OSIAccessFilter = "all" | "capacitacion" | "servicios_tecnicos" | "other" | "none";

export interface OSISession {
  id: number;
  id_osi: number;
  nro_sesion: number;
  fecha: string;
  hora_inicio: string | null;
  hora_fin: string | null;
  fecha_ejecutada: string | null;
  hora_ejecutada: string | null;
  /** Última fecha a la que se movió la sesión. Si existe, es la fecha de la sesión. */
  fecha_reagendada?: string | null;
  hora_reagendada?: string | null;
  reagenda_count?: number | null;
  ejecutada_en_fecha_planificada: boolean | null;
  id_estatus: number | null;
  /** Salón de ejecución (Capacitación, estandarizado con cat_salones). */
  salon?: string | null;
  status_name?: string;
  status_color?: string;
}

/** conf_estatus id for session/OSI "Ejecutada". */
export const OSI_STATUS_EJECUTADO_ID = 12;

export type SessionExecutionPayload = {
  fecha_ejecutada: string;
  hora_ejecutada: string;
  ejecutada_en_fecha_planificada: boolean;
};

export interface OSISessionsFinalCheck {
  allFinal: boolean;
  totalSessions: number;
  finalCount: number;
}
