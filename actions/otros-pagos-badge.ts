"use server";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;

/**
 * Indica si en el mes actual (Caracas) toca pagar algún concepto de Otros pagos
 * (mensual, trimestral o anual que venza este mes sin pago registrado, o un lote
 * de otros pagos abierto / en revisión / aprobado).
 */
export const hayOtrosPagosPendientesMes = cache(async (): Promise<boolean> => {
  try {
    const supabase = await createClient();
    const hoy = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Caracas",
    }).format(new Date());
    const ym = hoy.slice(0, 7);
    const mes = Number(hoy.slice(5, 7));
    const periodo_mes = `${ym}-01`;

    const [{ data: reglas }, { data: momentos }, { data: pagados }, { data: lotes }] =
      await Promise.all([
        supabase
          .from("apu_nomina_conceptos")
          .select("id_catalogo_costo,id_momento_pago,mes_pago")
          .not("id_momento_pago", "is", null),
        supabase
          .from("conf_clasificadores")
          .select("id,definicion")
          .eq("tabla_referencia", "apu_nomina_conceptos")
          .eq("atributo", "momento_pago"),
        supabase
          .from("apu_pago_concepto")
          .select("id_catalogo_costo")
          .eq("periodo_mes", periodo_mes),
        supabase
          .from("apu_otro_pago_lote")
          .select("id,conf_estatus(definicion)")
          .eq("periodo_mes", periodo_mes),
      ]);

    // 1) Si hay algún lote de otros pagos activo (abierto, en revisión o aprobado) este mes
    const hay_lote_pendiente = ((lotes ?? []) as Row[]).some((l) => {
      const est = (l.conf_estatus as { definicion?: string } | null)?.definicion
        ?.trim()
        .toLowerCase();
      return est === "abierto" || est === "en_revision" || est === "aprobado";
    });
    if (hay_lote_pendiente) return true;

    // 2) Si hay algún concepto que toca pagar este mes y aún no tiene registro en apu_pago_concepto
    const def_de = new Map<number, string>(
      ((momentos ?? []) as Row[]).map((m) => [
        Number(m.id),
        String(m.definicion ?? "").trim().toLowerCase(),
      ]),
    );
    const pagados_set = new Set<number>(
      ((pagados ?? []) as Row[]).map((p) => Number(p.id_catalogo_costo)),
    );

    const revisados = new Set<number>();
    for (const r of (reglas ?? []) as Row[]) {
      const id_cat = Number(r.id_catalogo_costo);
      if (!id_cat || revisados.has(id_cat)) continue;
      revisados.add(id_cat);
      if (pagados_set.has(id_cat)) continue;

      const def = def_de.get(Number(r.id_momento_pago)) ?? "";
      const mes_pago = r.mes_pago != null ? Number(r.mes_pago) : null;

      if (def === "mensual") return true;
      if (def === "trimestral" && mes % 3 === 0) return true;
      if (def === "anual" && (mes_pago ?? 12) === mes) return true;
    }

    return false;
  } catch {
    return false;
  }
});
