-- Multi-rol aditivo en authprisma.user_app_roles + App independiente "Reportes" con permisos atómicos.
-- Mantiene compatibilidad total con SGESTION y deja Reportes Clientes como app aparte.

-- 1) Permitir múltiples roles por usuario dentro de una misma app
alter table authprisma.user_app_roles
  drop constraint if exists user_app_roles_usuario_app_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'authprisma.user_app_roles'::regclass
      and conname = 'user_app_roles_usuario_app_role_key'
  ) then
    alter table authprisma.user_app_roles
      add constraint user_app_roles_usuario_app_role_key
      unique (usuario_id, app_id, role_id);
  end if;
end $$;

-- 2) Actualizar RPCs para soportar múltiples roles aditivos
create or replace function public.get_user_permissions_by_app(p_usuario_id integer)
returns table(app_slug text, permission_slug text)
language sql
security definer
set search_path to 'public', 'authprisma'
as $function$
  select distinct a.slug, p.slug
  from authprisma.user_app_roles uar
  join authprisma.role_permissions rp on rp.role_id = uar.role_id
  join authprisma.permissions p on p.id = rp.permission_id
  join authprisma.apps a on a.id = uar.app_id
  where uar.usuario_id = p_usuario_id;
$function$;

create or replace function public.get_my_app_context(target_app_slug text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  v_user_id int;
  v_nombre text;
  v_email text;
  v_role_nombre text;
  v_roles jsonb;
  v_permissions jsonb;
begin
  if uid is null then
    return null;
  end if;

  if target_app_slug is null
     or btrim(target_app_slug) = ''
     or target_app_slug !~ '^[a-z0-9_-]+$' then
    return jsonb_build_object(
      'appSlug', coalesce(target_app_slug, ''),
      'authUserId', uid::text,
      'profile', null,
      'role', null,
      'roles', '[]'::jsonb,
      'permissions', '[]'::jsonb
    );
  end if;

  select u.id, u.nombre_apellido, u.email_corporativo
  into v_user_id, v_nombre, v_email
  from public.usuarios u
  where u.id_auth = uid;

  v_role_nombre := null;
  v_roles := '[]'::jsonb;
  v_permissions := '[]'::jsonb;

  if v_user_id is not null then
    -- Rol principal (priorizando superadmin > admin > resto) para compatibilidad con callers de 1 rol
    select r.nombre
    into v_role_nombre
    from authprisma.user_app_roles uar
    join authprisma.apps a on a.id = uar.app_id and a.slug = target_app_slug
    join authprisma.roles r on r.id = uar.role_id and r.app_id = a.id
    where uar.usuario_id = v_user_id
    order by
      case
        when lower(r.slug) = 'superadmin' then 1
        when lower(r.slug) in ('admin', 'admin_reportes') then 2
        else 3
      end,
      r.id
    limit 1;

    -- Lista completa de roles asignados en esta app
    select coalesce(jsonb_agg(sub.nombre order by sub.id), '[]'::jsonb)
    into v_roles
    from (
      select distinct r.id, r.nombre
      from authprisma.user_app_roles uar
      join authprisma.apps a on a.id = uar.app_id and a.slug = target_app_slug
      join authprisma.roles r on r.id = uar.role_id and r.app_id = a.id
      where uar.usuario_id = v_user_id
    ) sub;

    -- Unión DISTINCT de permisos de todos los roles asignados en esta app
    select coalesce(jsonb_agg(sub.slug order by sub.slug), '[]'::jsonb)
    into v_permissions
    from (
      select distinct p.slug
      from authprisma.user_app_roles uar
      join authprisma.apps a on a.id = uar.app_id and a.slug = target_app_slug
      join authprisma.roles r on r.id = uar.role_id and r.app_id = a.id
      join authprisma.role_permissions rp on rp.role_id = r.id
      join authprisma.permissions p on p.id = rp.permission_id
      where uar.usuario_id = v_user_id
    ) sub;
  end if;

  return jsonb_build_object(
    'appSlug', target_app_slug,
    'authUserId', uid::text,
    'profile', case when v_user_id is not null then
      jsonb_build_object(
        'id', v_user_id,
        'nombreApellido', v_nombre,
        'emailCorporativo', v_email
      ) else null end,
    'role', v_role_nombre,
    'roles', coalesce(v_roles, '[]'::jsonb),
    'permissions', coalesce(v_permissions, '[]'::jsonb)
  );
end;
$function$;

-- 3) Crear app independiente "Reportes"
insert into authprisma.apps (slug, nombre, descripcion)
values (
  'reportes',
  'Reportes',
  'Reportes internos: Negocios, Marketing, Administración y Cierre Anual'
)
on conflict (slug) do update
set descripcion = excluded.descripcion;

