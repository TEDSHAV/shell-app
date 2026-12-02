# TED: sidebar y navegación

Decisión de vistas. No cambia código. La maqueta del sidebar está en el
canvas
[Sidebar de TED](/Users/rosamalave/.cursor/projects/Users-rosamalave-MEGA-ROSA-TRABAJO-SHA-SGestion/canvases/ted-flujo-vistas.canvas.tsx).

Ámbito: app TED en Shell. El sidebar de hoy sale de `config/apps.ts`:
grupos Planificación y Objetivos, más Usuarios, Notificaciones y
Requisiciones.

## Sidebar

Gerencia conserva Objetivos como vista propia. Ahí se plasma el mes:
redactar, ordenar y emitir. Mes no la reemplaza. Mes muestra lo ya
emitido para que TED cuelgue tareas.

**Gerencia ve**

| Entrada | Qué es |
| --- | --- |
| Objetivos | El editor del mes. Es la puerta de entrada, como hoy |
| Mes | Lo emitido y las tareas que TED colgó. Solo lectura |
| Cierre | Compromiso y Plus. Solo lectura |

**TED ve**

| Entrada | Qué es |
| --- | --- |
| Objetivos | La misma vista, en lectura |
| Bandeja | El inbox de tickets |
| Mes | Cubrir y el kanban. Aquí se crean y se cuelgan las tareas |
| Cierre | El informe del mismo mes |

**Estructura** (solo TED)

| Entrada | Qué es | Quién |
| --- | --- | --- |
| Apps y pendientes | Avance por app y lo que no está en el mes. Es la pantalla de este grupo | TED |
| Versiones | Una sola lista. Hoy hay dos: plan y objetivos | TED |
| Correos del plan | La configuración que hoy cuelga de Objetivos | TED |

Apps y pendientes no va al lado de Mes. Se abre al desplegar Estructura.

Al entrar, gerencia cae en Objetivos. TED cae en Mes. Si el plan no está
emitido, Mes avisa y no deja cubrir.

## Qué comparten las pantallas

Objetivos, Mes y Cierre comparten el mes elegido. Cambiar diciembre en
uno lo cambia en los otros.

Bandeja no tiene mes. Es el historial de todos los tickets.

Estructura tampoco usa el mes como marco. La acción dice «Llevar a
diciembre» y toma el mes que esté abierto en Mes.

## Flujo

1. Gerencia escribe el mes en Objetivos y lo emite. Esas fichas pasan a
   la columna izquierda de Mes.
2. Alguien pide algo y el ticket aparece arriba en Bandeja.
3. TED lo cierra, lo marca no procede, o lo lleva al mes. En los dos
   primeros casos el ticket baja tachado. Al mes abre la ficha (objetivo
   o Plus, persona, fecha) y deja la tarea en Mes. El ticket también
   queda tachado, con enlace a esa tarea.
4. En Mes se crean y se cuelgan el resto de las tareas. El switch por
   objetivo o por estado no cambia de pantalla.
5. Si el pendiente ya se conocía y no es de este mes, está en
   Estructura → Apps y pendientes. Llevar a diciembre usa la misma ficha
   y abre Mes. La fila deja de ser pendiente y pasa a decir «en
   diciembre».
6. Cierre lee el mismo mes. Abrir una tarea del cierre vuelve a Mes.
   Lo que sigue solo en Estructura no entra en el porcentaje.

## Lo que sale del sidebar

Vista general, Tareas, Inbox tickets, Cubrir e Informe. Objetivos se
queda. El catálogo app → módulo no se borra: es lo que lee Apps y
pendientes.

## Plan de implementación

Rama de trabajo: `feat/ted`, sacada de `main`. `feat/pruebas` está detrás
de `main` y no tiene commits propios. El pase a `feat/pruebas` se hace
cuando esta rama esté bien, y no antes. No se pushea ni se mezcla solo.

Cada fase deja el sidebar usable. No se borra una pantalla vieja hasta
que la nueva cubre su camino.

### 1. Sidebar y rutas, sin rehacer pantallas

Archivo: `config/apps.ts`. Las rutas de hoy se reetiquetan.

| Sidebar | Ruta de esta fase | Quién |
| --- | --- | --- |
| Objetivos | `/ted/planificacion/objetivos` | Gerencia escribe. TED lee |
| Bandeja | `/ted/planificacion/tickets` | TED |
| Mes | `/ted/planificacion/cubrir` | TED escribe. Gerencia lee |
| Cierre | `/ted/planificacion/informe` | Los dos |
| Estructura → Apps y pendientes | `/ted/planificacion` | TED |
| Estructura → Versiones | las dos listas actuales, con nombre distinto | TED |
| Estructura → Correos del plan | `/ted/planificacion/objetivos/configuracion` | TED |

Salen del sidebar: Vista general, Tareas, Inbox, Cubrir, Informe. Sus
URLs siguen y, en esta fase, Mes y Cierre son esas páginas con otro
nombre. `/ted` para gerencia sigue yendo a Objetivos. `/ted` para TED
sigue en el tablero de accesos; el trabajo del mes se abre por el
sidebar.

### 2. Bandeja

`features/tickets`: pendientes arriba; respondidos abajo, tachados, sin
borrarlos. El modal queda en tres acciones. Cerrar y No procede piden
texto. Al mes abre la ficha de tarea ya rellena (objetivo o Plus,
persona, fecha) y deja de usar el trimestre de `promote_ticket`.

### 3. Mes

Página nueva `app/(shell)/ted/planificacion/mes`. Reusa la carga de
Cubrir. Izquierda: objetivos emitidos con descripción. Derecha: kanban.
Switch por objetivo (defecto) o por estado (Planificado, En proceso,
Completado). Plus es columna. Crear y vincular tarea sale de lo que ya
hace Cubrir. El mes de la URL (`?mes=`) es el mismo de Objetivos y Cierre.

### 4. Cierre

`/ted/planificacion/cierre` monta el informe actual. Abrir una tarea
vuelve a Mes. El cálculo de Compromiso y Plus no se toca.

### 5. Apps y pendientes

Dentro de Estructura, sobre el catálogo que ya carga la vista general.
Arriba, avance por app. Abajo, módulos y tareas que no cubren un
objetivo del mes abierto. Llevar a ese mes usa la ficha de la fase 2.
Lo ya colgado no se lista como pendiente.

### 6. Cierre de la rama

Cuando Mes, Cierre y Apps y pendientes estén en uso, el sidebar apunta
a las rutas nuevas y Cubrir, Informe y Vista general redirigen. Recién
ahí se pasa `feat/ted` a `feat/pruebas`.

## Lo que no se mueve

- Emitir el plan sigue siendo el corte.
- Compromiso es el promedio de objetivos. Plus es el trabajo del mes
  sin objetivo.
- El origen de la tarea no sustituye al objetivo.
- Usuarios, Notificaciones y Requisiciones quedan en sus grupos.
