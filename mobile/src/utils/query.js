// Arma el query string de búsqueda omitiendo los filtros vacíos.
export const construirQuery = (params = {}) => {
  const usados = Object.entries(params).filter(([, valor]) => String(valor ?? "").trim() !== "");
  if (usados.length === 0) return "";

  const pares = usados.map(([clave, valor]) => `${encodeURIComponent(clave)}=${encodeURIComponent(valor)}`);
  return `?${pares.join("&")}`;
};
