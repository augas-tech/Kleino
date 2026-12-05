module Espacios
  # Encapsula la consulta del listado de espacios.
  #
  # Recibe el scope ya filtrado por Pundit (policy_scope) para no saltarse
  # los permisos: el query object solo se encarga de ordenar y, más adelante,
  # de aplicar los filtros de búsqueda.
  class BuscarQuery
    def initialize(scope)
      @scope = scope
    end

    def call
      scope.order(:nombre)
    end

    private

    attr_reader :scope
  end
end