-- 4) Crear permisos atómicos de Reportes y etapas de Cierre Anual
insert into authprisma.permissions (slug, descripcion)
values
  ('reportes:administracion:access', 'Reportes de Administración: trazabilidad del dinero'),
  ('reportes:cierres:all', 'Cierre Anual: visibilidad global de las 6 etapas'),
  ('reportes:cierres:comercial_propio', 'Cierre Anual: ver únicamente registros propios de Presupuestos, OSIs y Cobranza'),
  ('reportes:cierres:diseno', 'Cierre Anual: etapa Diseño de Servicio'),
  ('reportes:cierres:ingenieria', 'Cierre Anual: etapa Ingeniería (ECC y SOLPED)'),
  ('reportes:cierres:presupuestos', 'Cierre Anual: etapa Presupuestos'),
  ('reportes:cierres:osis', 'Cierre Anual: etapa OSIs y Sesiones'),
  ('reportes:cierres:requisiciones', 'Cierre Anual: etapa Requisiciones'),
  ('reportes:cierres:cobranza', 'Cierre Anual: etapa Facturación y Cobranza')
on conflict (slug) do nothing;

-- 5) Crear roles combinables dentro de la app "Reportes"
insert into authprisma.roles (app_id, slug, nombre, descripcion)
select a.id, v.slug, v.nombre, v.descripcion
from authprisma.apps a
cross join (
  values
    ('admin_reportes', 'Admin Reportes', 'Acceso total a todos los reportes internos y a las 6 etapas de Cierre Anual'),
    ('reportes_negocios', 'Reportes Negocios', 'Indicadores de presupuestos, comparativa de ejecutivos, métricas de clientes y horas dictadas'),
    ('reportes_marketing', 'Reportes Marketing', 'Indicadores de leads y campañas de email marketing'),
    ('reportes_administracion', 'Reportes Administración', 'Trazabilidad del dinero y seguimiento administrativo'),
    ('cierre_anual_completo', 'Cierre Anual Completo', 'Visibilidad y gestión global de las 6 etapas del Cierre Anual'),
    ('cierre_anual_comercial', 'Cierre Anual Comercial (propios)', 'Seguimiento de sus propios Presupuestos, OSIs y Cobranza en Cierre Anual'),
    ('cierre_diseno', 'Cierre: Diseño de Servicio', 'Acceso a la etapa Diseño de Servicio en Cierre Anual'),
    ('cierre_ingenieria', 'Cierre: Ingeniería (ECC)', 'Acceso a la etapa Ingeniería (ECC y SOLPED) en Cierre Anual'),
    ('cierre_presupuestos', 'Cierre: Presupuestos', 'Acceso a la etapa Presupuestos en Cierre Anual'),
    ('cierre_osis', 'Cierre: OSIs y Sesiones', 'Acceso a la etapa OSIs y Sesiones en Cierre Anual'),
    ('cierre_requisiciones', 'Cierre: Requisiciones', 'Acceso a la etapa Requisiciones en Cierre Anual'),
    ('cierre_cobranza', 'Cierre: Facturación y Cobranza', 'Acceso a la etapa Facturación y Cobranza en Cierre Anual')
) as v(slug, nombre, descripcion)
where a.slug = 'reportes'
on conflict (app_id, slug) do update
set nombre = excluded.nombre, descripcion = excluded.descripcion;

