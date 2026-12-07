# Performance: búsqueda, filtros y paginación

## 1. Problema detectado

Con los datos de volumen del PR 0 (10 sedes, 300 espacios y 5000 reservas), los
endpoints de listado devolvían **todo** en cada request:

- `GET /espacios` respondía ~100 KB (304 espacios visibles para un admin).
- `GET /reservas` respondía ~1,2 MB (5000 reservas).

Además, las consultas de orden y de disponibilidad no tenían índices dedicados:
ordenar por `nombre`, filtrar por `estado`/`tipo`/`capacidad` y cruzar reservas
por `fecha`/`estado` obligaba a recorrer tablas completas.

El frontend web y la app móvil tampoco tenían forma de pedir "solo la primera
página": mostraban todo de una vez, lo que en móvil significa descargar y
renderizar miles de filas.

## 2. Análisis

Se midió con `EXPLAIN (ANALYZE, BUFFERS)` sobre la base de desarrollo con el
volumen cargado y con `VACUUM ANALYZE` previo. Para comparar de forma honesta,
se ejecutaron las mismas consultas dentro de una transacción que eliminaba los
4 índices nuevos y luego hacía `ROLLBACK` (así no se alteró el esquema real).

### Antes (sin los índices nuevos)

| Consulta | Plan principal | Tiempo de ejecución |
|---|---|---|
| Espacios del admin, página 1 (20) | `Seq Scan` + `Sort` | 0,318 ms |
| Reservas del admin, página 1 (20) | `Seq Scan` + `Sort` | 2,621 ms |
| Disponibilidad (conteo) | `Seq Scan` sobre espacios | 0,605 ms |
| Filtro de texto `ILIKE '%Sala%'` | `Seq Scan` | 0,173 ms |

### Después (con los índices del PR)

| Consulta | Plan principal | Tiempo de ejecución |
|---|---|---|
| Espacios del admin, página 1 (20) | `Index Scan` por `nombre` | 0,055 ms |
| Reservas del admin, página 1 (20) | `Index Scan Backward` por `(fecha, estado)` | 0,152 ms |
| Disponibilidad (conteo) | `Bitmap Index Scan` por `(fecha, estado)` | 0,223 ms |
| Filtro de texto `ILIKE '%Sala%'` | `Seq Scan` (no usa el índice) | 0,180 ms |

Lectura simple:

- El orden por nombre pasa de recorrer y ordenar toda la tabla a leer el índice
  en el orden correcto (de ~0,32 ms a ~0,06 ms).
- El listado de reservas por fecha deja de ordenar 5000 filas (de ~2,6 ms a
  ~0,15 ms).
- El filtro de disponibilidad usa el índice de reservas por fecha en lugar de
  recorrer la tabla completa.
- El filtro de texto **no mejora con un índice btree** porque `ILIKE '%texto%'`
  tiene comodín al inicio. Para este volumen el `Seq Scan` sigue siendo rápido
  (~0,18 ms). Si el catálogo creciera mucho, la alternativa sería un índice
  `pg_trgm` (GIN) sobre `nombre`; se deja documentado como mejora futura para no
  agregar complejidad innecesaria ahora.

### Tamaño de respuesta y tiempo HTTP (medido con `curl` en local)

Cada fila es el promedio de 5 requests consecutivas contra el servidor de
desarrollo (Rails + PostgreSQL locales, sin caché de HTTP).

| Endpoint | Respuesta | Tamaño | Tiempo promedio |
|---|---|---|---|
| `GET /espacios` (completo) | 304 ítems | 99 957 bytes | ~0,048 s |
| `GET /espacios?page=1&per_page=20` | 20 ítems | 6 536 bytes | ~0,010 s |
| `GET /reservas` (completo) | 5000 ítems | 1 209 210 bytes | ~0,670 s |
| `GET /reservas?page=1&per_page=20` | 20 ítems | 4 833 bytes | ~0,011 s |

En espacios, la respuesta paginada es ~15 veces más liviana. En reservas es
~250 veces más liviana y ~60 veces más rápida de extremo a extremo.

### Medición con Postman — Collection Runner (30 iteraciones)

Medición realizada el 06-12-2026 con el **Collection Runner de Postman**: 30 iteraciones por request, sin delay, sobre la misma base local cargada con `kleino:volumen` (10 sedes, 300 espacios, 5000 reservas) y con el mismo usuario (`volumen.admin@kleino.cl`).

- **Entorno:** Rails 8.1 en modo development y PostgreSQL 16, ambos en Docker (Ruby 3.3.14).
- **Antes:** rama `main` (commit `9aa5687`), carpeta "01 · Medición base (ANTES)".
- **Después:** esta rama, con la migración de índices aplicada, carpeta "02 · Medición después".
- Cada endpoint se corrió **por separado**, para que el "Avg. Resp. Time" del Runner corresponda a un solo request. El login se hizo una vez a mano antes de cada serie, porque `POST /session` tiene `rate_limit` (10 intentos cada 3 minutos) y con 30 iteraciones responde 429, que es el comportamiento esperado.

