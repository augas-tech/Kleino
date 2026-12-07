import { fireEvent, render, screen } from "@testing-library/react-native";
import ResumenScreen from "../src/screens/ResumenScreen";
import { useAuth } from "../src/auth/AuthContext";
import { getMetricas } from "../src/api/metricas";

jest.mock("../src/auth/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../src/api/metricas", () => ({ getMetricas: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (cb) => require("react").useEffect(cb, [cb]),
}));

const datos = {
  desde: "2026-12-01",
  hasta: "2026-12-31",
  dias: 31,
  totales: { sedes: 2, espacios: 15, reservas: 120, canceladas: 3, horas_reservadas: 80.5 },
  reservas_por_estado: {
    pendiente: 100,
    aprobada: 20,
    rechazada: 0,
    cancelada: 3,
    completada: 0,
  },
  top_espacios: [{ espacio_id: 1, nombre: "Sala A", sede: "Sede Uno", reservas: 40 }],
  ocupacion_por_sede: [
    {
      sede_id: 1,
      nombre: "Sede Uno",
      espacios: 5,
      reservas: 40,
      horas_reservadas: 80.5,
      horas_disponibles: 644,
      ocupacion: 0.125,
    },
  ],
};

beforeEach(() => {
  getMetricas.mockReset();
});

describe("pantalla Resumen (solo admin)", () => {
  test("muestra los totales del periodo", async () => {
    useAuth.mockReturnValue({ esAdmin: true });
    getMetricas.mockResolvedValue(datos);

    await render(<ResumenScreen />);

    expect(await screen.findByText("Resumen de tus sedes")).toBeTruthy();
    expect(screen.getByText("Sedes")).toBeTruthy();
    expect(screen.getByText("120")).toBeTruthy();
    expect(screen.getByText("80.5")).toBeTruthy();
  });

  test("muestra el top de espacios y la ocupación por sede", async () => {
    useAuth.mockReturnValue({ esAdmin: true });
    getMetricas.mockResolvedValue(datos);

    await render(<ResumenScreen />);

    expect(await screen.findByText("Sala A · Sede Uno")).toBeTruthy();
    expect(screen.getByText("12.5%")).toBeTruthy();
    expect(screen.getByText("80.5 h reservadas de 644 h disponibles")).toBeTruthy();
  });

  test("muestra el error y permite reintentar", async () => {
    useAuth.mockReturnValue({ esAdmin: true });
    getMetricas.mockRejectedValueOnce(new Error("No se pudieron cargar las métricas"));
    getMetricas.mockResolvedValueOnce(datos);

    await render(<ResumenScreen />);

    expect(await screen.findByText(/No se pudieron cargar las métricas/)).toBeTruthy();
    await fireEvent.press(screen.getByText(/Toca para reintentar/));
    expect(await screen.findByText("120")).toBeTruthy();
  });

  test("un usuario normal no consulta las métricas", async () => {
    useAuth.mockReturnValue({ esAdmin: false });

    await render(<ResumenScreen />);

    expect(screen.getByText("Solo los administradores pueden ver el resumen.")).toBeTruthy();
    expect(getMetricas).not.toHaveBeenCalled();
  });
});
