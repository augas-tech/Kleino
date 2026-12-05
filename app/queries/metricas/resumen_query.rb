module Metricas
  # Agrega las métricas del panel de administración en pocas consultas SQL.
  #
  # Recibe el usuario autenticado y el rango de fechas. Todas las consultas se
  # limitan a las sedes cuyo propietario es ese usuario: el panel nunca ve
  # datos de otras sedes, aunque el rol sea administrador.
  class ResumenQuery
    # Horas que un espacio está abierto por día. Si no tiene horario definido se
    # asume una jornada estándar de 8 horas para poder calcular la ocupación.
    HORAS_POR_DIA_SQL = <<~SQL.squish.freeze
      CASE
        WHEN espacios.hora_apertura IS NOT NULL AND espacios.hora_cierre IS NOT NULL
        THEN EXTRACT(EPOCH FROM (espacios.hora_cierre - espacios.hora_apertura)) / 3600.0
        ELSE 8
      END
    SQL

    HORAS_RESERVADAS_SQL =
      "EXTRACT(EPOCH FROM (reservas.hora_fin - reservas.hora_inicio)) / 3600.0".freeze

    def initialize(user:, desde:, hasta:)
      @user = user
      @desde = desde
      @hasta = hasta
    end

    def call
      {
        desde: desde.iso8601,
        hasta: hasta.iso8601,
        dias: dias,
        totales: totales,
        reservas_por_estado: reservas_por_estado,
        top_espacios: top_espacios,
        ocupacion_por_sede: ocupacion_por_sede
      }
    end

    private

    attr_reader :user, :desde, :hasta

    def dias
      @dias ||= (hasta - desde).to_i + 1
    end

    # Reservas de los espacios que pertenecen a las sedes del administrador.
    def reservas
      @reservas ||= Reserva.joins(espacio: :sede)
                           .where(sedes: { propietario_id: user.id })
                           .where(fecha: desde..hasta)
    end

    def espacios
      @espacios ||= Espacio.joins(:sede).where(sedes: { propietario_id: user.id })
    end

    def sedes
      @sedes ||= Sede.where(propietario_id: user.id)
    end

    def totales
      con_cupo = reservas.where.not(estado: Reserva::ESTADOS_SIN_CUPO)
      {
        sedes: sedes.count,
        espacios: espacios.count,
        reservas: reservas.count,
        canceladas: reservas.where(estado: "cancelada").count,
        horas_reservadas: con_cupo.sum(Arel.sql(HORAS_RESERVADAS_SQL)).to_f.round(2)
      }
    end

    def reservas_por_estado
      conteo = reservas.group(:estado).count
      Reserva::ESTADOS.index_with { |estado| conteo.fetch(estado, 0) }
    end

    def top_espacios
      filas = reservas.group("espacios.id", "espacios.nombre", "sedes.nombre")
                      .order(Arel.sql("COUNT(*) DESC"))
                      .limit(5)
                      .count

      filas.map do |(espacio_id, nombre, sede), total|
        { espacio_id: espacio_id, nombre: nombre, sede: sede, reservas: total }
      end
    end

    def ocupacion_por_sede
      espacios_por_sede = espacios.group("sedes.id", "sedes.nombre").count
      horas_disponibles_por_dia = espacios.group("sedes.id").sum(Arel.sql(HORAS_POR_DIA_SQL))
      reservas_por_sede = reservas.where.not(estado: Reserva::ESTADOS_SIN_CUPO)
                                  .group("sedes.id").count
      horas_reservadas_por_sede = reservas.where.not(estado: Reserva::ESTADOS_SIN_CUPO)
                                          .group("sedes.id").sum(Arel.sql(HORAS_RESERVADAS_SQL))

      filas = espacios_por_sede.map do |(sede_id, nombre), total_espacios|
        horas_disponibles = (horas_disponibles_por_dia[sede_id] || 0).to_f * dias
        horas_reservadas = (horas_reservadas_por_sede[sede_id] || 0).to_f

        {
          sede_id: sede_id,
          nombre: nombre,
          espacios: total_espacios,
          reservas: reservas_por_sede[sede_id] || 0,
          horas_reservadas: horas_reservadas.round(2),
          horas_disponibles: horas_disponibles.round(2),
          ocupacion: horas_disponibles.positive? ? (horas_reservadas / horas_disponibles).round(4) : 0.0
        }
      end

      filas.sort_by { |fila| -fila[:ocupacion] }
    end
  end
end
