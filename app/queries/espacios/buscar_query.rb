module Espacios
  # Encapsula la consulta del listado de espacios.
  #
  # Recibe el scope ya filtrado por Pundit (policy_scope) para no saltarse
  # los permisos y los filtros de búsqueda como un hash plano.
  class BuscarQuery
    def initialize(scope, params = {})
      @scope = scope
      @params = params
    end

    def call
      espacios = scope
      espacios = filtrar_texto(espacios)
      espacios = filtrar_tipo(espacios)
      espacios = filtrar_sede(espacios)
      espacios = filtrar_capacidad(espacios)
      espacios = filtrar_disponibilidad(espacios)
      espacios.order(:nombre)
    end

    private

    attr_reader :scope, :params

    def filtrar_texto(espacios)
      return espacios if params[:q].blank?

      texto = ActiveRecord::Base.sanitize_sql_like(params[:q].to_s.strip)
      espacios.where("espacios.nombre ILIKE ?", "%#{texto}%")
    end

    def filtrar_tipo(espacios)
      return espacios if params[:tipo].blank?

      espacios.where(tipo: params[:tipo])
    end

    def filtrar_sede(espacios)
      return espacios if params[:sede_id].blank?

      espacios.where(sede_id: params[:sede_id])
    end

    def filtrar_capacidad(espacios)
      return espacios if params[:capacidad_min].blank?

      minimo = params[:capacidad_min].to_i
      return espacios if minimo <= 0

      espacios.where("espacios.capacidad >= ?", minimo)
    end

    # Si vienen fecha + hora_inicio + hora_fin, deja solo espacios activos,
    # dentro de su horario y sin reservas que se crucen con ese rango.
    def filtrar_disponibilidad(espacios)
      return espacios unless disponibilidad_completa?
      return espacios.none unless fecha_valida? && horas_validas?

      espacios = espacios.where(estado: "activo")
      espacios = espacios.where(
        "espacios.hora_apertura IS NULL OR (espacios.hora_apertura <= ? AND espacios.hora_cierre >= ?)",
        params[:hora_inicio], params[:hora_fin]
      )
      ocupados = Reservas::DisponibilidadQuery.espacios_ocupados(
        fecha: fecha,
        hora_inicio: params[:hora_inicio],
        hora_fin: params[:hora_fin]
      )
      espacios.where.not(id: ocupados)
    end

    def disponibilidad_completa?
      params[:fecha].present? && params[:hora_inicio].present? && params[:hora_fin].present?
    end

    def fecha
      @fecha ||= Date.iso8601(params[:fecha].to_s)
    rescue ArgumentError
      nil
    end

    def fecha_valida?
      fecha.present?
    end

    def horas_validas?
      [ params[:hora_inicio], params[:hora_fin] ].all? do |hora|
        match = hora.to_s.match(/\A(\d{1,2}):(\d{2})\z/)
        match && match[1].to_i.between?(0, 23) && match[2].to_i.between?(0, 59)
      end
    end
  end
end
