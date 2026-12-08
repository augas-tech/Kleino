# Kleino

Plataforma para reservar espacios compartidos (salas de estudio, salas de
reuniones, laboratorios, canchas) sin depender de planillas de Excel, grupos
de WhatsApp o correos cruzados. Permite ver disponibilidad, crear y cancelar
reservas, y evita que dos personas reserven el mismo espacio a la misma hora.

Proyecto del ramo **Computación Web y Móvil (INFO8)**, UTEM:
Tarea 1 (API y web), Tarea 2 (app móvil, roles y autorización) y
**Tarea 3 (evolución, calidad y DevOps)**.

- Repositorio: <https://github.com/augas-tech/Kleino>
- Web: <https://kleino.frubilarz.cl>
- API: <https://apikleino.frubilarz.cl> (`/health`)

## Problema que resuelve

En universidades, coworks y organizaciones los espacios compartidos se
reservan con Excel, cuadernos, WhatsApp o correo. Eso produce **dobles
reservas**, falta de visibilidad, pérdida de tiempo y ninguna estadística de
uso. Kleino centraliza la gestión con dos tipos de usuario:

- **Administrador:** administra sus sedes y espacios y cancela reservas de sus espacios.
- **Usuario registrado:** busca espacios, reserva, cancela y consulta sus reservas.

## Estado del proyecto

Verificado contra `main` al 07-12-2026 (cierre de la Tarea 3).

