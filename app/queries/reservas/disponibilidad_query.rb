module Reservas
  # Responde si un espacio está ocupado en un rango de fecha/hora.
  #
  # Antes esta consulta vivía dentro del modelo Reserva. Al extraerla se puede
  # reutilizar en la validación de solapamiento y en los filtros de
  # disponibilidad del listado de espacios.
  class DisponibilidadQuery
    # Espacios que tienen una reserva que se cruza con el rango indicado.
    # Se usa para filtrar el listado de espacios libres.
    def self.espacios_ocupados(fecha:, hora_inicio:, hora_fin:)
      Reserva.where(fecha: fecha)
             .where.not(estado: Reserva::ESTADOS_SIN_CUPO)
             .where("hora_inicio < ? AND hora_fin > ?", hora_fin, hora_inicio)
             .select(:espacio_id)
    end

    def initialize(espacio_id:, fecha:, hora_inicio:, hora_fin:, excluir_id: nil)
      @espacio_id = espacio_id
      @fecha = fecha
      @hora_inicio = hora_inicio
      @hora_fin = hora_fin
      @excluir_id = excluir_id
    end

    def ocupado?
      consulta.exists?
    end

    private

    attr_reader :espacio_id, :fecha, :hora_inicio, :hora_fin, :excluir_id

    def consulta
      reservas = Reserva.where(espacio_id: espacio_id, fecha: fecha)
                        .where.not(estado: Reserva::ESTADOS_SIN_CUPO)
      reservas = reservas.where.not(id: excluir_id) if excluir_id.present?
      reservas.where("hora_inicio < ? AND hora_fin > ?", hora_fin, hora_inicio)
    end
  end
end
