import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { agrupar_trazabilidad, carpetas_trazabilidad } from "../features/requisiciones/lib/req-trazabilidad";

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
  });
});