| Área | Estado |
|---|---|
| API Rails + PostgreSQL, auth, CRUD de Sedes, Espacios y Reservas | ✅ |
| Web React + Vite | ✅ |
| Roles y autorización con Pundit (401/403) | ✅ (Tarea 2) |
| Token Bearer para móvil | ✅ (Tarea 2) |
| App móvil React Native (7 pantallas, flujo usuario y admin) | ✅ (Tarea 2) |
| Tests: 112 backend (Minitest) + 38 móvil (Jest) | ✅ |
| CI en GitHub Actions: lint, seguridad, tests y build (PR #39) | ✅ |
| ESLint en web y móvil (PR #39) | ✅ |
| Login web sincronizado con `AuthContext` (PR #38) | ✅ |
| `production` desplegada | ✅ deploy #5 (Jenkins) sobre `b1dad57`; lo posterior es solo documentación |
| Verificación contra producción (08-12-2026) | ✅ [`docs/evidencia/verificacion-produccion.txt`](docs/evidencia/verificacion-produccion.txt) |
| Funcionalidades avanzadas (≥ 2) | ✅ Búsqueda, filtros y paginación (PR #44) + panel de métricas (PR #45) |
| Mejora arquitectónica documentada | ✅ [`docs/arquitectura-mejora.md`](docs/arquitectura-mejora.md) |
| Optimización de performance medida con Postman (`docs/postman/`) | ✅ 30 iteraciones antes/después ([`docs/performance.md`](docs/performance.md)) |
| Checklist de seguridad con evidencia (`docs/`) | ✅ [`docs/seguridad.md`](docs/seguridad.md) |

## Arquitectura

```
React (Vite)  ──HTTP/JSON, cookie de sesión──┐
  kleino.frubilarz.cl                         ├──>  Rails 8.1 (API only)  ──>  PostgreSQL
React Native (Expo) ──HTTP/JSON, Bearer──────┘     apikleino.frubilarz.cl
```

Es un **monorepo**: la API está en la raíz, la web en `frontend/` y la app
móvil en `mobile/`. Web y móvil comparten el mismo backend y la misma base de
datos; **no hay un backend aparte para el móvil**.

```
.
├── app/, config/, db/, test/   API Rails (controllers, models, policies Pundit)
├── frontend/                   Web React + Vite (Dockerfile, nginx.conf)
├── mobile/                     App React Native con Expo (src/, __tests__/, eas.json)
├── Dockerfile                  Imagen de la API
├── Jenkinsfile                 Pipeline de despliegue (Jenkins)
└── .github/workflows/ci.yml    Pipeline de CI (GitHub Actions)
```

- **Web:** sesión con **cookie firmada** `session_id` (`httponly`, `SameSite=Lax`,
  `secure` en producción). El frontend usa `fetch` con `credentials: "include"`.
- **Móvil:** token **opaco** (`has_secure_token`, no es JWT) enviado en
  `Authorization: Bearer <token>`. Se guarda con `expo-secure-store`; ante un
  `401` la app lo borra y vuelve al login.
- El concern `Authentication` resuelve la sesión por cookie **o** Bearer.
- **CORS** solo para orígenes explícitos y con `credentials: true` (no se puede usar `*`).

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Backend | Ruby 3.3.14, Rails 8.1 (`api_only`), Pundit, bcrypt, rack-cors, Puma + Thruster |
| Base de datos | PostgreSQL |
| Web | React 18, Vite, React Router, Tailwind CSS |
| Móvil | Expo, React Native, React Navigation, `expo-secure-store` |
| Tests | Minitest (backend), Jest + React Native Testing Library (móvil) |
| Calidad y seguridad | RuboCop (Omakase), ESLint, Brakeman, bundler-audit, npm audit |
| CI/CD | GitHub Actions (CI) + Jenkins + Docker (deploy desde `production`) |
| Gestión | Jira (clave `SCRUM`, etiqueta `Kleino`) |

## Modelo de datos

| Tabla | Columnas relevantes | Reglas |
|---|---|---|
| `users` | `email_address` (único), `password_digest`, `rol` (default `usuario`) | CHECK `rol ∈ {usuario, administrador}`; contraseña ≥ 8 caracteres |
| `sessions` | `user_id`, `ip_address`, `user_agent`, `token` (único) | Sirve a la cookie web y al Bearer móvil |
| `sedes` | `nombre` (obligatorio), `direccion`, `propietario_id` → `users` | No se borra una sede con espacios |
| `espacios` | `nombre`, `tipo`, `capacidad` (> 0), `ubicacion`, `descripcion`, `estado` (`activo`/`inactivo`), `sede_id`, `hora_apertura`, `hora_cierre` | CHECK de capacidad y de horario coherente; no se borra un espacio con reservas |
| `reservas` | `user_id`, `espacio_id`, `fecha`, `hora_inicio`, `hora_fin`, `estado` (`pendiente`/`aprobada`/`rechazada`/`cancelada`/`completada`) | Índice `(espacio_id, fecha)` |

Relaciones: `User 1─N Reserva N─1 Espacio N─1 Sede N─1 User (propietario)` y `User 1─N Session`.

Reglas de negocio validadas en `Reserva`: fecha no pasada, `hora_fin` posterior a
`hora_inicio`, espacio activo, dentro del horario del espacio y **sin solapamiento**
con otra reserva del mismo espacio y fecha.

> La tabla se llama `users` (no `usuarios`) porque así la genera la autenticación
> nativa de Rails 8. `Sede` se agregó como evolución del modelo de la Tarea 0.

## Roles y permisos

La autorización se verifica **en la API** con Pundit (`verify_authorized`, deniega
por defecto). Sin sesión o token: `401`. Sin permiso: `403`.

| Acción | Administrador | Usuario registrado |
|---|---|---|
| Ver sedes | Sí | Sí |
| Crear sede | Sí | 403 |
| Editar o eliminar sede | Solo si es el propietario | 403 |
| Ver espacios | Activos + todos los de **sus** sedes | Solo `activo` |
| Crear espacio | Solo en sus sedes | 403 |
| Editar o eliminar espacio | Solo de sus sedes | 403 |
| Crear reserva | No (403) | Sí (espacio activo, en horario, sin solapamiento) |
| Ver reservas | Las de los espacios de sus sedes | Solo las propias |
| Editar o eliminar reserva | No | Solo las propias |
| Cancelar reserva | Las de sus espacios | Las propias |
| Sin sesión | 401 | 401 |

El registro (`POST /registration`) crea **siempre** un usuario normal aunque se envíe `rol`.

## API

Convenciones: parámetros **planos** en JSON; `401 {"error":"Debes iniciar sesión"}`,
`403 {"error":"No tienes permiso para realizar esta acción"}`,
`404 {"error":"Recurso no encontrado"}`, `422 {"errors":[...]}` y `429` por exceso
de intentos (login: 10 intentos cada 3 minutos).

### Públicos

| Método | Ruta | Notas |
|---|---|---|
| `POST` | `/registration` | `email_address`, `password`, `password_confirmation`. `201` / `422` |
| `POST` | `/session` | Login. Con header `X-Client: mobile` responde `{user, token}` sin cookie |
| `POST` / `GET` / `PATCH` | `/passwords`, `/passwords/:token/edit`, `/passwords/:token` | Recuperación de contraseña |
| `GET` | `/health`, `/up` | Health checks (Jenkins) |

### Con sesión (cookie o Bearer)

| Método | Ruta | Notas |
|---|---|---|
| `GET` / `DELETE` | `/session` | Usuario actual (incluye `rol`) / logout |
| `GET` / `POST` | `/sedes` | |
| `GET` / `PATCH` / `PUT` / `DELETE` | `/sedes/:id` | Borrar falla `422` si tiene espacios |
| `GET` / `POST` | `/espacios` | `GET` acepta búsqueda, filtros y paginación (ver abajo) |
| `GET` / `PATCH` / `PUT` / `DELETE` | `/espacios/:id` | Borrar falla `422` si tiene reservas |
| `GET` / `POST` | `/reservas` | `GET` devuelve solo lo que el usuario puede ver; acepta `page` y `per_page` |
| `GET` / `PATCH` / `PUT` / `DELETE` | `/reservas/:id` | `422` si se solapa; `404` si es ajena |
| `PATCH` | `/reservas/:id/cancelar` | Cancela una reserva |
| `GET` | `/metricas` | Resumen para administradores; `desde` y `hasta` (`YYYY-MM-DD`) |

> `hora_inicio` y `hora_fin` se envían como `"HH:MM"`, pero la API los devuelve como
> ISO con fecha ficticia (`2000-01-01T10:00:00.000Z`), que es como Rails serializa
> columnas `time`. Al mostrarlos hay que quedarse con `HH:MM`.

### Búsqueda, filtros y paginación (`GET /espacios`)

| Parámetro | Efecto |
|---|---|
| `q` | Texto en el nombre (sin distinguir mayúsculas) |
| `tipo` | `sala_reunion`, `sala_estudio`, `laboratorio`, `cancha`, … |
| `sede_id` | Solo espacios de esa sede |
| `capacidad_min` | Capacidad mayor o igual al valor |
| `fecha` + `hora_inicio` + `hora_fin` | Solo espacios libres en ese bloque (`HH:MM`) |
| `page` + `per_page` | Paginación opt-in (máx. 100). Sin `page` se mantiene el listado completo |

Las respuestas paginadas informan `X-Total-Count`, `X-Page` y `X-Per-Page`.
La web (`frontend/src/pages/Espacios.jsx`) y el móvil usan estos parámetros.
El detalle de la medición está en [`docs/performance.md`](docs/performance.md).

Ejemplos con `curl`:

```bash
curl -i -c jar -H "Content-Type: application/json" -d '{"email_address":"docente@kleino.cl","password":"<clave de seeds>"}' localhost:3000/session
```

```bash
curl -i -b jar localhost:3000/espacios
```

Login como móvil (devuelve token):

```bash
curl -i -H "Content-Type: application/json" -H "X-Client: mobile" -d '{"email_address":"docente@kleino.cl","password":"<clave de seeds>"}' localhost:3000/session
```

## Aplicación web (`frontend/`)

Rutas: `/` (landing), `/login`, `/register` y, bajo sesión, `/app`, `/app/sedes`,
`/app/espacios` y `/app/reservas`. Cliente HTTP centralizado en `src/api.js`,
estado de sesión en `context/AuthContext.jsx` y `ProtectedRoute` para las rutas
privadas. Las acciones se muestran u ocultan según el rol.

## Aplicación móvil (`mobile/`)

Pantallas: Login, Espacios, EspacioDetalle, EspacioForm, ReservaForm,
MisReservas y Perfil. Cliente HTTP centralizado en `src/api/client.js`
(timeout de 10 s, header `X-Client: mobile`, Bearer y mensajes por 401/403/404/422/429).
El administrador ve espacios inactivos, crea y edita espacios y cancela reservas de
sus espacios. Más detalle en [`mobile/README.md`](mobile/README.md).

## Instalación y ejecución (Ubuntu)

Requisitos: Ruby 3.3.14 (`.ruby-version`), PostgreSQL, Bundler y Node.js 22.

### API

```bash
sudo apt install -y postgresql libpq-dev
```

```bash
sudo -u postgres createuser -s TU_USUARIO_LINUX
```

```bash
bundle install
```

```bash
bin/rails db:create db:migrate db:seed
```

```bash
bin/rails server
```

La API queda en `http://localhost:3000`. Si `db:create` da `role "..." does not
exist`, se arregla creando el rol en Postgres, **no** editando `config/database.yml`.

PostgreSQL en Docker (opcional):

```bash
docker run -d --name kleino-db -p 5433:5432 -e POSTGRES_PASSWORD=postgres postgres:16-alpine
```

### Web

```bash
cd frontend
```

```bash
cp .env.example .env
```

```bash
npm ci
```

```bash
npm run dev
```

Web en `http://localhost:5173`.

### Móvil

```bash
cd mobile
```

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npx expo start -c
```

`EXPO_PUBLIC_API_URL`: `http://10.0.2.2:3000` (emulador Android), `http://IP_DEL_PC:3000`
(teléfono en la misma WiFi, con `bin/rails server -b 0.0.0.0`) o
`https://apikleino.frubilarz.cl` (producción).

## Variables de entorno

| Variable | Dónde | Para qué | Valor en local |
|---|---|---|---|
| `DATABASE_URL` | API | Conexión a PostgreSQL | No hace falta si Postgres corre local con tu rol |
| `RAILS_MASTER_KEY` | API | Descifra `config/credentials` | Contenido de `config/master.key` (no se commitea) |
| `CORS_ORIGINS` | API | Orígenes web permitidos, separados por coma | Por defecto `http://localhost:5173` y `:5174` |
| `KLEINO_SEED_PASSWORD` | API (seeds) | Clave de los usuarios de prueba; si falta se genera una al azar | Cualquiera de 8 o más caracteres |
| `VITE_API_URL` | Web | URL de la API (Vite la incrusta al compilar) | `http://localhost:3000` (`frontend/.env.example`) |
| `EXPO_PUBLIC_API_URL` | Móvil | URL de la API | `http://10.0.2.2:3000` (`mobile/.env.example`) |

Los archivos `.env` están en `.gitignore`; solo se versionan los `.env.example`.

## Usuarios de prueba

`bin/rails db:seed` es idempotente y crea:

| Rol | Correo |
|---|---|
| Administrador | `admin@kleino.cl` |
| Usuario registrado | `docente@kleino.cl` |

La clave se define con `KLEINO_SEED_PASSWORD` (si falta, el seed genera una al azar y la imprime una sola vez; no se publica en el repo). En el deploy de `production` el stage **Seeds** asigna una clave aleatoria única a ambos usuarios y la imprime en la consola del build de Jenkins (`CLAVE DEMO (docente y admin): ...`); cambia en cada deploy. Esa clave **no está en el repositorio** y el docente no tiene acceso a Jenkins: el equipo la entrega al docente por un canal privado junto con la entrega y la muestra en la defensa. También crea "Sede Central" (propietario:
admin), "Sala de Reuniones A", "Cancha Techada" (08:00 a 20:00) y dos reservas de
ejemplo. Son credenciales **solo de prueba**.

## Tests, lint y seguridad

Los mismos chequeos corren en CI.

Backend (raíz):

```bash
bin/rails test
```

```bash
bin/rubocop
```

```bash
bin/brakeman --no-pager
```

```bash
bin/bundler-audit
```

Web (`frontend/`):

```bash
npm run lint
```

```bash
npm audit --audit-level=high
```

```bash
npm run build
```

Móvil (`mobile/`):

```bash
npm run lint
```

```bash
npm test
```

```bash
npm audit --audit-level=high
```

Con PostgreSQL en Docker:

```bash
DATABASE_URL=postgres://postgres:postgres@localhost:5433 bin/rails db:test:prepare test
```

## CI/CD

### Integración continua (GitHub Actions)

Workflow `.github/workflows/ci.yml`, se ejecuta en **cada push y en cada Pull
Request** (cancela la ejecución anterior si se empuja de nuevo a la misma rama).

| Job | Etapas |
|---|---|
| **Backend (Rails)** | Instalar Ruby y gems (con caché) → RuboCop → Brakeman → bundler-audit → `db:test:prepare` → `bin/rails test` (Postgres 16 como servicio) → `docker build` de la API |
| **Web (React + Vite)** | `npm ci` → ESLint → `npm audit --audit-level=high` → `npm run build` |
| **Móvil (React Native)** | `npm ci` → ESLint → Jest → `npm audit --audit-level=high` |

Si un job falla, el push o PR queda en rojo y no se mergea. Dependabot
(`.github/dependabot.yml`) abre PRs de actualización de dependencias; se mergean
solo con CI en verde.

### Despliegue (Jenkins + Docker)

| Servicio | Contenedor (host) | URL pública |
|---|---|---|
| API | `127.0.0.1:4102` | <https://apikleino.frubilarz.cl> |
| Web | `127.0.0.1:4105` | <https://kleino.frubilarz.cl> |

Job: <https://jenkins.frubilarz.cl/job/kleino/> (Multibranch Pipeline).

- **`main`**: rama de integración; todo entra por Pull Request.
- **`production`**: lo desplegado. Se actualiza mergeando `main` en `production`.
- En todas las ramas Jenkins corre: Checkout → Test DB (Postgres efímero) →
  Install deps → RuboCop → Brakeman + bundler-audit → tests → build de imagen
  de API y de web.
- Solo en `production`: Backend Deploy → Health Check (espera hasta 180 s a
  `/health`) → Frontend Deploy → Health Check → Seeds. El orden deja la web y la
  API arriba aunque la siembra falle.
- Cada rama usa su propio workspace (`/var/jenkins_home/workspace/kleino_<rama>_v2`)
  en el nodo integrado y los permisos se normalizan en un `finally`, aunque fallen
  los tests: así el checkout del build siguiente nunca queda bloqueado por archivos
  creados como `root`.
- El stage **Seeds** corre `db:seed` y luego rota la clave de `docente@kleino.cl` y
  `admin@kleino.cl`, imprimiéndola **una sola vez** en la consola del build
  (`CLAVE DEMO (docente y admin): ...`). La clave cambia en cada deploy, por eso el
  deploy final se hace una sola vez, al cierre, y recién después se entrega la clave
  al docente.
- Credenciales que Jenkins necesita para el deploy: `kleino-rails-master-key`
  (contenido de `config/master.key`) y `kleino-database-url` (`postgres://user:pass@host:5432`).

### Docker

API (el contenedor escucha en el puerto 80; `bin/docker-entrypoint` corre `rails db:prepare`):

```bash
docker build -t kleino .
```

```bash
docker run -d --name kleino -p 3000:80 -e RAILS_MASTER_KEY=<master.key> -e DATABASE_URL=postgres://user:pass@host:5432/kleino_production -e CORS_ORIGINS=http://localhost:5173 kleino
```

Web (`node:22-alpine` compila y `nginx` sirve; `VITE_API_URL` se fija al compilar):

```bash
docker build --build-arg VITE_API_URL=http://localhost:3000 -t kleino-frontend frontend/
```

```bash
docker run -d -p 5173:80 --name kleino-frontend kleino-frontend
```

## Seguridad

- Secretos fuera del repo: `config/master.key` y `.env*` ignorados; `credentials.yml.enc` va cifrado.
- Configuración por variables de entorno o Rails credentials.
- Validación de entrada: `params.permit` en cada controller, validaciones de modelo y CHECK constraints en PostgreSQL.
- Autenticación: `bcrypt`, cookie firmada `httponly`/`SameSite`/`secure`, Bearer guardado en SecureStore, límite de intentos en login.
- Autorización por rol y propietario con Pundit.
- Endpoints protegidos por defecto (solo se abren con `allow_unauthenticated_access`).
- HTTPS en producción (`force_ssl`, Nginx + Certbot).
- Análisis automático en CI: Brakeman, bundler-audit y `npm audit`.

## Evolución de la Tarea 3

### Funcionalidades avanzadas

1. **Búsqueda, filtros y paginación** (PR #44): `GET /espacios` acepta `q`,
   `tipo`, `sede_id`, `capacidad_min` y disponibilidad por `fecha` +
   `hora_inicio` + `hora_fin`; `GET /espacios` y `GET /reservas` paginan con
   `page`/`per_page` e informan `X-Total-Count`, `X-Page` y `X-Per-Page`.
   La web (`frontend/src/pages/Espacios.jsx`) y el móvil usan los filtros y la
   paginación; los listados completos siguen disponibles si no se envía `page`.
2. **Panel de métricas para administradores** (PR #45): `GET /metricas` resume
   reservas, horas, ocupación por sede y espacios más usados en un rango de
   fechas. Se muestra en el panel web (`frontend/src/pages/Dashboard.jsx`) y en
   la pestaña **Resumen** del móvil (`mobile/src/screens/ResumenScreen.js`).
   Detalle: [`docs/metricas.md`](docs/metricas.md).

### Mejora arquitectónica

Problema → situación inicial → solución → beneficios (PR #43). Se extrajeron
**query objects** (`Espacios::BuscarQuery`,
`Reservas::DisponibilidadQuery`, `Metricas::ResumenQuery`) para sacar de los
controllers y del modelo las consultas de búsqueda, disponibilidad y agregación,
y poder reutilizarlas desde la API, la web y el móvil. Detalle:
[`docs/arquitectura-mejora.md`](docs/arquitectura-mejora.md).

### Optimización de performance

Se midió con el **Collection Runner de Postman**, 30 iteraciones por endpoint,
antes (`main@9aa5687`) y después (rama del PR #44), con 10 sedes, 300 espacios y
5000 reservas:

| Endpoint | Antes | Después | Cambio |
|---|---|---|---|
| `GET /reservas` paginado | 713 ms | 31 ms | −96 % |
| `GET /espacios` con filtros y paginado | 77 ms | 24 ms | −69 % |

El "antes" devuelve el listado completo y el "después" lo pagina (en
`GET /espacios`, además filtra), así que la mejora se explica sobre todo por la
paginación; los índices de la migración `20261205130000` aportan en el orden y
los filtros (medición con `EXPLAIN ANALYZE` en `docs/performance.md`).

Todas las corridas: 30/30 iteraciones, 0 fallos. Detalle y evidencia en
[`docs/performance.md`](docs/performance.md) y
[`docs/postman/README.md`](docs/postman/README.md).

### Checklist de seguridad

Secretos fuera del repo (con **Gitleaks** sobre todo el historial), sesiones con
expiración de 30 días, endpoints protegidos por defecto y evidencia de 401/403 y
HTTPS en [`docs/seguridad.md`](docs/seguridad.md).

## Decisiones técnicas

| Decisión | Justificación |
|---|---|
| Rails `api_only` + React + Expo sobre una sola API | Un backend único para web y móvil; contrato JSON compartido |
| Cookie firmada (web) + Bearer opaco (móvil) | Es lo nativo de Rails 8; `httponly` mitiga XSS; el móvil no maneja cookies |
| No usar JWT | El token opaco en tabla `sessions` se puede revocar y evita firmar/expirar JWT a mano |
| Pundit con `verify_authorized` | Autorización en la API, denegar por defecto, scopes por rol y propiedad |
| `User` y no `Usuario` | Lo genera así el generador de auth de Rails |
| Entidad `Sede` con `propietario_id` | Agrupa espacios y define la propiedad del administrador |
| CHECK constraints y FK en PostgreSQL | La integridad no depende solo del modelo Rails |
| CORS con orígenes explícitos | Con cookies, `*` no es válido |
| `/health` sin autenticación | Los health checks de Jenkins corren sin sesión |
| Merge commit (no Squash) | Conserva la evidencia de trabajo progresivo |
| GitHub Actions para CI y Jenkins para deploy | CI estándar visible en cada PR; Jenkins es la infraestructura provista por el curso |

## Flujo de trabajo con Git

- Nunca se trabaja directo en `main`. Cada tarjeta de Jira tiene su rama:
  `feature/SCRUM-XX-nombre` (también `fix/`, `test/`, `docs/`, `chore/`, `ci/`).
- Commits pequeños con formato `tipo(área): descripción`, por ejemplo
  `feat(roles): agrega columna rol a users`.
- Todo cambio entra por Pull Request, revisado por alguien **distinto** al autor y con CI en verde.
- Al mergear se usa **"Create a merge commit"**.
- Tablero Jira con las columnas Backlog, Desarrollo, En revisión y Master.

## Equipo

| Integrante | Tarea 1 | Tarea 2 | Tarea 3 |
|---|---|---|---|
| Diego Pérez | Tech Lead | Software Engineer | Software Engineer |
| Agustín Ugas | Software Engineer | Tech Lead | Software Engineer |
| Felipe Cruz | Software Engineer | Software Engineer | Tech Lead |
