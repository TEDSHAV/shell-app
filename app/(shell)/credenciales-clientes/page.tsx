import CredencialesClient from "./CredencialesClient";

export const metadata = {
  title: "Credenciales de Clientes | PRISMA",
};

export default function CredencialesClientesPage() {
  const rawBaseUrl =
    process.env.NEXT_PUBLIC_CAPACITACION_URL?.trim() ||
    "https://capacitacion.shadevenezuela.com.ve";
  const capacitacionBaseUrl = rawBaseUrl.replace(/\/+$/, "");

  return <CredencialesClient capacitacionBaseUrl={capacitacionBaseUrl} />;
}
