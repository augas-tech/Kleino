# Colección Postman — Tarea 3 (Performance)

Esta carpeta contiene la colección y el entorno para medir el rendimiento de la API
**antes** y **después** de las optimizaciones de la Tarea 3. No contiene contraseñas.

## 1. Preparar datos de volumen

En la raíz del repo (API Rails):

```bash
KLEINO_VOLUMEN_PASSWORD='una-clave-local' bin/rake kleino:volumen
```

La tarea es idempotente: se puede correr varias veces sin duplicar datos.
Crea ~10 sedes, ~300 espacios y ~5.000 reservas válidas, más un administrador
(`volumen.admin@kleino.cl`) dueño de todas las sedes de volumen.

## 2. Levantar la API

```bash
bin/rails server
```

La API queda en `http://localhost:3000`.

## 3. Importar en Postman

1. Importar `Kleino-Tarea3.postman_collection.json`.
2. Importar `Kleino-Tarea3.postman_environment.json`.
3. Seleccionar el entorno **"Kleino local — sin secretos"**.
4. Editar el entorno y escribir la misma contraseña que usaste en
   `KLEINO_VOLUMEN_PASSWORD` en la variable `password`.
   **No guardes ni commitees ese cambio**: el archivo del repo debe quedar con la
   contraseña vacía.

## 4. Medir el "ANTES" (obligatorio antes de optimizar)

1. En Postman, seleccionar la colección **Kleino — Tarea 3 (Performance)**.
2. Clic en **Run** (Collection Runner).
3. Elegir la carpeta **"01 · Medición base (ANTES)"**.
4. Configurar:
   - **Iterations:** `30` (o más, por ejemplo 50).
   - **Delay:** `0` ms.
   - **Data:** ninguna.
   - **Save responses:** opcional (útil para adjuntar evidencia).
5. Ejecutar. La carpeta hace, en orden: login (guarda el token), `GET /espacios`
   y `GET /reservas`.
   El login se ejecuta **una sola vez por corrida**: las iteraciones siguientes
   reutilizan `{{token}}` y omiten el request de login (con `pm.execution.skipRequest()`),
   así 30 iteraciones no chocan con el límite de 10 intentos de login cada 3 minutos.
   Si un request devuelve 401, la colección borra `{{token}}` y el siguiente login
   vuelve a pedirlo. Requiere Postman 10+ (o `newman` 6+).
6. Guardar **capturas** de:
   - La pantalla de resumen del Runner con el **tiempo de respuesta promedio**
     de cada request.
   - El detalle de `GET /espacios` y `GET /reservas` (pestaña de tiempos).
   - La consola o el panel donde se vea que el login devolvió un token.

> El "ANTES" se mide sobre `main` (o sobre esta rama, que no cambia la API).
> No ejecutar la carpeta "02 · Medición después" hasta que existan los endpoints
> de los PR 2 y 3.

## 5. Medir el "DESPUÉS"

Cuando estén mergeados el PR 2 (filtros + paginación) y el PR 3 (métricas):

1. Repetir los pasos 3 y 4, pero eligiendo la carpeta
   **"02 · Medición después (PR 2 y PR 3)"**.
2. Usar los **mismos datos** y el **mismo número de iteraciones** que en el "ANTES".
3. Guardar las mismas capturas.

## 6. Variables de la colección

| Variable | Uso |
|---|---|
| `baseUrl` | URL de la API (`http://localhost:3000`) |
| `token` | Lo llena el login automáticamente |
| `fecha`, `hora_inicio`, `hora_fin` | Filtro de disponibilidad (PR 2) |
| `desde`, `hasta` | Rango de fechas de métricas (PR 3) |

## 7. Qué NO hacer

- No commitear el entorno con la contraseña escrita.
- No inventar tiempos: las mediciones las corre una persona real y se guardan
  las capturas.
- No medir con la base vacía: sin volumen, la diferencia entre "antes" y
  "después" no es representativa.