| Endpoint | Antes | Después | Cambio |
|---|---|---|---|
| `GET /reservas` → `GET /reservas?page=1&per_page=20` | 713 ms | 31 ms | −96 % (~23× más rápido) |
| `GET /espacios` → `GET /espacios?page=1&per_page=20&q=sala&tipo=sala_reunion&capacidad_min=4` | 77 ms | 24 ms | −69 % |
| Disponibilidad `GET /espacios?fecha=…&hora_inicio=…&hora_fin=…` (nuevo) | — | 73 ms | referencia |

Todas las corridas válidas terminaron con 30/30 iteraciones y 0 fallos. Evidencia: `docs/postman/capturas/historial-corridas.png`, el historial del Runner con las iteraciones, los fallos y el promedio de cada corrida.

**Lectura de los resultados:** en el log de Rails del "antes", cada `GET /reservas` tardaba ~560 ms en serializar las 5000 filas a JSON ("Views") y solo ~8 ms en PostgreSQL ("ActiveRecord"). El cuello de botella era devolver todo en una sola respuesta; por eso la paginación explica casi toda la mejora, y los índices aportan en el orden y los filtros. En `GET /espacios`, el "después" además aplica filtros, así que parte de la mejora viene de devolver menos filas.

## 3. Solución aplicada

1. **Query object con filtros** (`app/queries/espacios/buscar_query.rb`):
   - `q` busca por nombre sin distinguir mayúsculas (`ILIKE`, escapando `%` y `_`).
   - `tipo`, `sede_id`, `capacidad_min` filtran columnas.
   - `fecha` + `hora_inicio` + `hora_fin` dejan solo espacios activos, dentro de
     su horario de apertura y sin reservas que se crucen. La consulta de
     solapamiento se reutiliza desde `Reservas::DisponibilidadQuery`.
   - Sigue recibiendo el `policy_scope` de Pundit: los permisos no cambian.

2. **Paginación opt-in** (`app/controllers/concerns/paginacion.rb`):
   - Si el cliente **no** envía `page` ni `per_page`, el endpoint mantiene el
     listado completo (compatibilidad con web/móvil actuales).
   - Si envía `page` o `per_page`, se pagina (máximo 100 por página) y se
     informan `X-Total-Count`, `X-Page` y `X-Per-Page`.
   - El cuerpo sigue siendo un arreglo JSON, así no se rompe ningún cliente.
   - CORS expone esos headers (`expose`) para que el frontend web pueda leerlos.

3. **Índices** (`db/migrate/20261205130000_add_indices_para_busqueda.rb`):
   - `espacios(nombre)` para el orden del listado.
   - `espacios(estado, tipo)` para el filtro combinado.
   - `espacios(capacidad)` para `capacidad_min`.
   - `reservas(fecha, estado)` para disponibilidad y orden por fecha.

4. **Detección de N+1** con Bullet en desarrollo
   (`config/environments/development.rb`). Bullet no reportó N+1 en estos
   endpoints porque las respuestas actuales no serializan asociaciones: se
   devuelven solo columnas del modelo principal. La gema queda activa para
   detectar el problema cuando se agreguen asociaciones a las respuestas.

5. **Clientes**:
   - Web (`frontend/src/pages/Espacios.jsx`): barra de filtros, paginación
     "Anterior/Siguiente" y contador usando `X-Total-Count`.
   - Móvil (`mobile/src/screens/EspaciosScreen.js`): filtros, scroll con
     "Cargar más" y contador; `client.js` gana la opción `withMeta` para leer
     los headers de paginación.

## 4. Cómo reproducir las mediciones

```bash
# 1. Cargar volumen (idempotente) con la contraseña en variable de entorno
KLEINO_VOLUMEN_PASSWORD="tu-clave-local" bin/rails kleino:volumen

# 2. Levantar el servidor
bin/rails server -p 3000

# 3. Medir tamaño y tiempo (repetir 5 veces y promediar)
curl -s -o /dev/null -w "bytes=%{size_download} time=%{time_total}s\n" \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/espacios?page=1&per_page=20"

# 4. Ver el plan de la base de datos
bin/rails runner 'puts ActiveRecord::Base.connection.select_values(
  "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM espacios ORDER BY nombre LIMIT 20"
).join("\n")'
```

La colección de Postman tiene la carpeta **"01 · Medición base (ANTES)"**
(requests sin paginación) y la carpeta **"02 · Medición después (PR 2 y PR 3)"**
(requests con `page` y `per_page`) para comparar en la defensa.

## 5. Decisiones y límites

- **Paginación opcional, no obligatoria:** se priorizó no romper clientes
  existentes. El costo es que un cliente antiguo todavía puede pedir todo; la
  web y el móvil ya piden paginado.
- **`ILIKE '%texto%'` no usa índice btree:** aceptable para 300 espacios. Si el
  volumen crece, evaluar `pg_trgm`.
- **`COUNT(*)` para `X-Total-Count`:** recorre las filas que cumplen el filtro.
  Con estos volúmenes es despreciable; en tablas enormes se podría cachear o
  usar una estimación.
- **Sin cambios en permisos:** los filtros se aplican **después** del
  `policy_scope`, así que un admin sigue viendo solo sus sedes y un usuario
  solo los espacios activos.
