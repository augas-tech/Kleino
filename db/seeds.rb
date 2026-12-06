# db/seeds.rb
#
# Datos de prueba para que el docente pueda probar Kleino sin necesidad
# de registrarse a mano. Idempotente: se puede correr varias veces
# (bin/rails db:seed) sin duplicar registros.
#
# La clave de los usuarios de prueba NO vive en el repositorio:
#   - Si existe la variable KLEINO_SEED_PASSWORD, se usa esa clave.
#   - Si no existe, se genera una al azar y se imprime una sola vez,
#     solo cuando el usuario se crea en esta corrida.

puts "== Sembrando datos de prueba =="

clave_definida = ENV["KLEINO_SEED_PASSWORD"].to_s
clave_definida = nil if clave_definida.empty?
clave = clave_definida || SecureRandom.alphanumeric(16)

def sembrar_usuario(etiqueta:, email:, clave:, rol:, mostrar_clave:)
  usuario = User.find_or_create_by!(email_address: email) do |u|
    u.password = clave
    u.password_confirmation = clave
    u.rol = rol
  end
  usuario.update!(rol: "administrador") if rol == "administrador" && !usuario.administrador?

  detalle = usuario.previously_new_record? && mostrar_clave ? " / clave generada: #{clave}" : ""
  puts "#{etiqueta}: #{usuario.email_address}#{detalle}"
  usuario
end

# --- Usuario de prueba ---
usuario = sembrar_usuario(etiqueta: "Usuario", email: "docente@kleino.cl", clave: clave, rol: "usuario", mostrar_clave: clave_definida.nil?)

# --- Administrador de prueba (dueño de la sede y de sus espacios) ---
admin = sembrar_usuario(etiqueta: "Administrador", email: "admin@kleino.cl", clave: clave, rol: "administrador", mostrar_clave: clave_definida.nil?)

# --- Sede ---
sede = Sede.find_or_create_by!(nombre: "Sede Central") do |s|
  s.direccion = "Av. Libertador Bernardo O'Higgins 1234, Santiago"
  s.propietario = admin
end
# Si la sede ya existía (de antes de los roles), se le asigna el dueño.
sede.update!(propietario: admin) if sede.propietario.nil?
puts "Sede: #{sede.nombre}"

# --- Espacios ---
espacios = [
  {
    nombre: "Sala de Reuniones A",
    tipo: "sala_reunion",
    capacidad: 8,
    ubicacion: "Piso 2",
    descripcion: "Sala con proyector y pizarra",
    estado: "activo",
    hora_apertura: "08:00",
    hora_cierre: "20:00"
  },
  {
    nombre: "Cancha Techada",
    tipo: "cancha",
    capacidad: 10,
    ubicacion: "Patio central",
    descripcion: "Cancha multiuso techada",
    estado: "activo",
    hora_apertura: "08:00",
    hora_cierre: "20:00"
  }
]

espacios.each do |datos|
  espacio = Espacio.find_or_create_by!(nombre: datos[:nombre], sede: sede) do |e|
    e.tipo = datos[:tipo]
    e.capacidad = datos[:capacidad]
    e.ubicacion = datos[:ubicacion]
    e.descripcion = datos[:descripcion]
    e.estado = datos[:estado]
    e.hora_apertura = datos[:hora_apertura]
    e.hora_cierre = datos[:hora_cierre]
  end
  # Si el espacio ya existía (de antes del horario), se le agrega.
  espacio.update!(hora_apertura: datos[:hora_apertura], hora_cierre: datos[:hora_cierre]) unless espacio.horario_definido?
  puts "Espacio: #{espacio.nombre} (#{espacio.capacidad} personas)"
end
# --- Reservas de ejemplo ---
sala_reuniones = Espacio.find_by!(nombre: "Sala de Reuniones A")

reservas = [
  { fecha: Date.tomorrow, hora_inicio: "10:00", hora_fin: "11:00", estado: "pendiente" },
  { fecha: Date.tomorrow, hora_inicio: "14:00", hora_fin: "15:00", estado: "aprobada" }
]

reservas.each do |datos|
  reserva = Reserva.find_or_create_by!(
    user: usuario,
    espacio: sala_reuniones,
    fecha: datos[:fecha],
    hora_inicio: datos[:hora_inicio]
  ) do |r|
    r.hora_fin = datos[:hora_fin]
    r.estado = datos[:estado]
  end
  puts "Reserva: #{reserva.fecha} #{reserva.hora_inicio.strftime('%H:%M')}-#{reserva.hora_fin.strftime('%H:%M')} (#{reserva.estado})"
end
puts "== Listo =="
