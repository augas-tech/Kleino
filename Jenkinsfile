// CI/CD de Kleino para jenkins.frubilarz.cl.
//
// Monorepo: la API Rails 8 (+ PostgreSQL) vive en la raiz y el frontend React/Vite en frontend/.
//
// El servidor Jenkins tiene un solo executor y Docker disponible. Todas las etapas
// de CI corren dentro de contenedores efimeros conectados a la red Docker externa
// `course-net`; la base de datos de test es un contenedor PostgreSQL levantado
// por build y destruido al terminar (no depende de ninguna DB compartida).
//
// Flujo:
//   Checkout -> Test DB -> Backend: Install deps -> Lint -> Security -> Test
//   -> Backend: Build image -> Frontend: Build image (compila con Vite dentro del Dockerfile)
//   (solo rama `production`)
//   -> Backend: Deploy -> Backend: Health Check (el entrypoint migra al arrancar)
//   -> Frontend: Deploy -> Frontend: Health Check
//   -> Backend: Seeds (crea/rota la clave demo y la imprime una vez)
//
// Nada se despliega si falla la CI/build de cualquiera de los dos.
//
// Produccion: cada contenedor se publica en loopback y el reverse proxy del servidor
// (Nginx + Certbot) expone el dominio publico hacia ese puerto.
//   backend  127.0.0.1:4102 -> https://apikleino.frubilarz.cl
//   frontend 127.0.0.1:4105 -> https://kleino.frubilarz.cl
// El backend recibe CORS_ORIGINS con el origen del frontend (config/initializers/cors.rb).
pipeline {
    // El workspace por defecto (`kleino_<rama>`) quedo con archivos creados por root
    // (tmp/cache/bootsnap) de un build viejo. El usuario de Jenkins no puede borrarlos,
    // asi que el checkout muere con "Operation not permitted" antes de cualquier etapa.
    // Como el ejecutor es compartido y no se toca, el pipeline usa un workspace propio
    // por rama, que Jenkins crea limpio (`..._v2`).
    //
    // `label` es obligatorio en `agent { node { ... } }` y se fija al controlador
    // integrado: este pipeline necesita Docker en el host y un workspace absoluto dentro
    // de /var/jenkins_home, cosas que solo garantiza el nodo integrado (no un agente
    // cualquiera de la instalacion compartida). `built-in` es la etiqueta del controlador
    // desde Jenkins 2.307 y `master` la mantiene para versiones anteriores; ninguna otra
    // maquina de la instalacion usa esas etiquetas.
    agent {
        node {
            label 'built-in || master'
            customWorkspace "/var/jenkins_home/workspace/kleino_${(env.BRANCH_NAME ?: 'default').replaceAll(/[^A-Za-z0-9_.-]/, '-').toLowerCase()}_v2"
        }
    }

    options {
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        RAILS_ENV        = 'test'
        DOCKER_NETWORK   = 'course-net'
        APP_NAME         = 'kleino'
        POSTGRES_IMAGE   = 'postgres:16-alpine'
        RUBY_IMAGE       = 'ruby:3.3.14-slim'
        BUNDLE_VOLUME    = 'kleino-bundle'
        DEPLOY_PORT      = '4102'
        PUBLIC_URL       = 'https://apikleino.frubilarz.cl'

        FRONTEND_APP_NAME    = 'kleino-frontend'
        FRONTEND_DIR         = 'frontend'
        FRONTEND_DEPLOY_PORT = '4105'
        FRONTEND_PUBLIC_URL  = 'https://kleino.frubilarz.cl'
        // Vite incrusta esta URL en el bundle al compilar (ver frontend/Dockerfile).
        FRONTEND_API_URL     = 'https://apikleino.frubilarz.cl'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    def safeBranch = env.BRANCH_NAME.replaceAll(/[^A-Za-z0-9_.-]/, '-').toLowerCase()
                    env.SAFE_BRANCH  = safeBranch
                    env.DB_CONTAINER = "${APP_NAME}-test-db-${safeBranch}-${env.BUILD_NUMBER}"
                    env.IMAGE_TAG    = "${APP_NAME}:${safeBranch}-${env.BUILD_NUMBER}"
                    env.FRONTEND_IMAGE_TAG = "${FRONTEND_APP_NAME}:${safeBranch}-${env.BUILD_NUMBER}"
                }
            }
        }

        stage('Test DB') {
            steps {
                sh '''
                    docker rm -f "$DB_CONTAINER" >/dev/null 2>&1 || true
                    docker run -d --name "$DB_CONTAINER" --network "$DOCKER_NETWORK" \
                      -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres \
                      "$POSTGRES_IMAGE"
                    for i in $(seq 1 30); do
                      if docker exec "$DB_CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
                        echo "PostgreSQL listo"; exit 0
                      fi
                      sleep 1
                    done
                    echo "PostgreSQL no respondio a tiempo"; docker logs "$DB_CONTAINER"; exit 1
                '''
            }
        }

        stage('Backend: Build & Test') {
            environment {
                DATABASE_URL = "postgres://postgres:postgres@${env.DB_CONTAINER}:5432"
                BUNDLE_PATH  = '/usr/local/bundle'
            }
            steps {
                script {
                    // `-u root:root` hace falta para apt-get y bundle install. Para que root no
                    // escriba cache en el workspace (lo que rompe el checkout del build siguiente),
                    // bootsnap se manda a /tmp del contenedor; el resto lo normaliza el `finally`.
                    docker.image(env.RUBY_IMAGE).inside("--network ${env.DOCKER_NETWORK} -u root:root -e BOOTSNAP_CACHE_DIR=/tmp/bootsnap -e TMPDIR=/tmp -v ${env.BUNDLE_VOLUME}:/usr/local/bundle") {
                        // El contenedor corre como root y deja archivos de root en el workspace
                        // (log/test.log, tmp/...). Si quedan asi, el checkout del build siguiente
                        // no puede limpiar el workspace ("Operation not permitted") y el pipeline
                        // muere antes de compilar. Por eso la normalizacion va en un `finally`:
                        // se ejecuta aunque un test, RuboCop o Brakeman fallen y corten la etapa.
                        try {
                            stage('Install deps') {
                                sh '''
                                    apt-get update -qq
                                    apt-get install -y -qq --no-install-recommends build-essential libpq-dev libvips git curl >/dev/null
                                    gem install bundler -v "$(tail -1 Gemfile.lock | tr -d ' ')" --no-document >/dev/null
                                    bundle config set --local without ""
                                    bundle install --jobs 4 --retry 3
                                '''
                            }
                            stage('Lint') {
                                sh 'bin/rubocop'
                            }
                            stage('Security') {
                                sh 'bin/brakeman --no-pager'
                                sh 'bin/bundler-audit'
                            }
                            stage('Test') {
                                sh 'bin/rails db:test:prepare'
                                sh 'bin/rails test'
                            }
                        } finally {
                            // Se devuelven al dueno del workspace (usuario de Jenkins) desde
                            // dentro del propio contenedor, que ya lo tiene montado.
                            stage('Normalizar permisos') {
                                sh '''
                                    WORKSPACE_OWNER=$(stat -c '%u:%g' .)
                                    chown -R "$WORKSPACE_OWNER" . \
                                      || echo "AVISO: no se pudo normalizar la propiedad del workspace"
                                '''
                            }
                        }
                    }
                }
            }
            post {
                always {
                    // Sin `node` ni `sh` en el post del pipeline (el ejecutor es unico y se
                    // quedaria esperando a si mismo); aqui el nodo del stage sigue disponible.
                    sh 'docker rm -f "$DB_CONTAINER" >/dev/null 2>&1 || true'
                }
            }
        }

        stage('Backend: Build image') {
            steps {
                sh 'docker build -t "$IMAGE_TAG" -t "$APP_NAME:$SAFE_BRANCH" .'
            }
        }

        stage('Frontend: Build image') {
            steps {
                // npm ci + vite build corren dentro del Dockerfile (multi-stage); no se duplica
                // el build en un contenedor aparte para no gastar RAM en el droplet de 2 GB.
                sh '''
                    docker build \
                      --build-arg VITE_API_URL="$FRONTEND_API_URL" \
                      -t "$FRONTEND_IMAGE_TAG" -t "$FRONTEND_APP_NAME:$SAFE_BRANCH" \
                      "$FRONTEND_DIR"
                '''
            }
        }

        stage('Backend: Deploy') {
            when { branch 'production' }
            steps {
                withCredentials([
                    string(credentialsId: 'kleino-rails-master-key', variable: 'RAILS_MASTER_KEY'),
                    string(credentialsId: 'kleino-database-url',     variable: 'PROD_DATABASE_URL')
                ]) {
                    sh '''
                        docker rm -f "$APP_NAME" || true
                        docker run -d \
                          --name "$APP_NAME" \
                          --network "$DOCKER_NETWORK" \
                          --restart unless-stopped \
                          -p 127.0.0.1:$DEPLOY_PORT:80 \
                          -e RAILS_ENV=production \
                          -e RAILS_MASTER_KEY="$RAILS_MASTER_KEY" \
                          -e DATABASE_URL="$PROD_DATABASE_URL" \
                          -e CORS_ORIGINS="$FRONTEND_PUBLIC_URL" \
                          "$IMAGE_TAG"
                    '''
                }
            }
        }

        stage('Backend: Health Check') {
            when { branch 'production' }
            steps {
                // Las migraciones las corre bin/docker-entrypoint (`rails db:prepare`) antes
                // de levantar `rails server`. No se lanza un `docker exec db:migrate` aparte:
                // en el droplet de 2 GB dos boots de Rails en paralelo terminan con uno
                // matado por memoria (exit 137). Si db:prepare falla, el contenedor muere y
                // este health check falla el build.
                //
                // El curl se ejecuta DENTRO del contenedor de la app (Thruster escucha en el
                // puerto 80 ahi adentro). Jenkins corre en su propio contenedor, asi que su
                // 127.0.0.1 no es el del host y `curl http://127.0.0.1:$DEPLOY_PORT` nunca
                // conecta aunque la app este arriba (asi fallaron los 80 intentos del
                // build production #1 de kleino y todos los de condotrack y balancefood).
                sh '''
                    for i in $(seq 1 60); do
                      if docker exec "$APP_NAME" curl -fsS http://127.0.0.1/health; then echo; break; fi
                      if [ "$(docker inspect -f '{{.State.Running}}' "$APP_NAME" 2>/dev/null)" != "true" ]; then
                        echo "El contenedor $APP_NAME no esta corriendo"; docker logs --tail 50 "$APP_NAME"; exit 1
                      fi
                      if [ "$i" = 60 ]; then echo "Timeout: $APP_NAME no respondio en 180 s"; docker logs --tail 50 "$APP_NAME"; exit 1; fi
                      sleep 3
                    done
                    # Verificacion publica a traves del reverse proxy (no bloquea si el proxy aun no esta configurado).
                    curl -fsS "$PUBLIC_URL/health" && echo || echo "AVISO: $PUBLIC_URL/health no responde; revisar Nginx/DNS en el servidor"
                '''
            }
        }

        stage('Frontend: Deploy') {
            when { branch 'production' }
            steps {
                sh '''
                    docker rm -f "$FRONTEND_APP_NAME" || true
                    docker run -d \
                      --name "$FRONTEND_APP_NAME" \
                      --restart unless-stopped \
                      -p 127.0.0.1:$FRONTEND_DEPLOY_PORT:80 \
                      "$FRONTEND_IMAGE_TAG"
                '''
            }
        }

        stage('Frontend: Health Check') {
            when { branch 'production' }
            steps {
                // nginx:alpine trae wget (busybox) pero no curl; se ejecuta dentro del contenedor
                // porque el 127.0.0.1 de Jenkins no es el del host.
                sh '''
                    for i in $(seq 1 20); do
                      if docker exec "$FRONTEND_APP_NAME" wget -qO- http://127.0.0.1/health; then break; fi
                      if [ "$(docker inspect -f '{{.State.Running}}' "$FRONTEND_APP_NAME" 2>/dev/null)" != "true" ]; then
                        echo "El contenedor $FRONTEND_APP_NAME no esta corriendo"; docker logs --tail 50 "$FRONTEND_APP_NAME"; exit 1
                      fi
                      if [ "$i" = 20 ]; then echo "Timeout: $FRONTEND_APP_NAME no respondio en 60 s"; docker logs --tail 50 "$FRONTEND_APP_NAME"; exit 1; fi
                      sleep 3
                    done
                    # La raiz debe devolver el index.html de la SPA.
                    docker exec "$FRONTEND_APP_NAME" wget -qO- http://127.0.0.1/ | grep -q '<div id="root">'
                    curl -fsS -o /dev/null "$FRONTEND_PUBLIC_URL/" && echo "$FRONTEND_PUBLIC_URL OK" \
                      || echo "AVISO: $FRONTEND_PUBLIC_URL no responde; revisar Nginx/Certbot en el servidor"
                '''
            }
        }

        // Siembra los usuarios de prueba en produccion y deja una clave conocida
        // para la demo. db:seed es idempotente (find_or_create_by) y en deploys
        // posteriores no imprime la clave porque los usuarios ya existen, asi que
        // el `runner` la rota y la imprime UNA vez en la consola del build.
        // Va despues de los deploys: si falla, la web y la API ya quedaron arriba
        // y la clave anterior sigue vigente.
        //
        // El codigo Ruby va entre comillas SIMPLES para el shell, asi el shell no
        // interpreta `(`, `|` ni `#{}`. Con comillas dobles el runner moria con
        // `Syntax error: "(" unexpected` (Groovy consume los escapes \").
        stage('Backend: Seeds') {
            when { branch 'production' }
            steps {
                sh '''
                    docker exec "$APP_NAME" ./bin/rails db:seed
                    docker exec "$APP_NAME" ./bin/rails runner 'clave = SecureRandom.alphanumeric(16); emails = %w[docente@kleino.cl admin@kleino.cl]; faltan = emails.reject { |e| User.exists?(email_address: e) }; abort("Faltan usuarios de prueba: #{faltan.join(", ")}") if faltan.any?; emails.each { |e| u = User.find_by!(email_address: e); u.update!(password: clave, password_confirmation: clave) }; puts "CLAVE DEMO (docente y admin): #{clave}"'
                '''
            }
        }
    }

}
