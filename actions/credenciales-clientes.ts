"use server";

import {
  createClient,
  createAdminClient,
  peek_dev_db_target,
} from "@/lib/supabase/server";
import { resolve_supabase_env } from "@/lib/supabase/dev-db";
import { canManageClientesCuentas } from "@/actions/apps";
import { revalidatePath } from "next/cache";
import {
  decryptPortalPassword,
  encryptPortalPassword,
  generatePortalQrToken,
  hashScryptPassword,
} from "@/lib/portal-password-crypto";
import type {
  ClienteCredential,
  ClienteCredentialDirectoryRow,
  ClienteCompanyOption,
  EmpresaLogo,
  City,
  Sede,
} from "@/types/credenciales-clientes";

// ─── Auth & Vault Helpers ───

async function requireClientesCuentasManager(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const allowed = await canManageClientesCuentas();
  if (!allowed) {
    return {
      ok: false,
      error: "No autorizado para gestionar credenciales de clientes",
    };
  }
  return { ok: true };
}

async function getEncryptionSecret(): Promise<string> {
  const target = await peek_dev_db_target();
  return resolve_supabase_env(target).serviceRoleKey;
}

function mapSafeCredential(row: Record<string, unknown>): ClienteCredential {
  return {
    id: row.id as number,
    empresa_id: row.empresa_id as number,
    username: row.username as string,
    display_name: (row.display_name as string | null) ?? null,
    is_active: row.is_active !== false,
    created_at: (row.created_at as string | null) ?? null,
    updated_at: (row.updated_at as string | null) ?? null,
    id_ciudad: (row.id_ciudad as number | null) ?? null,
    id_sede: (row.id_sede as number[] | null) ?? null,
    qr_token: (row.qr_token as string | null) ?? null,
    has_saved_password: Boolean(row.password_encrypted),
  };
}

// ─── Consolidated Directory Load ───

export async function getCredentialsDirectoryAction(): Promise<{
  data?: {
    credentials: ClienteCredentialDirectoryRow[];
    companies: ClienteCompanyOption[];
    cities: City[];
    sedes: Sede[];
  };
  error?: string;
}> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const admin = await createAdminClient();

    const [credsRes, companiesRes, logosRes, citiesRes, sedesRes] =
      await Promise.all([
        admin
          .from("cliente_credenciales")
          .select(
            "id, empresa_id, username, display_name, is_active, created_at, updated_at, id_ciudad, id_sede, qr_token, password_encrypted",
          )
          .order("empresa_id", { ascending: true })
          .order("created_at", { ascending: true }),
        admin
          .from("empresas")
          .select("id, razon_social, rif")
          .order("razon_social", { ascending: true }),
        admin.from("empresa_logos").select("empresa_id, logo_url"),
        admin
          .from("cat_ciudades")
          .select("id, nombre_ciudad, id_estado")
          .order("nombre_ciudad", { ascending: true }),
        admin
          .from("empresa_sedes")
          .select("id, nombre_sede, id_empresa, id_estado, esta_activo")
          .eq("esta_activo", true)
          .order("nombre_sede", { ascending: true }),
      ]);

    if (credsRes.error) return { error: credsRes.error.message };
    if (companiesRes.error) return { error: companiesRes.error.message };
    if (citiesRes.error) return { error: citiesRes.error.message };
    if (sedesRes.error) return { error: sedesRes.error.message };

    const logoMap = new Map<number, string>();
    for (const row of logosRes.data || []) {
      if (row.empresa_id && row.logo_url) {
        logoMap.set(row.empresa_id as number, row.logo_url as string);
      }
    }

    const companyMap = new Map<
      number,
      { id: number; razon_social: string; rif: string; logo_url: string | null }
    >();
    const companies: ClienteCompanyOption[] = (companiesRes.data || []).map(
      (c) => {
        const opt: ClienteCompanyOption = {
          id: c.id as number,
          razon_social: (c.razon_social as string) || "",
          rif: (c.rif as string) || "",
          logo_url: logoMap.get(c.id as number) ?? null,
        };
        companyMap.set(opt.id, opt);
        return opt;
      },
    );

    const cityMap = new Map<number, string>();
    const cities = (citiesRes.data || []) as City[];
    for (const c of cities) {
      cityMap.set(c.id, c.nombre_ciudad);
    }

    const sedeMap = new Map<number, Sede>();
    const sedes = (sedesRes.data || []) as Sede[];
    for (const s of sedes) {
      sedeMap.set(s.id, s);
    }

    const credentials: ClienteCredentialDirectoryRow[] = (
      credsRes.data || []
    ).map((row) => {
      const base = mapSafeCredential(row as Record<string, unknown>);
      const emp = companyMap.get(base.empresa_id);
      const sedeIds = Array.isArray(base.id_sede) ? base.id_sede : [];
      const resolvedSedes = sedeIds
        .map((sid) => {
          const found = sedeMap.get(sid);
          return {
            id: sid,
            nombre_sede: found?.nombre_sede ?? `Sede #${sid}`,
          };
        })
        .sort((a, b) => a.nombre_sede.localeCompare(b.nombre_sede));

      return {
        ...base,
        empresa_nombre: emp?.razon_social ?? `Empresa #${base.empresa_id}`,
        empresa_rif: emp?.rif ?? "—",
        empresa_logo_url: emp?.logo_url ?? null,
        ciudad_nombre: base.id_ciudad
          ? (cityMap.get(base.id_ciudad) ?? `Ciudad #${base.id_ciudad}`)
          : null,
        sedes: resolvedSedes,
      };
    });

    credentials.sort((a, b) => {
      const empCmp = a.empresa_nombre.localeCompare(b.empresa_nombre, "es");
      if (empCmp !== 0) return empCmp;
      return a.username.localeCompare(b.username, "es");
    });

    return {
      data: {
        credentials,
        companies,
        cities,
        sedes,
      },
    };
  } catch (err) {
    console.error("Error loading credentials directory:", err);
    return {
      error:
        err instanceof Error
          ? err.message
          : "Error inesperado al cargar credenciales",
    };
  }
}

