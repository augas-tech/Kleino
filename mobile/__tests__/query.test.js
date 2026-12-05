import { construirQuery } from "../src/utils/query";

describe("construirQuery", () => {
  test("devuelve cadena vacía si no hay filtros", () => {
    expect(construirQuery({ q: "", tipo: "", capacidad_min: "" })).toBe("");
  });

  test("incluye solo los filtros con valor", () => {
    expect(construirQuery({ q: "sala", tipo: "", capacidad_min: 4 })).toBe("?q=sala&capacidad_min=4");
  });

  test("codifica los valores para la URL", () => {
    expect(construirQuery({ q: "sala reunión" })).toBe("?q=sala%20reuni%C3%B3n");
  });
});
