require "test_helper"

class Reservas::DisponibilidadQueryTest < ActiveSupport::TestCase
  setup do
    @reserva = reservas(:one)
  end

  test "detecta un horario ocupado" do
    assert query(hora_inicio: "10:30", hora_fin: "11:30").ocupado?
  end

  test "un horario que empieza al terminar la reserva está libre" do
    assert_not query(hora_inicio: "11:00", hora_fin: "12:00").ocupado?
  end

  test "puede excluir la propia reserva al editarla" do
    assert_not query(
      hora_inicio: @reserva.hora_inicio,
      hora_fin: @reserva.hora_fin,
      excluir_id: @reserva.id
    ).ocupado?
  end

  test "una reserva cancelada no ocupa el horario" do
    @reserva.update!(estado: "cancelada")

    assert_not query(hora_inicio: "10:00", hora_fin: "11:00").ocupado?
  end

  private

  def query(hora_inicio:, hora_fin:, excluir_id: nil)
    Reservas::DisponibilidadQuery.new(
      espacio_id: @reserva.espacio_id,
      fecha: @reserva.fecha,
      hora_inicio: hora_inicio,
      hora_fin: hora_fin,
      excluir_id: excluir_id
    )
  end
end