// ─── Credential Management (Admin) ───

export async function createClienteCredentials(
  empresaId: number,
  username: string,
  password: string,
  displayName?: string,
  cityId?: number | null,
  sedeIds?: number[] | null,
): Promise<{ success?: boolean; qrToken?: string; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  const cleanUsername = username.trim();
  if (!cleanUsername || !password) {
    return { error: "Usuario y contraseña son requeridos" };
  }

  const supabase = await createAdminClient();
  const secret = await getEncryptionSecret();
  const [passwordHash, passwordEncrypted] = await Promise.all([
    hashScryptPassword(password),
    Promise.resolve(encryptPortalPassword(password, secret)),
  ]);
  const qrToken = generatePortalQrToken();

  const { error } = await supabase.from("cliente_credenciales").insert({
    empresa_id: empresaId,
    username: cleanUsername,
    password_hash: passwordHash,
    password_encrypted: passwordEncrypted,
    qr_token: qrToken,
    display_name: displayName?.trim() || null,
    is_active: true,
    updated_at: new Date().toISOString(),
    id_ciudad: cityId || null,
    id_sede: sedeIds && sedeIds.length > 0 ? sedeIds : null,
  });

  if (error) {
    console.error("Error creating cliente credentials:", error);
    return { error: error.message };
  }

  revalidatePath("/credenciales-clientes");
  return { success: true, qrToken };
}

export async function getClienteCredentials(
  empresaId: number,
): Promise<{ data?: ClienteCredential[]; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("cliente_credenciales")
    .select(
      "id, empresa_id, username, display_name, is_active, created_at, updated_at, id_ciudad, id_sede, qr_token, password_encrypted",
    )
    .eq("empresa_id", empresaId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error fetching cliente credentials:", error);
    return { error: error.message };
  }

  return {
    data: (data || []).map((row) =>
      mapSafeCredential(row as Record<string, unknown>),
    ),
  };
}

