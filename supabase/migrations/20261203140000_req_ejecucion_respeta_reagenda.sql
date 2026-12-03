-- La ejecución no puede quedar en la fecha original de la OSI si la sesión ya se reagendó.
-- Eso lo escribía «se ejecutó en la fecha planificada»: ponía fecha_ejecutada = osi_sesion.fecha
-- y ejecutada_en_fecha_planificada = true, y dejaba la reagenda solo en el historial.
-- El trigger corta ese camino venga de donde venga. Después se corrigen las que ya quedaron así
-- y se quitan las reagendas sintéticas que solo repetían un estatus 46 viejo.

create or replace function public.fn_osi_sesion_ejecucion_respeta_reagenda()
returns trigger
language plpgsql
as $$
begin
  if new.fecha_reagendada is not null
     and new.fecha is distinct from new.fecha_reagendada
     and new.fecha_ejecutada is not distinct from new.fecha
     and new.ejecutada_en_fecha_planificada is true
  then
    new.fecha_ejecutada := new.fecha_reagendada;
    if new.hora_ejecutada is null then
      new.hora_ejecutada := coalesce(new.hora_reagendada, new.hora_inicio);
    end if;
    new.ejecutada_en_fecha_planificada := false;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_osi_sesion_ejecucion_respeta_reagenda on public.osi_sesion;
create trigger trg_osi_sesion_ejecucion_respeta_reagenda
  before insert or update of fecha_ejecutada, fecha_reagendada, ejecutada_en_fecha_planificada
  on public.osi_sesion
  for each row
  execute function public.fn_osi_sesion_ejecucion_respeta_reagenda();

-- Las que ya están ejecutadas en la fecha original, teniendo otra fecha de reagenda.
update public.osi_sesion s
set fecha_ejecutada = s.fecha_reagendada,
    hora_ejecutada = coalesce(s.hora_ejecutada, s.hora_reagendada, s.hora_inicio),
    ejecutada_en_fecha_planificada = false
where s.fecha_reagendada is not null
  and s.fecha is distinct from s.fecha_reagendada
  and s.fecha_ejecutada is not distinct from s.fecha
  and s.ejecutada_en_fecha_planificada is true;

-- Una fila «sin fecha» creada solo para reflejar un estatus 46 viejo no cuenta
-- si después hubo una reagenda con fecha.
delete from public.osi_sesion_reagenda r
where r.motivo = 'Reagendada desde el cambio de estatus, sin fecha nueva.'
  and exists (
    select 1
    from public.osi_sesion_reagenda n
    where n.id_sesion = r.id_sesion
      and n.id <> r.id
      and n.fecha_hasta is not null
      and n.created_at > r.created_at
  );

update public.osi_sesion s
set reagenda_count = c.n
from (
  select id_sesion, count(*)::smallint as n
  from public.osi_sesion_reagenda
  group by id_sesion
) c
where s.id = c.id_sesion
  and s.reagenda_count is distinct from c.n;
