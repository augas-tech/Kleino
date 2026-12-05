class MetricaPolicy < ApplicationPolicy
  # El panel de métricas es exclusivo de administradores. El filtro por sede se
  # aplica en Metricas::ResumenQuery usando el usuario actual.
  def index?
    user.administrador?
  end
end
