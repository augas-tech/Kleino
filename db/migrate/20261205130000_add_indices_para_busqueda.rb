class AddIndicesParaBusqueda < ActiveRecord::Migration[8.1]
  def change
    # Orden del listado y filtros de búsqueda de espacios.
    add_index :espacios, :nombre
    add_index :espacios, [ :estado, :tipo ]
    add_index :espacios, :capacidad

    # Filtro de disponibilidad y orden por fecha de las reservas.
    add_index :reservas, [ :fecha, :estado ]
  end
end
