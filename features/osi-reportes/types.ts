export type PeriodicidadReporte = "semanal" | "mensual" | "trimestral" | "anual";

export type AlcanceReporte = "all" | "cap" | "st";

export type SemaforoKey =
  | "Ejecutado"
  | "En Proceso"
  | "Pendiente"
  | "Reagendado"
  | "No Ejecutada";

export type SemaforoCounts = Record<SemaforoKey, number>;

export type NivelAgrupacion = 1 | 2 | 3 | 4;

export interface OsiRawRow {
  id_osi: number;
  nro_osi: string;
  id_estatus: number | null;
  tipo_servicio: string | null;
  id_servicio: number | null;
  servicio: string | null;
  fecha_emision: string | null;
  fecha_inicio_real: string | null;
  fecha_fin_real: string | null;
  horas_academicas_ejecucion: number | null;
  horas_academicas_solped: number | null;
  horas_ecc: number | null;
  modalidad: string | null;
  costo_honorarios_instructor: number | null;
  id_sede: number | null;
  sede: string | null;
  id_estado: number | null;
  cliente_rif: string | null;
  direccion_ejecucion: string | null;
  nombre_empresa: string | null;
  ejecutivo_negocios: string | null;
  cantidad_dias_campo: number | null;
  cantidad_dias_informe: number | null;
  impacto_ecc_pendiente: boolean | null;
  impacto_ecc_delta: number | null;
  fecha_firma_calidad: string | null;
  fecha_firma_administracion: string | null;
  fecha_firma_direccion: string | null;
  id_curso_abierto: number | null;
}

export interface OsiSesionRaw {
  id: number;
  id_osi: number;
  nro_sesion: number | null;
  fecha: string | null;
  fecha_ejecutada: string | null;
  no_se_dio: boolean | null;
}

export interface CapacitacionAjusteRaw {
  osi_id: number;
  osi_referencia_id: number | null;
  emitido_en_otra_osi: boolean | null;
  fecha_ejecucion: string | null;
}

export interface OsiMiembroCursoAbierto {
  id_osi: number;
  nro_osi: string;
  empresa: string;
  fecha: string;
  estatus: SemaforoKey;
  modalidad: string;
  horas: number;
  rol: "Titular" | "Agrupada";
  nivel: NivelAgrupacion;
}

export interface CapServicioBucketRow {
  id: string;
  id_servicio: number | null;
  nombre: string;
  osisEfectivas: number;
  osisBrutas: number;
  osisAgrupadas: number;
  horasDictadas: number;
  horasSinAgrupar: number;
  cursosAbiertos: Array<{
    key: string;
    titulo: string;
    nivel: NivelAgrupacion;
    horasReales: number;
    horasBrutas: number;
    osis: OsiMiembroCursoAbierto[];
  }>;
}

export interface StServicioBucketRow {
  id_servicio: number | null;
  nombre: string;
  osis: number;
  ejecutadas: number;
  diasCampo: number;
  diasInforme: number;
}

export interface PeriodoBucketResumen {
  key: string;
  label: string;
  short: string;
  capEmitidasEfectivas: number;
  capEmitidasBrutas: number;
  capEjecutadasEfectivas: number;
  capEjecutadasBrutas: number;
  capHorasDictadas: number;
  capHorasSinAgrupar: number;
  stEmitidas: number;
  stEjecutadas: number;
  stDiasCampo: number;
  stDiasInforme: number;
  capSem: SemaforoCounts;
  stSem: SemaforoCounts;
  capServicios: CapServicioBucketRow[];
  stServicios: StServicioBucketRow[];
}

export interface EmpresaPeriodoRow {
  nombre: string;
  ejecutivo: string;
  capPorPeriodo: number[];
  stPorPeriodo: number[];
  capTotal: number;
  stTotal: number;
  total: number;
}

export interface OsiMetricasPayload {
  desde: string;
  hasta: string;
  periodicidad: PeriodicidadReporte;
  periodos: PeriodoBucketResumen[];
  empresas: EmpresaPeriodoRow[];
  filtrosDisponibles: {
    empresas: string[];
    ejecutivos: string[];
  };
  pendientesTotal: number;
}

export type CategoriaPendiente =
  | "pen"
  | "vencida"
  | "firma"
  | "ecc"
  | "sin_tipo";

export interface PendienteControlItem {
  id_osi: number;
  nro_osi: string;
  tipo: "CAP" | "ST" | "SIN TIPO";
  servicio: string;
  empresa: string;
  ejecutivo: string;
  categoria: CategoriaPendiente;
  alerta: string;
  fecha: string | null;
}

export interface PendientesControlPayload {
  conteo: Record<CategoriaPendiente, number>;
  items: PendienteControlItem[];
}

export interface OsiReportFiltersInput {
  desde?: string; // YYYY-MM-DD
  hasta?: string; // YYYY-MM-DD
  periodicidad?: PeriodicidadReporte;
  empresa?: string;
  ejecutivo?: string;
  busqueda?: string;
}
