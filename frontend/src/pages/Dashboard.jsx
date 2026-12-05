import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

const API_URL = import.meta.env.VITE_API_URL;

const ETIQUETAS_ESTADO = {
  pendiente: "Pendientes",
  aprobada: "Aprobadas",
  rechazada: "Rechazadas",
  cancelada: "Canceladas",
  completada: "Completadas",
};

function Barra({ valor, maximo, color = "bg-navy" }) {
  const porcentaje = maximo > 0 ? Math.round((valor / maximo) * 100) : 0;
  return (
    <div className="h-2 w-full rounded bg-slate-100">
      <div className={`h-2 rounded ${color}`} style={{ width: `${porcentaje}%` }} />
    </div>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const esAdmin = user?.rol === "administrador";

  const [metricas, setMetricas] = useState(null);
  const [rango, setRango] = useState({ desde: "", hasta: "" });
  const [aplicado, setAplicado] = useState({ desde: "", hasta: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!esAdmin) return undefined;

    const params = new URLSearchParams();
    if (aplicado.desde) params.set("desde", aplicado.desde);
    if (aplicado.hasta) params.set("hasta", aplicado.hasta);
    const query = params.toString();

    let activo = true;
    setLoading(true);
    setError("");

    fetch(`${API_URL}/metricas${query ? `?${query}` : ""}`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("No se pudieron cargar las métricas");
        return res.json();
      })
      .then((data) => {
        if (activo) setMetricas(data);
      })
      .catch((e) => {
        if (activo) setError(e.message);
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
  }, [esAdmin, aplicado]);

  const handleFiltrar = (e) => {
    e.preventDefault();
    setAplicado({ ...rango });
  };

  const limpiarRango = () => {
    setRango({ desde: "", hasta: "" });
    setAplicado({ desde: "", hasta: "" });
  };

  const estados = metricas ? Object.entries(metricas.reservas_por_estado) : [];
  const maxEstado = Math.max(...estados.map(([, total]) => total), 1);
  const maxTop = Math.max(...(metricas?.top_espacios ?? []).map((f) => f.reservas), 1);

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-navy">Bienvenido a Kleino</h1>
        <div className="space-x-3 text-sm">
          <a href="/app/sedes" className="text-navy hover:underline">Sedes</a>
          <a href="/app/espacios" className="text-navy hover:underline">Espacios</a>
          <a href="/app/reservas" className="text-navy hover:underline">Reservas</a>
          <button onClick={logout} className="text-red-600 hover:underline">Cerrar sesión</button>
        </div>
      </div>
      <p className="mt-2 text-slate-500">
        Sesión iniciada como <span className="font-semibold">{user?.email_address}</span>
      </p>

      {!esAdmin && (
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <a href="/app/espacios" className="rounded border border-slate-200 p-6 hover:border-navy">
            <h2 className="font-bold text-navy">Espacios</h2>
            <p className="mt-1 text-sm text-slate-500">Buscar y reservar espacios disponibles</p>
          </a>
          <a href="/app/reservas" className="rounded border border-slate-200 p-6 hover:border-navy">
            <h2 className="font-bold text-navy">Reservas</h2>
            <p className="mt-1 text-sm text-slate-500">Revisar y cancelar tus reservas</p>
          </a>
          <a href="/app" className="rounded border border-slate-200 p-6 hover:border-navy">
            <h2 className="font-bold text-navy">Panel</h2>
            <p className="mt-1 text-sm text-slate-500">Volver a tu resumen</p>
          </a>
        </div>
      )}

      {esAdmin && (
        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-xl font-bold text-navy">Resumen de tus sedes</h2>
            <form onSubmit={handleFiltrar} className="flex flex-wrap items-end gap-2 text-sm">
              <label className="flex flex-col">
                <span className="text-slate-500">Desde</span>
                <input
                  type="date"
                  value={rango.desde}
                  onChange={(e) => setRango({ ...rango, desde: e.target.value })}
                  className="rounded border border-slate-300 px-2 py-1"
                />
              </label>
              <label className="flex flex-col">
                <span className="text-slate-500">Hasta</span>
                <input
                  type="date"
                  value={rango.hasta}
                  onChange={(e) => setRango({ ...rango, hasta: e.target.value })}
                  className="rounded border border-slate-300 px-2 py-1"
                />
              </label>
              <button type="submit" className="rounded bg-navy px-3 py-1.5 text-white hover:bg-navy/90">
                Aplicar
              </button>
              <button type="button" onClick={limpiarRango} className="rounded border border-slate-300 px-3 py-1.5 text-slate-600">
                Mes actual
              </button>
            </form>
          </div>

          {loading ? (
            <p className="mt-6 text-slate-500">Cargando métricas...</p>
          ) : error ? (
            <p className="mt-6 rounded bg-red-100 p-3 text-sm text-red-700">{error}</p>
          ) : metricas ? (
            <>
              <p className="mt-2 text-xs text-slate-500">
                Periodo: {metricas.desde} a {metricas.hasta} ({metricas.dias} días)
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                {[
                  ["Sedes", metricas.totales.sedes],
                  ["Espacios", metricas.totales.espacios],
                  ["Reservas", metricas.totales.reservas],
                  ["Horas reservadas", metricas.totales.horas_reservadas],
                ].map(([titulo, valor]) => (
                  <div key={titulo} className="rounded border border-slate-200 p-4">
                    <p className="text-xs uppercase tracking-wide text-slate-500">{titulo}</p>
                    <p className="mt-1 text-2xl font-bold text-navy">{valor}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                <div className="rounded border border-slate-200 p-4">
                  <h3 className="font-semibold text-navy">Reservas por estado</h3>
                  <div className="mt-3 space-y-2">
                    {estados.map(([estado, total]) => (
                      <div key={estado}>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600">{ETIQUETAS_ESTADO[estado] ?? estado}</span>
                          <span className="font-semibold">{total}</span>
                        </div>
                        <Barra valor={total} maximo={maxEstado} />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded border border-slate-200 p-4">
                  <h3 className="font-semibold text-navy">Espacios con más reservas</h3>
                  {metricas.top_espacios.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Sin reservas en el periodo.</p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {metricas.top_espacios.map((fila) => (
                        <div key={fila.espacio_id}>
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-600">{fila.nombre} · {fila.sede}</span>
                            <span className="font-semibold">{fila.reservas}</span>
                          </div>
                          <Barra valor={fila.reservas} maximo={maxTop} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 rounded border border-slate-200 p-4">
                <h3 className="font-semibold text-navy">Ocupación por sede</h3>
                {metricas.ocupacion_por_sede.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No tienes sedes registradas.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {metricas.ocupacion_por_sede.map((fila) => (
                      <div key={fila.sede_id}>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600">
                            {fila.nombre} · {fila.espacios} espacios · {fila.reservas} reservas
                          </span>
                          <span className="font-semibold">{(fila.ocupacion * 100).toFixed(1)}%</span>
                        </div>
                        <Barra valor={fila.ocupacion} maximo={1} color="bg-emerald-500" />
                        <p className="mt-1 text-xs text-slate-400">
                          {fila.horas_reservadas} h reservadas de {fila.horas_disponibles} h disponibles
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </section>
      )}
    </main>
  );
}
