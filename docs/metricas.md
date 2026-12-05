# Panel de métricas

## Qué hace

`GET /metricas` devuelve un resumen agregado de las sedes del administrador
autenticado para un rango de fechas. La web lo muestra en el panel
(`frontend/src/pages/Dashboard.jsx`) y el móvil en la pestaña **Resumen**
(`mobile/src/screens/ResumenScreen.js`), visible solo para administradores.

## Permisos

- Sin sesión: **401**.
- Usuario con rol `usuario`: **403** (`MetricaPolicy#index?`).
- Administrador: **200**, pero solo con datos de las sedes donde
  `sedes.propietario_id = usuario.id`.

El filtro por propietario se aplica en todas las consultas del query object
`app/queries/metricas/resumen_query.rb`. Un administrador no puede ver las
métricas de sedes ajenas aunque conozca su `id`.

## Parámetros

| Parámetro | Formato | Obligatorio | Por defecto |
|---|---|---|---|
| `desde` | `YYYY-MM-DD` | No | Primer día del mes actual |
| `hasta` | `YYYY-MM-DD` | No | Último día del mes actual |

Si el formato es inválido o `hasta < desde`, responde **422** con un mensaje
claro.

## Respuesta

```json
{
  "desde": "2026-12-01",
  "hasta": "2026-12-31",
  "dias": 31,
  "totales": {
    "sedes": 10,
    "espacios": 300,
    "reservas": 2430,
    "canceladas": 243,
    "horas_reservadas": 1944.0
  },
  "reservas_por_estado": {
    "pendiente": 486,
    "aprobada": 1215,
    "rechazada": 243,
    "cancelada": 243,
    "completada": 243
  },
  "top_espacios": [
    { "espacio_id": 42, "nombre": "Espacio Volumen 038", "sede": "Sede Volumen 02", "reservas": 9 }
  ],
  "ocupacion_por_sede": [
    {
      "sede_id": 11,
      "nombre": "Sede Volumen 09",
      "espacios": 30,
      "reservas": 195,
      "horas_reservadas": 195.0,
      "horas_disponibles": 11160.0,
      "ocupacion": 0.0175
    }
  ]
}
```

## Cómo se calcula

- **Reservas por estado:** `GROUP BY estado` sobre las reservas del rango.
- **Top espacios:** los 5 espacios con más reservas en el rango.
- **Horas reservadas:** suma de `hora_fin - hora_inicio` de las reservas que
  ocupan cupo (se excluyen `cancelada` y `rechazada`).
- **Horas disponibles:** por cada espacio se usan sus horas de apertura; si no
  tiene horario definido se asumen 8 horas diarias. Luego se multiplica por los
  días del rango.
- **Ocupación:** `horas_reservadas / horas_disponibles`. Es un porcentaje entre
  0 y 1 que la web y el móvil muestran como `%`.

Todas las agregaciones se hacen en PostgreSQL (no se cargan miles de filas en
Ruby), así el endpoint responde rápido incluso con los datos de volumen.

## Cómo probarlo

```bash
# Login de un administrador (el token solo se devuelve al cliente móvil)
TOKEN=$(curl -s -X POST http://localhost:3000/session \
  -H "Content-Type: application/json" \
  -H "X-Client: mobile" \
  -d '{"email_address":"admin@ejemplo.cl","password":"tu-clave"}' \
  | ruby -rjson -e 'puts JSON.parse(STDIN.read)["token"]')

# Métricas del mes actual
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/metricas

# Rango explícito
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/metricas?desde=2026-12-01&hasta=2026-12-31"
```

## Decisiones

- **Una sola ronda de consultas:** se evita traer todas las reservas a Ruby para
  contarlas; se usan `GROUP BY` y `SUM`.
- **Rango opcional:** sin parámetros el panel funciona de inmediato con el mes
  actual; el usuario puede ajustar el periodo.
- **Ocupación con supuesto explícito:** si un espacio no define horario se
  asumen 8 horas/día. Queda documentado para que el número sea interpretable.
- **Sin datos sensibles:** solo se exponen conteos y nombres de espacios/sedes,
  nunca correos de usuarios ni reservas individuales.
