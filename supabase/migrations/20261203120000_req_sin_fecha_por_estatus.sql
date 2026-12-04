-- Unifica la reagenda. El calendario escribe osi_sesion_reagenda y sube reagenda_count.
-- Consulta OSI solo insertaba el estatus 46 en el historial, y el conteo se quedaba en 0.
-- A partir de aquí, cada 46 del historial que no traiga ya su fila de reagenda la crea.
-- Luego se reconstruye el historial viejo y se vuelven a marcar las requisiciones suspendidas.

create or replace function public.fn_historial_reagenda_desde_estatus()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fecha date;
begin
  if new.tabla_afectada is distinct from 'osi_sesion' or new.id_estatus_nuevo is distinct from 46 then
    return new;
  end if;

  -- El calendario inserta la fila de reagenda en la misma transacción, un instante antes.
  if exists (
    select 1
    from public.osi_sesion_reagenda r
    where r.id_sesion = new.id_registro
      and r.created_at >= (new.fecha_cambio at time zone 'utc') - interval '2 seconds'
      and r.created_at <= (new.fecha_cambio at time zone 'utc') + interval '2 seconds'
  ) then
    return new;
  end if;

  select s.fecha into v_fecha from public.osi_sesion s where s.id = new.id_registro;
  if not found then
    return new;
  end if;

  insert into public.osi_sesion_reagenda (
    id_sesion, fecha_desde, fecha_hasta, motivo, id_usuario, created_at
  ) values (
    new.id_registro,
    v_fecha,
    null,
    'Reagendada desde el cambio de estatus, sin fecha nueva.',
    new.id_usuario_cambio,
    new.fecha_cambio
  );

  update public.osi_sesion
  set reagenda_count = reagenda_count + 1,
      fecha_reagendada = null,
      hora_reagendada = null,
      fecha_ejecutada = null,
      hora_ejecutada = null,
      ejecutada_en_fecha_planificada = null,
      no_se_dio = false
  where id = new.id_registro;

  return new;
end;
$$;

drop trigger if exists trg_historial_reagenda_desde_estatus on public.historial_cambios_estado;
create trigger trg_historial_reagenda_desde_estatus
  after insert on public.historial_cambios_estado
  for each row
  execute function public.fn_historial_reagenda_desde_estatus();

-- Cada 46 viejo que no tiene fila de reagenda (consulta OSI) pasa a tenerla.
insert into public.osi_sesion_reagenda (
  id_sesion, fecha_desde, fecha_hasta, motivo, id_usuario, created_at
)
select
  hc.id_registro,
  s.fecha,
  null,
  'Reagendada desde el cambio de estatus, sin fecha nueva.',
  hc.id_usuario_cambio,
  hc.fecha_cambio
from public.historial_cambios_estado hc
join public.osi_sesion s on s.id = hc.id_registro
where hc.tabla_afectada = 'osi_sesion'
  and hc.id_estatus_nuevo = 46
  and not exists (
    select 1
    from public.osi_sesion_reagenda r
    where r.id_sesion = hc.id_registro
      and r.created_at >= (hc.fecha_cambio at time zone 'utc') - interval '2 seconds'
      and r.created_at <= (hc.fecha_cambio at time zone 'utc') + interval '2 seconds'
  );

update public.osi_sesion s
set reagenda_count = c.n
from (
  select id_sesion, count(*)::smallint as n
  from public.osi_sesion_reagenda
  group by id_sesion
) c
where s.id = c.id_sesion
  and s.reagenda_count < c.n;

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
      and coalesce(ult.id_estatus_nuevo, 0) not in (12, 39)
      and (
        coalesce(s.reagenda_count, 0) > 0
        or ult.id_estatus_nuevo = 46
      )
  );
$$;

do $$
declare
  v_id_osi integer;
begin
  for v_id_osi in
    select distinct s.id_osi
    from public.osi_sesion s
    left join lateral (
      select hc.id_estatus_nuevo
      from public.historial_cambios_estado hc
      where hc.tabla_afectada = 'osi_sesion'
        and hc.id_registro = s.id
      order by hc.fecha_cambio desc, hc.id desc
      limit 1
    ) ult on true
    where s.fecha_ejecutada is null
      and s.fecha_reagendada is null
      and (
        coalesce(s.reagenda_count, 0) > 0
        or ult.id_estatus_nuevo = 46
      )
    union
    select e.id
    from public.ejecucion_osi e
    where e.id_estatus = 39
  loop
    perform public.fn_req_sync_suspension_osi(v_id_osi);
  end loop;
end;
$$;
