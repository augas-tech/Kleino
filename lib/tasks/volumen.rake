namespace :kleino do
  desc "Siembra datos de volumen para medir rendimiento (idempotente; usa KLEINO_VOLUMEN_PASSWORD)"
  task volumen: :environment do
    password = ENV["KLEINO_VOLUMEN_PASSWORD"].to_s

    if password.empty?
      abort <<~MENSAJE
        Falta la variable de entorno KLEINO_VOLUMEN_PASSWORD.

        Ejemplo de uso:
          KLEINO_VOLUMEN_PASSWORD='una-clave-local' bin/rake kleino:volumen
      MENSAJE
    end

    Kleino::Volumen.new(password: password).ejecutar
  end
end