-- 6) Asignar permisos a cada rol de la app "Reportes"
with role_perm_map(role_slug, perm_slug) as (
  values
    -- Admin Reportes
    ('admin_reportes', 'reportes:access'),
    ('admin_reportes', 'reportes:access:presupuestos'),
    ('admin_reportes', 'reportes:access:leads'),
    ('admin_reportes', 'reportes:comparativa-ejecutivos:access'),
    ('admin_reportes', 'reportes:mi-avance:admin-access'),
    ('admin_reportes', 'reportes:metas:manage'),
    ('admin_reportes', 'reportes:comprobantes:manage'),
    ('admin_reportes', 'reportes:cierres-presupuesto:manage'),
    ('admin_reportes', 'reportes:administracion:access'),
    ('admin_reportes', 'reportes:cierres:manage'),
    ('admin_reportes', 'reportes:cierres:all'),
    -- Reportes Negocios
    ('reportes_negocios', 'reportes:access'),
    ('reportes_negocios', 'reportes:access:presupuestos'),
    ('reportes_negocios', 'reportes:comparativa-ejecutivos:access'),
    -- Reportes Marketing
    ('reportes_marketing', 'reportes:access:leads'),
    -- Reportes Administración
    ('reportes_administracion', 'reportes:administracion:access'),
    -- Cierre Anual Completo
    ('cierre_anual_completo', 'reportes:cierres:manage'),
    ('cierre_anual_completo', 'reportes:cierres:all'),
    -- Cierre Anual Comercial (solo propios)
    ('cierre_anual_comercial', 'reportes:cierres:manage'),
    ('cierre_anual_comercial', 'reportes:cierres:comercial_propio'),
    -- Cierre por etapa individual
    ('cierre_diseno', 'reportes:cierres:manage'),
    ('cierre_diseno', 'reportes:cierres:diseno'),
    ('cierre_ingenieria', 'reportes:cierres:manage'),
    ('cierre_ingenieria', 'reportes:cierres:ingenieria'),
    ('cierre_presupuestos', 'reportes:cierres:manage'),
    ('cierre_presupuestos', 'reportes:cierres:presupuestos'),
    ('cierre_osis', 'reportes:cierres:manage'),
    ('cierre_osis', 'reportes:cierres:osis'),
    ('cierre_requisiciones', 'reportes:cierres:manage'),
    ('cierre_requisiciones', 'reportes:cierres:requisiciones'),
    ('cierre_cobranza', 'reportes:cierres:manage'),
    ('cierre_cobranza', 'reportes:cierres:cobranza')
)
insert into authprisma.role_permissions (role_id, permission_id)
select r.id, p.id
from role_perm_map m
join authprisma.apps a on a.slug = 'reportes'
join authprisma.roles r on r.app_id = a.id and r.slug = m.role_slug
join authprisma.permissions p on p.slug = m.perm_slug
on conflict (role_id, permission_id) do nothing;

-- 7) Backfill automático de usuarios actuales de SGESTION -> Reportes (sin quitar nada de SGESTION)
with sg_to_rep(sg_role_slug, rep_role_slug) as (
  values
    ('superadmin', 'admin_reportes'),
    ('admin', 'admin_reportes'),
    ('gestor_financiero', 'reportes_negocios'),
    ('gestor_financiero', 'cierre_anual_completo'),
    ('coordinador', 'reportes_negocios'),
    ('coordinador', 'cierre_diseno'),
    ('coordinador', 'cierre_ingenieria'),
    ('coordinador', 'cierre_presupuestos'),
    ('coordinador', 'cierre_osis'),
    ('coordinador', 'cierre_requisiciones'),
    ('gestor_clientes', 'reportes_negocios'),
    ('gestor_clientes', 'cierre_anual_comercial'),
    ('gestor_marketing', 'reportes_marketing')
)
insert into authprisma.user_app_roles (usuario_id, app_id, role_id)
select distinct uar.usuario_id, a_rep.id, r_rep.id
from authprisma.user_app_roles uar
join authprisma.apps a_sg on a_sg.id = uar.app_id and a_sg.slug = 'sgestion'
join authprisma.roles r_sg on r_sg.id = uar.role_id
join sg_to_rep map on map.sg_role_slug = r_sg.slug
join authprisma.apps a_rep on a_rep.slug = 'reportes'
join authprisma.roles r_rep on r_rep.app_id = a_rep.id and r_rep.slug = map.rep_role_slug
on conflict (usuario_id, app_id, role_id) do nothing;
