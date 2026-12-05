module Paginacion
  extend ActiveSupport::Concern

  PER_PAGE_POR_DEFECTO = 25
  PER_PAGE_MAXIMO = 100

  private

  # La paginación es opcional para no romper a los clientes que ya pedían el
  # listado completo. Si el cliente envía page o per_page, se pagina y se
  # informa el total por headers (el cuerpo sigue siendo un arreglo JSON).
  def paginar(scope)
    return scope unless paginado?

    pagina = [ params[:page].to_i, 1 ].max
    por_pagina = params[:per_page].to_i
    por_pagina = PER_PAGE_POR_DEFECTO if por_pagina <= 0
    por_pagina = [ por_pagina, PER_PAGE_MAXIMO ].min

    total = scope.count
    response.headers["X-Total-Count"] = total.to_s
    response.headers["X-Page"] = pagina.to_s
    response.headers["X-Per-Page"] = por_pagina.to_s

    scope.offset((pagina - 1) * por_pagina).limit(por_pagina)
  end

  def paginado?
    params[:page].present? || params[:per_page].present?
  end
end
