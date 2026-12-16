import ExcelJS from "exceljs";
import type { OsiMetricasPayload } from "../types";

export async function generarExcelReporteOsis(data: OsiMetricasPayload): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PRISMA · SHA";
  wb.created = new Date();

  // Hoja 1: Resumen Comparable
  const wsRes = wb.addWorksheet("Resumen Comparable");
  wsRes.columns = [
    { header: "Período", key: "label", width: 20 },
    { header: "OSIs Emitidas (Efec.)", key: "emitTot", width: 20 },
    { header: "CAP Emitidas (Efec.)", key: "capEmit", width: 20 },
    { header: "CAP Emitidas (Brutas)", key: "capEmitBrutas", width: 20 },
    { header: "ST Emitidas", key: "stEmit", width: 15 },
    { header: "OSIs Ejecutadas (Efec.)", key: "ejecTot", width: 22 },
    { header: "CAP Ejecutadas", key: "capEjec", width: 16 },
    { header: "ST Ejecutadas", key: "stEjec", width: 16 },
    { header: "Horas Dictadas CAP", key: "capHoras", width: 20 },
    { header: "Horas Sin Agrupar CAP", key: "capBrutas", width: 22 },
    { header: "Días Campo ST", key: "stCampo", width: 16 },
    { header: "Días Informe ST", key: "stInforme", width: 16 },
  ];
  wsRes.getRow(1).font = { bold: true };
  for (const p of data.periodos) {
    wsRes.addRow({
      label: p.label,
      emitTot: p.capEmitidasEfectivas + p.stEmitidas,
      capEmit: p.capEmitidasEfectivas,
      capEmitBrutas: p.capEmitidasBrutas,
      stEmit: p.stEmitidas,
      ejecTot: p.capEjecutadasEfectivas + p.stEjecutadas,
      capEjec: p.capEjecutadasEfectivas,
      stEjec: p.stEjecutadas,
      capHoras: p.capHorasDictadas,
      capBrutas: p.capHorasSinAgrupar,
      stCampo: p.stDiasCampo,
      stInforme: p.stDiasInforme,
    });
  }

  // Hoja 2: Capacitación por servicio
  const wsCap = wb.addWorksheet("Capacitación");
  wsCap.columns = [
    { header: "Período", key: "periodo", width: 18 },
    { header: "Curso / Servicio", key: "nombre", width: 40 },
    { header: "OSIs Efectivas", key: "efec", width: 16 },
    { header: "OSIs Brutas", key: "brutas", width: 14 },
    { header: "OSIs Agrupadas", key: "agrup", width: 16 },
    { header: "Horas Dictadas", key: "horas", width: 16 },
    { header: "Horas Sin Agrupar", key: "sinAgrupar", width: 18 },
  ];
  wsCap.getRow(1).font = { bold: true };
  for (const p of data.periodos) {
    for (const s of p.capServicios) {
      wsCap.addRow({
        periodo: p.label,
        nombre: s.nombre,
        efec: s.osisEfectivas,
        brutas: s.osisBrutas,
        agrup: s.osisAgrupadas,
        horas: s.horasDictadas,
        sinAgrupar: s.horasSinAgrupar,
      });
    }
  }

  // Hoja 3: Servicios Técnicos
  const wsSt = wb.addWorksheet("Servicios Técnicos");
  wsSt.columns = [
    { header: "Período", key: "periodo", width: 18 },
    { header: "Servicio Técnico", key: "nombre", width: 40 },
    { header: "OSIs", key: "osis", width: 12 },
    { header: "Días Campo", key: "campo", width: 14 },
    { header: "Días Informe", key: "informe", width: 14 },
  ];
  wsSt.getRow(1).font = { bold: true };
  for (const p of data.periodos) {
    for (const s of p.stServicios) {
      wsSt.addRow({
        periodo: p.label,
        nombre: s.nombre,
        osis: s.osis,
        campo: s.diasCampo,
        informe: s.diasInforme,
      });
    }
  }

  // Hoja 4: Empresas
  const wsEmp = wb.addWorksheet("Empresas");
  wsEmp.columns = [
    { header: "Empresa", key: "nombre", width: 36 },
    { header: "Ejecutivo", key: "ejecutivo", width: 24 },
    { header: "OSIs CAP", key: "cap", width: 12 },
    { header: "OSIs ST", key: "st", width: 12 },
    { header: "Total OSIs", key: "tot", width: 14 },
  ];
  wsEmp.getRow(1).font = { bold: true };
  for (const e of data.empresas) {
    wsEmp.addRow({
      nombre: e.nombre,
      ejecutivo: e.ejecutivo,
      cap: e.capTotal,
      st: e.stTotal,
      tot: e.total,
    });
  }

  // Hoja 5: Detalle Cursos Abiertos
  const wsCa = wb.addWorksheet("Detalle Cursos Abiertos");
  wsCa.columns = [
    { header: "Período", key: "periodo", width: 18 },
    { header: "Servicio", key: "servicio", width: 34 },
    { header: "Grupo", key: "grupo", width: 36 },
    { header: "Nivel Regla", key: "nivel", width: 12 },
    { header: "Nro OSI", key: "nro", width: 14 },
    { header: "Empresa", key: "empresa", width: 30 },
    { header: "Modalidad", key: "modalidad", width: 14 },
    { header: "Rol", key: "rol", width: 12 },
    { header: "Horas OSI", key: "horas", width: 12 },
  ];
  wsCa.getRow(1).font = { bold: true };
  for (const p of data.periodos) {
    for (const s of p.capServicios) {
      for (const ca of s.cursosAbiertos) {
        for (const m of ca.osis) {
          wsCa.addRow({
            periodo: p.label,
            servicio: s.nombre,
            grupo: ca.titulo,
            nivel: `Nivel ${ca.nivel}`,
            nro: m.nro_osi,
            empresa: m.empresa,
            modalidad: m.modalidad,
            rol: m.rol,
            horas: m.horas,
          });
        }
      }
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
