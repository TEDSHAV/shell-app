import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function TedInformeRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const mes = Array.isArray(params.mes) ? params.mes[0] : params.mes;
  redirect(
    mes
      ? `/ted/planificacion/cierre?mes=${encodeURIComponent(mes)}`
      : "/ted/planificacion/cierre",
  );
}
