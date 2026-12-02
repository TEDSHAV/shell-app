import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { agrupar_trazabilidad } from "../features/requisiciones/lib/req-trazabilidad";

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
    assert.equal(tarjeta.osis[0].nro_osi, "3586");
    assert.equal(tarjeta.osis[0].reqs[0].id, 2);
    assert.equal(tarjeta.cierre.extra, 40);
    assert.equal(tarjeta.cierre.desde_utilidad, 20);
    assert.equal(tarjeta.cierre.perdida, 0);
  });
});
