require "test_helper"

# Evidencia de seguridad: ningún endpoint de la API responde sin sesión,
# salvo la lista cerrada de rutas públicas por diseño. Si alguien agrega una
# ruta pública por error, el primer test falla.
class EndpointsProtegidosTest < ActionDispatch::IntegrationTest
  PUBLICAS = [
    "POST /registration",
    "POST /session",
    "POST /passwords",
    "GET /passwords/:token/edit",
    "PATCH /passwords/:token",
    "PUT /passwords/:token",
    "GET /health",
    "GET /up"
  ].freeze

  test "toda ruta que no es pública responde 401 sin sesión" do
    rutas_protegidas.each do |verbo, ruta|
      process verbo.downcase.to_sym, ruta.gsub(/:\w+/, "1"), as: :json

      assert_response :unauthorized, "#{verbo} #{ruta} debería responder 401 sin sesión"
    end
  end

  test "hay rutas protegidas que probar" do
    assert_operator rutas_protegidas.size, :>=, 15
  end

  test "la lista de rutas públicas solo contiene rutas que existen" do
    declaradas = rutas_declaradas.map { |verbo, ruta| "#{verbo} #{ruta}" }

    assert_empty PUBLICAS - declaradas
  end

  test "un token Bearer inventado responde 401" do
    get session_path, headers: { "Authorization" => "Bearer token-inventado" }, as: :json

    assert_response :unauthorized
  end

  test "un token Bearer vigente es aceptado" do
    sesion = users(:one).sessions.create!

    get session_path, headers: { "Authorization" => "Bearer #{sesion.token}" }, as: :json

    assert_response :success
  end

  test "un token Bearer vencido responde 401" do
    sesion = users(:one).sessions.create!
    sesion.update_columns(created_at: (Session::DURACION + 1.day).ago)

    get session_path, headers: { "Authorization" => "Bearer #{sesion.token}" }, as: :json

    assert_response :unauthorized
  end

  test "una cookie de sesión vencida responde 401" do
    sign_in_as(users(:one))
    Session.update_all(created_at: (Session::DURACION + 1.day).ago)

    get session_path, as: :json

    assert_response :unauthorized
  end

  private
    def rutas_declaradas
      Rails.application.routes.routes.filter_map do |route|
        verbo = route.verb.to_s
        ruta = route.path.spec.to_s.delete_suffix("(.:format)")
        next if verbo.empty? || route.internal || ruta.start_with?("/rails/")

        [ verbo, ruta ]
      end
    end

    def rutas_protegidas
      rutas_declaradas.reject { |verbo, ruta| PUBLICAS.include?("#{verbo} #{ruta}") }
    end
end
