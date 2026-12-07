require "test_helper"

class MetricasControllerTest < ActionDispatch::IntegrationTest
  setup do
    @admin = users(:admin)
    @otro_admin = users(:otro_admin)
    @usuario = users(:one)
    @desde = (Date.current - 1).to_s
    @hasta = (Date.current + 10).to_s
  end

  test "sin sesión responde 401" do
    get metricas_path

    assert_response :unauthorized
  end

  test "un usuario normal no puede ver las métricas" do
    sign_in_as(@usuario)

    get metricas_path

    assert_response :forbidden
  end

  test "un administrador ve solo las métricas de sus sedes" do
    sign_in_as(@admin)

    get metricas_path, params: { desde: @desde, hasta: @hasta }

    assert_response :success
    cuerpo = response.parsed_body
    assert_equal 1, cuerpo["totales"]["sedes"]
    assert_equal 2, cuerpo["totales"]["espacios"]
    assert_equal 1, cuerpo["totales"]["reservas"]
    assert_equal 1, cuerpo["reservas_por_estado"]["pendiente"]

    nombres_top = cuerpo["top_espacios"].map { |fila| fila["nombre"] }
    assert_equal [ "Sala Uno" ], nombres_top

    sedes_ocupacion = cuerpo["ocupacion_por_sede"].map { |fila| fila["nombre"] }
    assert_equal [ "Sede Uno" ], sedes_ocupacion
  end

  test "cada administrador ve solo su propia sede" do
    sign_in_as(@otro_admin)

    get metricas_path, params: { desde: @desde, hasta: @hasta }

    assert_response :success
    cuerpo = response.parsed_body
    assert_equal 1, cuerpo["totales"]["sedes"]
    assert_equal 1, cuerpo["totales"]["espacios"]
    assert_equal [ "Sede Dos" ], cuerpo["ocupacion_por_sede"].map { |fila| fila["nombre"] }
    assert_equal [ "Sala Dos" ], cuerpo["top_espacios"].map { |fila| fila["nombre"] }
  end

  test "el rango de fechas filtra las reservas" do
    sign_in_as(@admin)
    futuro = (Date.current + 60).to_s

    get metricas_path, params: { desde: futuro, hasta: futuro }

    assert_response :success
    assert_equal 0, response.parsed_body["totales"]["reservas"]
    assert_empty response.parsed_body["top_espacios"]
  end

  test "la ocupación informa horas disponibles y un porcentaje" do
    sign_in_as(@admin)

    get metricas_path, params: { desde: @desde, hasta: @hasta }

    fila = response.parsed_body["ocupacion_por_sede"].first
    assert_equal 2, fila["espacios"]
    assert_equal 1, fila["reservas"]
    assert_equal 1.0, fila["horas_reservadas"]
    assert_operator fila["horas_disponibles"], :>, 0
    assert_operator fila["ocupacion"], :>, 0
  end

  test "una fecha inválida responde 422" do
    sign_in_as(@admin)

    get metricas_path, params: { desde: "no-es-fecha", hasta: @hasta }

    assert_response :unprocessable_content
    assert_equal "Formato de fecha inválido (usa YYYY-MM-DD)", response.parsed_body["error"]
  end

  test "un rango invertido responde 422" do
    sign_in_as(@admin)

    get metricas_path, params: { desde: @hasta, hasta: @desde }

    assert_response :unprocessable_content
    assert_equal "hasta debe ser mayor o igual a desde", response.parsed_body["error"]
  end
end
