import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  user_can_reveal_osi_costs,
  type OsiCostVisibilityConfigRow,
  type OsiCostVisibilityUserContext,
} from "../packages/osi-formato/src/osi-cost-visibility";

const cap: OsiCostVisibilityConfigRow = {
  formato: "capacitacion",
  allowed_role_slugs: [
    "scapacitacion:analista",
    "sadministracion:gestor",
    "sgestion:gestor_financiero",
  ],
  allowed_departamento_ids: [],
  allowed_user_ids: [9],
  denied_user_ids: [4],
  default_public_cost_mask: {},
  default_hide_monetary: false,
  default_st_garantia_dias: 15,
};

function ctx(
  partial: Partial<OsiCostVisibilityUserContext>,
): OsiCostVisibilityUserContext {
  return {
    role: null,
    departamento_id: null,
    ...partial,
  };
}

describe("user_can_reveal_osi_costs", () => {
  it("el analista de otra app no ve los costos", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_roles: { st: "analista" }, usuario_id: 3 }),
      ),
      false,
    );
  });

  it("el analista de capacitacion si ve los costos", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_roles: { scapacitacion: "analista" }, usuario_id: 3 }),
      ),
      true,
    );
  });

  it("gestor no hereda gestor financiero", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_roles: { sgestion: "gestor_clientes" }, usuario_id: 3 }),
      ),
      false,
    );
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_roles: { sgestion: "gestor_financiero" }, usuario_id: 3 }),
      ),
      true,
    );
  });

  it("el usuario denegado no ve aunque su rol este permitido", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({
          app_roles: { scapacitacion: "analista" },
          usuario_id: 4,
        }),
      ),
      false,
    );
  });

  it("el usuario permitido ve sin tener el rol", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_roles: { st: "analista" }, usuario_id: 9 }),
      ),
      true,
    );
  });

  it("el nombre del rol solo vale en la app que abre la OSI", () => {
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_slug: "sgestion", role: "Gestor financiero", usuario_id: 3 }),
      ),
      true,
    );
    assert.equal(
      user_can_reveal_osi_costs(
        "capacitacion",
        cap,
        ctx({ app_slug: "st", role: "Analista", usuario_id: 3 }),
      ),
      false,
    );
  });
});
