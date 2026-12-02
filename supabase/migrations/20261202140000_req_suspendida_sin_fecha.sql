-- Reagenda sin fecha: la requisición de ESA sesión queda suspendida.
-- Lo automático es reactivarla al ponerle fecha_reagendada.
-- A mano se puede reactivar igual (req_reactivar_suspendida). Esa decisión se
-- respeta hasta que la sesión se reagende otra vez sin fecha, o la OSI pase a 39.
-- La OSI en estatus 39 sigue suspendiendo todas sus requisiciones abiertas.
-- El aviso se engancha al historial (después de guardar el estatus nuevo), no al
-- update de osi_sesion: ese corre antes de que el historial diga 46.

create or replace function public.fn_req_sesion_sin_fecha(p_id_sesion bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.osi_sesion s
    left join lateral (
      select hc.id_estatus_nuevo
      from public.historial_cambios_estado hc
      where hc.tabla_afectada = 'osi_sesion'
        and hc.id_registro = s.id
      order by hc.fecha_cambio desc, hc.id desc
      limit 1
    ) ult on true
    where s.id = p_id_sesion
      and s.fecha_ejecutada is null
      and s.fecha_reagendada is null
      and coalesce(s.reagenda_count, 0) > 0
      and coalesce(ult.id_estatus_nuevo, 46) not in (12, 39)
  );
$$;

comment on function public.fn_req_sesion_sin_fecha(bigint) is
  'La sesión se reagendó y todavía no tiene fecha. Su requisición queda suspendida hasta la fecha o una reactivación a mano.';

revoke all on function public.fn_req_sesion_sin_fecha(bigint) from public, anon;
grant execute on function public.fn_req_sesion_sin_fecha(bigint) to authenticated;

create or replace function public.fn_req_sync_suspension_osi(p_id_osi integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.requisiciones r
  set suspendida_at = now(),
      suspendida_por_osi = p_id_osi
  where r.suspendida_at is null
    and public.fn_req_es_abierta(r)
    and (
      r.id_osi = p_id_osi
      or exists (
        select 1 from public.requisiciones_osis ro
        where ro.id_requisicion = r.id and ro.id_osi = p_id_osi
      )
    )
    and (
      exists (
        select 1 from public.fn_req_osis(r.id) o where o.id_estatus = 39
      )
      or (
        r.id_sesion is not null
        and public.fn_req_sesion_sin_fecha(r.id_sesion::bigint)
        and (
          r.reactivada_at is null
          or r.reactivada_at < (
            select max(g.created_at)
            from public.osi_sesion_reagenda g
            where g.id_sesion = r.id_sesion
              and g.fecha_hasta is null
          )
        )
      )
    );

  update public.requisiciones r
  set suspendida_at = null,
      suspendida_por_osi = null
  where r.suspendida_at is not null
    and public.fn_req_es_abierta(r)
    and (
      r.id_osi = p_id_osi
      or exists (
        select 1 from public.requisiciones_osis ro
        where ro.id_requisicion = r.id and ro.id_osi = p_id_osi
      )
    )
    and not exists (
      select 1 from public.fn_req_osis(r.id) o where o.id_estatus = 39
    )
    and (
      r.id_sesion is null
      or not public.fn_req_sesion_sin_fecha(r.id_sesion::bigint)
    );
end;
$$;

revoke all on function public.fn_req_sync_suspension_osi(integer) from public, anon, authenticated;

create or replace function public.req_reactivar_suspendida(p_id_requisicion integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.requisiciones%rowtype;
  v_usuario integer := authprisma.current_usuario_id();
begin
  select * into v_req from public.requisiciones where id = p_id_requisicion for update;
  if not found then
    raise exception 'Requisición no encontrada' using errcode = 'P0002';
  end if;
  if v_req.created_by is distinct from auth.uid()
     and not authprisma.can_access_any_app('requisiciones:gestion:edit') then
    raise exception 'No tienes permiso para reactivar esta requisición' using errcode = '42501';
  end if;
  if v_req.suspendida_at is null then
    return;
  end if;
  if not exists (select 1 from public.fn_req_osis(p_id_requisicion) o where o.id_estatus is distinct from 39) then
    raise exception 'Todas sus OSI están suspendidas: se reactiva reactivando una OSI.' using errcode = '22023';
  end if;
  update public.requisiciones
  set suspendida_at = null, suspendida_por_osi = null, reactivada_at = now(), reactivada_por = v_usuario
  where id = p_id_requisicion;
end;
$$;

create or replace function public.trg_requisiciones_bloqueo_suspendida()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.suspendida_at is not null and new.suspendida_at is not null
     and (new.estatus_admin is distinct from old.estatus_admin
          or new.lider_estatus is distinct from old.lider_estatus
          or new.coordinador_estatus is distinct from old.coordinador_estatus) then
    raise exception 'La requisición está suspendida. Se reactiva sola al ponerle fecha a la sesión, o a mano desde la requisición. Si la OSI está suspendida, reactívala en el calendario.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Después del historial la sesión ya tiene fecha (o null) y el estatus nuevo.
create or replace function public.trg_historial_sesion_suspension_req()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id_osi integer;
begin
  if new.tabla_afectada is distinct from 'osi_sesion' then
    return new;
  end if;
  select s.id_osi into v_id_osi from public.osi_sesion s where s.id = new.id_registro;
  if v_id_osi is not null then
    perform public.fn_req_sync_suspension_osi(v_id_osi);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_historial_sesion_suspension_req on public.historial_cambios_estado;
create trigger trg_historial_sesion_suspension_req
  after insert on public.historial_cambios_estado
  for each row
  execute function public.trg_historial_sesion_suspension_req();

-- Corrige las que ya se soltaron al reagendar sin fecha, y suspende las que faltan.
do $$
declare
  v_id_osi integer;
begin
  for v_id_osi in
    select distinct s.id_osi
    from public.osi_sesion s
    where s.fecha_ejecutada is null
      and s.fecha_reagendada is null
      and coalesce(s.reagenda_count, 0) > 0
    union
    select e.id
    from public.ejecucion_osi e
    where e.id_estatus = 39
  loop
    perform public.fn_req_sync_suspension_osi(v_id_osi);
  end loop;
end;
$$;
