import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { agrupar_trazabilidad, carpetas_trazabilidad, texto_sesion } from "../features/requisiciones/lib/req-trazabilidad";
import { margenes_como_la_osi, margenes_de_requisicion, ganancia_de_ecc } from "../features/requisiciones/lib/margenes-ecc";

describe("agrupar_trazabilidad", () => {
  it("agrupa ECC, presupuesto y OSI, y el cierre ignora la rechazada", () => {
    const data = agrupar_trazabilidad({
      reqs: [
        {
          id: 2,
          solicitante: "Ana",
          estatus_admin: "pendiente",
          id_osi: 10,
          justificacion: "Más horas",
          analisis: {
            extra: 40,
            cost_req: 140,
            cost_osi: 100,
            from_pool: 20,
            from_colchon: 10,
            from_gadmin: 10,
            perdida: 0,
            level: 0,
            escala: "salud",
            needs_approval: true,
          },
        },
        {
          id: 1,
          solicitante: "Luis",
          estatus_admin: "rechazada",
          id_osi: 10,
          justificacion: null,
          analisis: {
            extra: 5,
            cost_req: 15,
            cost_osi: 10,
            from_pool: 5,
            level: 2,
            escala: "salud",
          },
        },
      ],
      osis: [{ id: 10, nro: "3586", id_ecc: 7, id_presupuesto: null }],
      eccs: [{ id: 7, nro: "90", utilidad: 200, gadmin: 80, id_presupuesto: 4 }],
      presupuestos: [{ id: 4, nro: "120" }],
    });

    assert.equal(data.conteo[0], 1);
    assert.equal(data.conteo[2], 1);
    assert.equal(data.tarjetas.length, 1);
    const tarjeta = data.tarjetas[0];
    assert.equal(tarjeta.nro_ecc, "90");
    assert.equal(tarjeta.nro_presupuesto, "120");
    assert.equal(tarjeta.tiene_ultimo_nivel, true);
    assert.equal(tarjeta.nivel, 0);
    assert.equal(tarjeta.osis[0].nivel, 0);
    assert.equal(tarjeta.osis[0].reqs[0].cost_req, 140);
    assert.equal(tarjeta.osis[0].nro_osi, "3586");
    assert.equal(tarjeta.osis[0].reqs[0].id, 2);
    assert.equal(tarjeta.cierre.extra, 40);
    assert.equal(tarjeta.cierre.desde_utilidad, 20);
    assert.equal(tarjeta.cierre.perdida, 0);
    const por_req = carpetas_trazabilidad(data.tarjetas, "requisicion");
    assert.equal(por_req.length, 2);
    assert.equal(por_req[0].piezas[0].reqs.length, 1);
  });

  it("usa el monto de las líneas cuando el análisis del extra está en cero", () => {
    const data = agrupar_trazabilidad({
      reqs: [
        {
          id: 105,
          solicitante: "Francis",
          estatus_admin: "procesada",
          id_osi: 3409,
          justificacion: null,
          analisis: { extra: 0, cost_req: 0, cost_osi: 0, level: 3, escala: "salud" },
          monto_pedido: 102,
        },
      ],
      osis: [{ id: 3409, nro: "3409", id_ecc: 1231, id_presupuesto: 4, costo: 102, nivel_guardado: 3 }],
      eccs: [{ id: 1231, nro: "1231", utilidad: 65.15, gadmin: 262.5, total: 610.18, costos_directos: 217.15, id_presupuesto: 4, id_trato: 9 }],
      presupuestos: [{ id: 4, nro: "20913" }],
    });
    const req = data.tarjetas[0].osis[0].reqs[0];
    assert.equal(req.cost_req, 102);
    assert.equal(data.tarjetas[0].osis[0].costo, 102);
    assert.equal(data.tarjetas[0].osis[0].nivel, 3);
    assert.equal(carpetas_trazabilidad(data.tarjetas, "trato")[0].titulo, "Trato 9");
    assert.equal(data.tarjetas[0].osis[0].reqs[0].sesion, null);
  });

  it("un nivel vacío en la OSI no es N0, y la sesión se lee del número y la fecha", () => {
    const data = agrupar_trazabilidad({
      reqs: [
        {
          id: 180,
          solicitante: "Anyibel",
          estatus_admin: "procesada",
          id_osi: 20,
          justificacion: null,
          analisis: null,
          monto_pedido: 90,
          nro_sesion: 1,
          fecha_sesion: "2026-08-12",
        },
        {
          id: 181,
          solicitante: "Anyibel",
          estatus_admin: "procesada",
          id_osi: 20,
          justificacion: null,
          analisis: null,
          monto_pedido: 20,
        },
      ],
      osis: [{ id: 20, nro: "3436", id_ecc: 1361, id_presupuesto: 4, costo: 97, nivel_guardado: null }],
      eccs: [{ id: 1361, nro: "1361", utilidad: 75, gadmin: 300, total: 685, costos_directos: 236, id_presupuesto: 4, id_trato: 821 }],
      presupuestos: [{ id: 4, nro: "830" }],
    });
    const osi = data.tarjetas[0].osis[0];
    assert.equal(osi.nivel, 3);
    assert.equal(data.tarjetas[0].nivel, 3);
    assert.equal(osi.reqs.find((req) => req.id === 180)?.sesion, "Sesión 1 · 12/08/2026");
    assert.equal(osi.reqs.find((req) => req.id === 181)?.sesion, null);
    assert.equal(texto_sesion(null, null), null);
    assert.equal(carpetas_trazabilidad(data.tarjetas, "osi")[0].piezas[0].reqs.length, 2);
  });

  it("reparte utilidad, gasto admin e impuestos como la comparación de la OSI", () => {
    const osi = margenes_como_la_osi({
      is_st: false,
      horas_ecc: 7,
      horas_osi: 7,
      dias_ecc: 0,
      dias_osi: 0,
      directos_ecc: 236.34,
      directos_osi: 97,
      gadmin_ecc: 300,
      utilidad_ecc: 75.26,
      impuestos_ecc: 73.4,
    });
    assert.equal(osi.gadmin, 300);
    assert.equal(osi.utilidad, 30.89);
    assert.equal(osi.impuestos, 51.35);
    assert.equal(osi.total, 479.24);
    const pedido = margenes_de_requisicion(osi, 97, 97);
    assert.equal(pedido.total, osi.total);
    const mitad = margenes_de_requisicion(osi, 48.5, 97);
    assert.equal(mitad.directos, 48.5);
    assert.ok(mitad.utilidad < osi.utilidad);
    const gana = ganancia_de_ecc({
      directos_ecc: 236.34,
      directos_req: 97,
      utilidad_ecc: 75.26,
      utilidad_usada: 0,
      gadmin_usado: 0,
    });
    assert.equal(gana.directos, 139.34);
    assert.equal(gana.utilidad, 75.26);
    assert.equal(gana.gadmin, 0);
    assert.equal(gana.total, 214.6);
    const usada = ganancia_de_ecc({
      directos_ecc: 236.34,
      directos_req: 97,
      utilidad_ecc: 75.26,
      utilidad_usada: 20,
      gadmin_usado: 10,
    });
    assert.equal(usada.utilidad, 55.26);
    assert.equal(usada.gadmin, -10);
    assert.equal(usada.total, 184.6);
  });
});
