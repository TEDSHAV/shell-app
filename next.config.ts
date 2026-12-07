import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const NEGOCIOS_URL =
  process.env.NEGOCIOS_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_NEGOCIOS_URL ||
  "https://negocios.shadevenezuela.com.ve";

const CAPACITACION_URL =
  process.env.CAPACITACION_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_CAPACITACION_URL ||
  "https://capacitacion.shadevenezuela.com.ve";

const SERVICIOS_URL =
  process.env.SERVICIOS_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_SERVICIOS_URL ||
  "https://st.shadevenezuela.com.ve";

const CALIDAD_URL =
  process.env.CALIDAD_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_CALIDAD_URL ||
  "https://calidad.shadevenezuela.com.ve";

const RH_URL =
  process.env.RH_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_RH_URL ||
  "https://rh.shadevenezuela.com.ve";

const SST_URL =
  process.env.SST_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_SST_URL ||
  "https://sst.shadevenezuela.com.ve";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.172", "192.168.*.*", "localhost", "127.0.0.1"],
  output: "standalone",
  transpilePackages: ["@sha/osi-formato"],
  serverExternalPackages: ["nodemailer", "pngjs"],
  async redirects() {
    return [
      {
        source: "/dashboard/capacitacion/:path*",
        destination: "/capacitacion/dashboard/capacitacion/:path*",
        permanent: false,
      },
      {
        source: "/evaluacion/:path*",
        destination: `${CAPACITACION_URL}/evaluacion/:path*`,
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/negocios/_next/:path*",
        destination: `${NEGOCIOS_URL}/_next/:path*`,
      },
      {
        source: "/negocios/api/:path*",
        destination: `${NEGOCIOS_URL}/api/:path*`,
      },
      {
        source: "/capacitacion/_next/:path*",
        destination: `${CAPACITACION_URL}/_next/:path*`,
      },
      {
        source: "/capacitacion/api/:path*",
        destination: `${CAPACITACION_URL}/api/:path*`,
      },
      {
        source: "/servicios-tecnicos/_next/:path*",
        destination: `${SERVICIOS_URL}/_next/:path*`,
      },
      {
        source: "/servicios-tecnicos/api/:path*",
        destination: `${SERVICIOS_URL}/api/:path*`,
      },
      {
        source: "/calidad/_next/:path*",
        destination: `${CALIDAD_URL}/_next/:path*`,
      },
      {
        source: "/calidad/api/:path*",
        destination: `${CALIDAD_URL}/api/:path*`,
      },
      {
        source: "/recursos-humanos/_next/:path*",
        destination: `${RH_URL}/_next/:path*`,
      },
      {
        source: "/recursos-humanos/api/:path*",
        destination: `${RH_URL}/api/:path*`,
      },
      {
        source: "/sst/_next/:path*",
        destination: `${SST_URL}/_next/:path*`,
      },
      {
        source: "/sst/api/:path*",
        destination: `${SST_URL}/api/:path*`,
      },
    ];
  },
};

const sentry_org = process.env.SENTRY_ORG ?? "sha-de-venezuela";
const sentry_project = process.env.SENTRY_PROJECT ?? "shell-app";
const sentry_auth_token = process.env.SENTRY_AUTH_TOKEN;
const has_valid_sentry_token =
  sentry_auth_token && !sentry_auth_token.includes("...");

const should_upload_sourcemaps =
  has_valid_sentry_token &&
  process.env.SENTRY_UPLOAD_SOURCE_MAPS === "1";

export default withSentryConfig(nextConfig, {
  org: sentry_org,
  project: sentry_project,
  authToken: has_valid_sentry_token ? sentry_auth_token : undefined,
  widenClientFileUpload: true,
  tunnelRoute: process.env.NODE_ENV === "production" ? "/monitoring" : undefined,
  silent: !process.env.CI,
  sourcemaps: {
    disable: !should_upload_sourcemaps,
  },
});
