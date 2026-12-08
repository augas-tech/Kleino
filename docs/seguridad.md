# Seguridad: checklist con evidencia

Revisión básica de seguridad de Kleino (Tarea 3). Cada punto de la pauta tiene
su evidencia en el repositorio y el comando para verificarla.

## Checklist

| # | Punto de la pauta | Estado | Evidencia | Cómo verificarlo |
|---|---|---|---|---|
| 1 | Sin secretos en el repo, incluido el historial | ⚠️ | `docs/evidencia/gitleaks.json` (escaneo de todo el historial y todas las ramas). Job "Seguridad - secretos (Gitleaks)" en `.github/workflows/ci.yml`. `.gitignore` ignora `/.env*` y `config/master.key`. `config/credentials.yml.enc` va cifrado. `db/seeds.rb` no contiene claves | `gitleaks detect --source . --log-opts="--all" --redact` debe terminar con "no leaks found" |
| 2 | `.env` fuera de Git y `.env.example` documentado | ✅ | `.env.example` (API), `frontend/.env.example`, `mobile/.env.example` | `git check-ignore -v .env` muestra la regla de `.gitignore` |
| 3 | Configuración por variables de entorno o credentials | ✅ | `config/database.yml` (`DATABASE_URL`, `KLEINO_DATABASE_PASSWORD`), `config/initializers/cors.rb` (`CORS_ORIGINS`), `db/seeds.rb` (`KLEINO_SEED_PASSWORD`), `lib/tasks/volumen.rake` (`KLEINO_VOLUMEN_PASSWORD`), `RAILS_MASTER_KEY` | `grep -rn "ENV\[" config db lib` |
| 4 | Validación de datos del usuario | ✅ | Strong parameters (`params.permit`) en cada controller, validaciones en los modelos y CHECK constraints en `db/schema.rb` | `grep -rn "permit" app/controllers` |
| 5 | Autenticación correcta en API, web y móvil | ✅ | `app/controllers/concerns/authentication.rb`: cookie firmada `httponly`, `SameSite=Lax`, `secure` en producción, con vencimiento a 30 días. Móvil con token Bearer guardado en `expo-secure-store`. Sesiones vencen a los 30 días (`Session::DURACION` en `app/models/session.rb`). Contraseñas con `bcrypt`. Límite de 10 intentos cada 3 minutos en login, registro y recuperación de clave | Tests de vencimiento en `test/integration/endpoints_protegidos_test.rb` |
| 6 | Autorización por rol o propietario | ✅ | Pundit en `app/policies/` con `verify_authorized` y denegación por defecto | `bin/rails test test/integration/roles_test.rb` |
| 7 | Endpoints protegidos: ninguno sensible responde sin token válido | ✅ | `test/integration/endpoints_protegidos_test.rb` recorre todas las rutas declaradas y exige 401 sin sesión, salvo la lista cerrada de rutas públicas. Salida en `docs/evidencia/test-401.txt` | `bin/rails test test/integration/endpoints_protegidos_test.rb` |
| 8 | HTTPS en producción | ✅ | `config/environments/production.rb` (`assume_ssl` y `force_ssl`), Nginx con Certbot. Evidencia: `docs/evidencia/https-api.txt`, `docs/evidencia/https-web.txt`, `docs/evidencia/http-redirige-api.txt` y `docs/evidencia/verificacion-produccion.txt` | `curl -sI https://apikleino.frubilarz.cl/health` |

> **Nota sobre el historial:** el árbol actual y `db/seeds.rb` no contienen claves, y Gitleaks escanea todo el historial sin leaks. En commits antiguos permanece una clave demo simple que Gitleaks no clasifica como secreto; ya fue rotada en producción y responde 401. No se reescribe el historial para no romper los PR ni su evidencia de revisión (ver "Decisiones y riesgos aceptados").

## Rutas públicas por diseño

Son las únicas que responden sin sesión (lista cerrada en el test del punto 7):

| Ruta | Para qué |
|---|---|
| `POST /registration` | Registro (siempre crea un usuario normal, aunque se envíe `rol`) |
| `POST /session` | Login |
| `POST /passwords`, `GET /passwords/:token/edit`, `PATCH`/`PUT /passwords/:token` | Recuperación de contraseña |
| `GET /health`, `GET /up` | Health checks de Jenkins y Rails |

## Decisiones y riesgos aceptados

- **Claves de prueba:** versiones antiguas de `db/seeds.rb` y del README tenían una clave de demo escrita. Ya no está en el código. Quedó en commits viejos, y Gitleaks no la marca como secreto porque es una clave simple. Mitigación: el stage **Seeds** del `Jenkinsfile` (PR #48) reemplaza la clave de `docente@kleino.cl` y `admin@kleino.cl` por una aleatoria en cada deploy de `production`, sin acceso directo al servidor; con el deploy final la clave antigua deja de ser válida (responde 401). Riesgo residual: la clave nueva queda impresa en el log de Jenkins, que solo ve quien tiene acceso al job; se entrega al docente por canal privado.
- **Historial de Git:** no se reescribe, porque rompería los PR y las evidencias de revisión. Se justifica con la rotación anterior.
- **Expiración de sesiones:** 30 días fijos desde el login, sin renovación. Las filas vencidas quedan en la tabla `sessions`; no molestan, pero una limpieza periódica sería una mejora futura.
- **Token Bearer opaco, no JWT:** se puede revocar borrando la fila en `sessions`.