export async function updateClienteCredentials(
  credentialId: number,
  updates: {
    username?: string;
    password?: string;
    display_name?: string | null;
    is_active?: boolean;
    sedeIds?: number[] | null;
    cityId?: number | null;
  },
): Promise<{ success?: boolean; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  const supabase = await createAdminClient();

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.username !== undefined) {
    const clean = updates.username.trim();
    if (!clean) return { error: "El nombre de usuario no puede estar vacío" };
    updateData.username = clean;
  }
  if (updates.display_name !== undefined) {
    updateData.display_name = updates.display_name?.trim() || null;
  }
  if (updates.is_active !== undefined) {
    updateData.is_active = updates.is_active;
  }
  if (updates.password) {
    const secret = await getEncryptionSecret();
    updateData.password_hash = await hashScryptPassword(updates.password);
    updateData.password_encrypted = encryptPortalPassword(
      updates.password,
      secret,
    );
  }
  if (updates.sedeIds !== undefined) {
    updateData.id_sede =
      updates.sedeIds && updates.sedeIds.length > 0 ? updates.sedeIds : null;
  }
  if (updates.cityId !== undefined) {
    updateData.id_ciudad = updates.cityId || null;
  }

  const { error } = await supabase
    .from("cliente_credenciales")
    .update(updateData)
    .eq("id", credentialId);

  if (error) {
    console.error("Error updating cliente credentials:", error);
    return { error: error.message };
  }

  revalidatePath("/credenciales-clientes");
  return { success: true };
}

export async function deleteClienteCredentials(
  credentialId: number,
): Promise<{ success?: boolean; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  const supabase = await createAdminClient();

  const { error } = await supabase
    .from("cliente_credenciales")
    .delete()
    .eq("id", credentialId);

  if (error) {
    console.error("Error deleting cliente credentials:", error);
    return { error: error.message };
  }

  revalidatePath("/credenciales-clientes");
  return { success: true };
}

export async function revealClientePasswordAction(
  credentialId: number,
): Promise<{
  password?: string;
  unavailable?: boolean;
  error?: string;
}> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createAdminClient();
    const { data, error } = await supabase
      .from("cliente_credenciales")
      .select("id, password_encrypted")
      .eq("id", credentialId)
      .maybeSingle();

    if (error) return { error: error.message };
    if (!data) return { error: "Credencial no encontrada" };

    if (!data.password_encrypted) {
      return { unavailable: true };
    }

    const secret = await getEncryptionSecret();
    const decrypted = decryptPortalPassword(
      data.password_encrypted as string,
      secret,
    );

    if (decrypted === null) {
      return {
        error:
          "No se pudo descifrar la contraseña (verifica que la clave de entorno coincida o asigna una nueva contraseña).",
      };
    }

    return { password: decrypted };
  } catch (err) {
    console.error("Error revealing client password:", err);
    return { error: "Error inesperado al recuperar contraseña" };
  }
}

export async function regenerateClienteQrTokenAction(
  credentialId: number,
): Promise<{ qrToken?: string; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createAdminClient();
    const qrToken = generatePortalQrToken();
    const { error } = await supabase
      .from("cliente_credenciales")
      .update({
        qr_token: qrToken,
        updated_at: new Date().toISOString(),
      })
      .eq("id", credentialId);

    if (error) return { error: error.message };
    revalidatePath("/credenciales-clientes");
    return { qrToken };
  } catch (err) {
    console.error("Error regenerating QR token:", err);
    return { error: "Error al regenerar el enlace QR" };
  }
}

// ─── Company & Sede Queries ───

export async function getClienteCompanies(): Promise<{
  data?: { id: number; razon_social: string; rif: string }[];
  error?: string;
}> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  const supabase = await createAdminClient();

  const { data, error } = await supabase
    .from("empresas")
    .select("id, razon_social, rif")
    .order("razon_social", { ascending: true });

  if (error) {
    console.error("Error fetching cliente companies:", error);
    return { error: error.message };
  }

  return { data: data || [] };
}

export async function getCompaniesAndCities(): Promise<{
  success: boolean;
  cities?: City[];
  error?: string;
}> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { success: false, error: guard.error };

  try {
    const supabase = await createClient();

    const { data: cities, error: citiesError } = await supabase
      .from("cat_ciudades")
      .select("id, nombre_ciudad, id_estado")
      .order("nombre_ciudad", { ascending: true });

    if (citiesError) {
      console.error("Error fetching cities:", citiesError);
      return {
        success: false,
        error: `Error fetching cities: ${citiesError.message}`,
      };
    }

    return {
      success: true,
      cities: cities || [],
    };
  } catch (error) {
    console.error("Error in getCompaniesAndCities:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Unknown error fetching companies and cities",
    };
  }
}

