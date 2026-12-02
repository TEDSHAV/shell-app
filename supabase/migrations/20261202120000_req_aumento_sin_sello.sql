-- El aumento de costos de una externa deja de ser un sello.
-- El nivel sigue en aumento_costos_analisis. pendiente y rechazada
-- vuelven a no_aplica para que Administración las tramite.
-- aprobada se conserva como dato histórico.

update public.requisiciones
set aumento_costos_estatus = 'no_aplica'
where deleted_at is null
  and aumento_costos_estatus in ('pendiente', 'rechazada');
