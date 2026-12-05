require "test_helper"

class Espacios::BuscarQueryTest < ActiveSupport::TestCase
  test "ordena los espacios por nombre" do
    resultado = Espacios::BuscarQuery.new(Espacio.all).call
    nombres = resultado.map(&:nombre)

    assert_equal nombres.sort, nombres
  end

  test "respeta el scope recibido sin saltarse los permisos" do
    solo_activos = Espacio.where(estado: "activo")
    resultado = Espacios::BuscarQuery.new(solo_activos).call

    assert resultado.all?(&:activo?)
    assert_not_includes resultado, espacios(:cerrado)
  end
end
