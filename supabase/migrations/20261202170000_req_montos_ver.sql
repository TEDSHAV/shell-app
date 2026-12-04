-- Ver el nivel, de dónde sale el extra y la trazabilidad del dinero.
-- Se cuelga en gerencia y en el operador TED. Otras personas lo reciben
-- asignando el permiso en TED → Accesos.

insert into authprisma.permissions (slug, descripcion)
values (
  'requisiciones:montos:ver',
  'Ver el nivel de la requisición, de dónde sale el extra y la trazabilidad del dinero.'
)
on conflict (slug) do update set
  descripcion = excluded.descripcion;

insert into authprisma.role_permissions (role_id, permission_id)
select r.id, p.id
from authprisma.roles r
join authprisma.apps a on a.id = r.app_id and a.slug = 'ted'
join authprisma.permissions p on p.slug = 'requisiciones:montos:ver'
where r.slug in ('gerencia', 'ted')
on conflict do nothing;
