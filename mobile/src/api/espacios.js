import { request } from "./client";
import { construirQuery } from "../utils/query";

// Listado paginado: devuelve { data, total, page, perPage }.
export const buscarEspacios = (params = {}) =>
  request(`/espacios${construirQuery(params)}`, { withMeta: true });

// Listado completo, usado por pantallas que solo necesitan los nombres.
export const getEspacios = () => request("/espacios");
export const getEspacio = (id) => request(`/espacios/${id}`);
export const createEspacio = (data) => request("/espacios", { method: "POST", body: data });
export const updateEspacio = (id, data) => request(`/espacios/${id}`, { method: "PATCH", body: data });
