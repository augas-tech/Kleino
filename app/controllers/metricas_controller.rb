class MetricasController < ApplicationController
  after_action :verify_authorized

  def index
    authorize :metrica, :index?

    desde, hasta = rango
    return if performed?

    render json: Metricas::ResumenQuery.new(user: Current.user, desde: desde, hasta: hasta).call
  end

  private

  # Rango por defecto: mes actual. Si el cliente manda fechas, se validan.
  def rango
    desde = params[:desde].present? ? Date.iso8601(params[:desde].to_s) : Date.current.beginning_of_month
    hasta = params[:hasta].present? ? Date.iso8601(params[:hasta].to_s) : Date.current.end_of_month

    if hasta < desde
      render json: { error: "hasta debe ser mayor o igual a desde" }, status: :unprocessable_content
      return
    end

    [ desde, hasta ]
  rescue ArgumentError
    render json: { error: "Formato de fecha inválido (usa YYYY-MM-DD)" }, status: :unprocessable_content
    nil
  end
end