export async function getSedesByEmpresaAction(
  empresaId: number,
): Promise<{ data?: Sede[]; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("empresa_sedes")
      .select("id, nombre_sede, id_empresa, id_estado, esta_activo")
      .eq("id_empresa", empresaId)
      .eq("esta_activo", true)
      .order("nombre_sede", { ascending: true });

    if (error) {
      console.error("Error fetching sedes by empresa:", error);
      return { error: error.message };
    }

    return { data: (data as Sede[]) || [] };
  } catch (error) {
    console.error("Error in getSedesByEmpresaAction:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unknown error fetching sedes",
    };
  }
}

// ─── Company Logo Management ───

export async function getEmpresaLogoAction(
  empresaId: number,
): Promise<{ data?: EmpresaLogo | null; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createAdminClient();
    const { data, error } = await supabase
      .from("empresa_logos")
      .select("*")
      .eq("empresa_id", empresaId)
      .maybeSingle();

    if (error) {
      console.error("Error fetching empresa logo:", error);
      return { error: error.message };
    }

    return { data: (data as EmpresaLogo) || null };
  } catch (error) {
    console.error("Error in getEmpresaLogoAction:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unknown error fetching logo",
    };
  }
}

export async function uploadEmpresaLogoAction(
  empresaId: number,
  base64Data: string,
): Promise<{ success?: boolean; error?: string; logoUrl?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createAdminClient();

    const { data: buckets } = await supabase.storage.listBuckets();
    const bucketExists = buckets?.some((b) => b.name === "empresa-logos");
    if (!bucketExists) {
      const { error: bucketError } = await supabase.storage.createBucket(
        "empresa-logos",
        { public: true },
      );
      if (bucketError) {
        console.error("Error creating bucket:", bucketError);
        return { error: `Error creating storage bucket: ${bucketError.message}` };
      }
    }

    const { data: existing } = await supabase
      .from("empresa_logos")
      .select("storage_path")
      .eq("empresa_id", empresaId)
      .maybeSingle();

    if (existing?.storage_path) {
      await supabase.storage
        .from("empresa-logos")
        .remove([existing.storage_path]);
    }

    const base64Parts = base64Data.split(",");
    const base64String = base64Parts[1] || base64Parts[0];
    const buffer = Buffer.from(base64String, "base64");

    const timestamp = Date.now();
    const storagePath = `empresa-${empresaId}-${timestamp}.webp`;

    const { error: uploadError } = await supabase.storage
      .from("empresa-logos")
      .upload(storagePath, buffer, {
        contentType: "image/webp",
        upsert: false,
      });

    if (uploadError) {
      console.error("Error uploading logo:", uploadError);
      return { error: uploadError.message };
    }

    const { data: publicUrlData } = supabase.storage
      .from("empresa-logos")
      .getPublicUrl(storagePath);

    const logoUrl = publicUrlData.publicUrl;

    const { error: dbError } = await supabase.from("empresa_logos").upsert(
      {
        empresa_id: empresaId,
        logo_url: logoUrl,
        storage_path: storagePath,
        uploaded_at: new Date().toISOString(),
      },
      { onConflict: "empresa_id" },
    );

    if (dbError) {
      console.error("Error saving logo record:", dbError);
      return { error: dbError.message };
    }

    revalidatePath("/credenciales-clientes");
    return { success: true, logoUrl };
  } catch (error) {
    console.error("Error in uploadEmpresaLogoAction:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unknown error uploading logo",
    };
  }
}

export async function removeEmpresaLogoAction(
  empresaId: number,
): Promise<{ success?: boolean; error?: string }> {
  const guard = await requireClientesCuentasManager();
  if (!guard.ok) return { error: guard.error };

  try {
    const supabase = await createAdminClient();

    const { data: existing } = await supabase
      .from("empresa_logos")
      .select("storage_path")
      .eq("empresa_id", empresaId)
      .maybeSingle();

    if (existing?.storage_path) {
      await supabase.storage
        .from("empresa-logos")
        .remove([existing.storage_path]);
    }

    const { error: dbError } = await supabase
      .from("empresa_logos")
      .delete()
      .eq("empresa_id", empresaId);

    if (dbError) {
      console.error("Error deleting logo record:", dbError);
      return { error: dbError.message };
    }

    revalidatePath("/credenciales-clientes");
    return { success: true };
  } catch (error) {
    console.error("Error in removeEmpresaLogoAction:", error);
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unknown error removing logo",
    };
  }
}
