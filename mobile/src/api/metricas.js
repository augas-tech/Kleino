import { request } from "./client";

// GET /metricas acepta desde/hasta opcionales (YYYY-MM-DD).
// Sin fechas, el backend usa el mes actual.
export const getMetricas = (params = {}) => {
  const query = Object.entries(params)
    .filter(([, valor]) => String(valor ?? "").trim() !== "")
    .map(([clave, valor]) => `${encodeURIComponent(clave)}=${encodeURIComponent(valor)}`)
    .join("&");

  return request(`/metricas${query ? `?${query}` : ""}`);
};
