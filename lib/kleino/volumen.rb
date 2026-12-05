module Kleino
  # Genera datos de volumen reproducibles para medir el rendimiento de la API.
  #
  # Es idempotente: se puede ejecutar varias veces sin duplicar registros.
  # No contiene contraseñas: la recibe desde la tarea rake (variable de entorno).
  class Volumen
    ADMIN_EMAIL = "volumen.admin@kleino.cl"
    USUARIO_EMAIL = "volumen.user%02d@kleino.cl"

    SEDES = 10
    ESPACIOS_POR_SEDE = 30
    USUARIOS = 20
    RESERVAS = 5_000
    DIAS = 60

    TIPOS = %w[sala_reunion cancha laboratorio cowork].freeze
    # Distribución pensada para que el dashboard tenga todos los estados.
    ESTADOS = (%w[aprobada] * 5 + %w[pendiente] * 2 + %w[completada cancelada rechazada]).freeze

    def initialize(password:, salida: $stdout)
      @password = password
      @salida = salida
    end

    def ejecutar
      ActiveRecord::Base.transaction do
        admin = crear_admin
        usuarios = crear_usuarios
        sedes = crear_sedes(admin)
        espacios = crear_espacios(sedes)
        reservas = crear_reservas(espacios, usuarios)
        imprimir_resumen(admin, usuarios, sedes, espacios, reservas)
      end
    end

    private

    attr_reader :password, :salida

    def crear_admin
      admin = User.find_or_initialize_by(email_address: ADMIN_EMAIL)
      admin.rol = "administrador"
      asignar_password(admin)
      admin.save!
      salida.puts "Admin: #{admin.email_address}"
      admin
    end

    def crear_usuarios
      usuarios = Array.new(USUARIOS) do |indice|
        usuario = User.find_or_initialize_by(email_address: format(USUARIO_EMAIL, indice + 1))
        usuario.rol = "usuario"
        asignar_password(usuario)
        usuario.save!
        usuario
      end
      salida.puts "Usuarios: #{usuarios.size}"
      usuarios
    end

    def asignar_password(user)
      user.password = password
      user.password_confirmation = password
    end

    def crear_sedes(admin)
      sedes = Array.new(SEDES) do |indice|
        sede = Sede.find_or_initialize_by(nombre: format("Sede Volumen %02d", indice + 1))
        sede.direccion = "Dirección de volumen #{indice + 1}, Santiago"
        sede.propietario = admin
        sede.save!
        sede
      end
      salida.puts "Sedes: #{sedes.size}"
      sedes
    end

    def crear_espacios(sedes)
      indice = 0
      espacios = sedes.flat_map do |sede|
        Array.new(ESPACIOS_POR_SEDE) do
          indice += 1
          crear_espacio(sede, indice)
        end
      end
      salida.puts "Espacios: #{espacios.size} (#{espacios.count(&:activo?)} activos)"
      espacios
    end

    def crear_espacio(sede, indice)
      espacio = Espacio.find_or_initialize_by(nombre: format("Espacio Volumen %03d", indice))
      apertura = 7 + (indice % 3)
      cierre = 19 + (indice % 3)

      espacio.assign_attributes(
        sede: sede,
        tipo: TIPOS[indice % TIPOS.size],
        capacidad: 4 + (indice % 27),
        ubicacion: "Piso #{1 + (indice % 4)}",
        descripcion: "Espacio de volumen #{indice}",
        estado: (indice % 10).zero? ? "inactivo" : "activo",
        hora_apertura: format("%02d:00", apertura),
        hora_cierre: format("%02d:00", cierre)
      )
      espacio.save!
      espacio
    end

    def crear_reservas(espacios, usuarios)
      activos = espacios.select(&:activo?)
      raise "No hay espacios activos para sembrar reservas" if activos.empty?

      # Reparte el total casi exacto entre todos los espacios activos.
      base, resto = RESERVAS.divmod(activos.size)
      creadas = 0
      existentes = 0

      activos.each_with_index do |espacio, indice_espacio|
        cantidad = base + (indice_espacio < resto ? 1 : 0)

        cantidad.times do |j|
          fecha = Date.current + (1 + ((j * 3) % DIAS))
          hora = hora_disponible(espacio, indice_espacio + j)
          inicio = format("%02d:00", hora)
          fin = format("%02d:00", hora + 1)

          reserva = Reserva.find_or_initialize_by(espacio: espacio, fecha: fecha, hora_inicio: inicio)
          if reserva.new_record?
            reserva.assign_attributes(
              user: usuarios[(indice_espacio + j) % usuarios.size],
              hora_fin: fin,
              estado: ESTADOS[(indice_espacio + j) % ESTADOS.size]
            )
            reserva.save!
            creadas += 1
          else
            existentes += 1
          end
        end
      end

      salida.puts "Reservas: #{creadas} nuevas, #{existentes} ya existían"
      Reserva.count
    end

    # Elige una hora de inicio dentro del horario del espacio.
    def hora_disponible(espacio, semilla)
      apertura = espacio.hora_apertura.seconds_since_midnight.to_i / 3600
      cierre = espacio.hora_cierre.seconds_since_midnight.to_i / 3600
      apertura + (semilla % (cierre - apertura))
    end

    def imprimir_resumen(admin, usuarios, sedes, espacios, reservas)
      salida.puts "== Volumen listo =="
      salida.puts "Admin: #{admin.email_address} (clave leída de KLEINO_VOLUMEN_PASSWORD)"
      salida.puts "Usuarios: #{usuarios.size}"
      salida.puts "Sedes: #{sedes.size}"
      salida.puts "Espacios: #{espacios.size}"
      salida.puts "Reservas en la base: #{reservas}"
    end
  end
end
