import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { getMetricas } from "../api/metricas";
import { useAuth } from "../auth/AuthContext";

const ETIQUETAS_ESTADO = {
  pendiente: "Pendientes",
  aprobada: "Aprobadas",
  rechazada: "Rechazadas",
  cancelada: "Canceladas",
  completada: "Completadas",
};

function Barra({ valor, maximo }) {
  const porcentaje = maximo > 0 ? Math.min(100, Math.round((valor / maximo) * 100)) : 0;
  return (
    <View style={s.barraFondo}>
      <View style={[s.barra, { width: `${porcentaje}%` }]} />
    </View>
  );
}

export default function ResumenScreen() {
  const { esAdmin } = useAuth();
  const [metricas, setMetricas] = useState(null);
  const [rango, setRango] = useState({ desde: "", hasta: "" });
  const [aplicado, setAplicado] = useState({ desde: "", hasta: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const cargar = useCallback(async (filtros) => {
    try {
      setError(null);
      setMetricas(await getMetricas(filtros));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (esAdmin) cargar(aplicado);
    }, [cargar, esAdmin, aplicado])
  );

  if (!esAdmin) {
    return (
      <View style={s.center}>
        <Text style={s.vacio}>Solo los administradores pueden ver el resumen.</Text>
      </View>
    );
  }

  if (loading && !metricas) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const estados = metricas ? Object.entries(metricas.reservas_por_estado) : [];
  const maxEstado = Math.max(...estados.map(([, total]) => total), 1);
  const maxTop = Math.max(...(metricas?.top_espacios ?? []).map((fila) => fila.reservas), 1);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.contenido}>
      <Text style={s.titulo}>Resumen de tus sedes</Text>

      <View style={s.filtros}>
        <TextInput
          style={s.input}
          placeholder="Desde (YYYY-MM-DD)"
          value={rango.desde}
          onChangeText={(texto) => setRango({ ...rango, desde: texto })}
          accessibilityLabel="Fecha desde"
        />
        <TextInput
          style={s.input}
          placeholder="Hasta (YYYY-MM-DD)"
          value={rango.hasta}
          onChangeText={(texto) => setRango({ ...rango, hasta: texto })}
          accessibilityLabel="Fecha hasta"
        />
        <View style={s.filaBotones}>
          <Pressable
            style={[s.boton, s.botonPrimario]}
            accessibilityRole="button"
            onPress={() => setAplicado({ ...rango })}
          >
            <Text style={s.botonTexto}>Aplicar</Text>
          </Pressable>
          <Pressable
            style={[s.boton, s.botonSecundario]}
            accessibilityRole="button"
            onPress={() => {
              const vacio = { desde: "", hasta: "" };
              setRango(vacio);
              setAplicado(vacio);
            }}
          >
            <Text style={s.botonSecundarioTexto}>Mes actual</Text>
          </Pressable>
        </View>
      </View>

      {error ? (
        <Pressable onPress={() => cargar(aplicado)} accessibilityRole="button">
          <Text style={s.error}>{error} Toca para reintentar.</Text>
        </Pressable>
      ) : null}

      {metricas ? (
        <>
          <Text style={s.periodo}>
            {metricas.desde} a {metricas.hasta} · {metricas.dias} días
          </Text>

          <View style={s.tarjetas}>
            <Tarjeta titulo="Sedes" valor={metricas.totales.sedes} />
            <Tarjeta titulo="Espacios" valor={metricas.totales.espacios} />
            <Tarjeta titulo="Reservas" valor={metricas.totales.reservas} />
            <Tarjeta titulo="Horas reservadas" valor={metricas.totales.horas_reservadas} />
          </View>

          <View style={s.bloque}>
            <Text style={s.bloqueTitulo}>Reservas por estado</Text>
            {estados.map(([estado, total]) => (
              <View key={estado} style={s.item}>
                <View style={s.itemFila}>
                  <Text style={s.itemTexto}>{ETIQUETAS_ESTADO[estado] ?? estado}</Text>
                  <Text style={s.itemValor}>{total}</Text>
                </View>
                <Barra valor={total} maximo={maxEstado} />
              </View>
            ))}
          </View>

          <View style={s.bloque}>
            <Text style={s.bloqueTitulo}>Espacios con más reservas</Text>
            {metricas.top_espacios.length === 0 ? (
              <Text style={s.vacio}>Sin reservas en el periodo.</Text>
            ) : (
              metricas.top_espacios.map((fila) => (
                <View key={fila.espacio_id} style={s.item}>
                  <View style={s.itemFila}>
                    <Text style={s.itemTexto}>{fila.nombre} · {fila.sede}</Text>
                    <Text style={s.itemValor}>{fila.reservas}</Text>
                  </View>
                  <Barra valor={fila.reservas} maximo={maxTop} />
                </View>
              ))
            )}
          </View>

          <View style={s.bloque}>
            <Text style={s.bloqueTitulo}>Ocupación por sede</Text>
            {metricas.ocupacion_por_sede.length === 0 ? (
              <Text style={s.vacio}>No tienes sedes registradas.</Text>
            ) : (
              metricas.ocupacion_por_sede.map((fila) => (
                <View key={fila.sede_id} style={s.item}>
                  <View style={s.itemFila}>
                    <Text style={s.itemTexto}>
                      {fila.nombre} · {fila.espacios} espacios · {fila.reservas} reservas
                    </Text>
                    <Text style={s.itemValor}>{(fila.ocupacion * 100).toFixed(1)}%</Text>
                  </View>
                  <Barra valor={fila.ocupacion} maximo={1} />
                  <Text style={s.detalle}>
                    {fila.horas_reservadas} h reservadas de {fila.horas_disponibles} h disponibles
                  </Text>
                </View>
              ))
            )}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function Tarjeta({ titulo, valor }) {
  return (
    <View style={s.tarjeta}>
      <Text style={s.tarjetaTitulo}>{titulo}</Text>
      <Text style={s.tarjetaValor}>{valor}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  contenido: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  titulo: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginBottom: 12 },
  filtros: { backgroundColor: "#fff", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#e2e8f0" },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 10, marginBottom: 8, fontSize: 15 },
  filaBotones: { flexDirection: "row", gap: 8 },
  boton: { flex: 1, padding: 12, borderRadius: 8, alignItems: "center" },
  botonPrimario: { backgroundColor: "#2563eb" },
  botonSecundario: { borderWidth: 1, borderColor: "#cbd5e1" },
  botonTexto: { color: "#fff", fontWeight: "600", fontSize: 15 },
  botonSecundarioTexto: { color: "#475569", fontWeight: "600", fontSize: 15 },
  periodo: { color: "#64748b", fontSize: 13, marginTop: 10 },
  tarjetas: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  tarjeta: { width: "48%", backgroundColor: "#fff", borderRadius: 10, padding: 14, borderWidth: 1, borderColor: "#e2e8f0" },
  tarjetaTitulo: { fontSize: 12, color: "#64748b", textTransform: "uppercase" },
  tarjetaValor: { fontSize: 22, fontWeight: "700", color: "#0f172a", marginTop: 2 },
  bloque: { backgroundColor: "#fff", borderRadius: 10, padding: 14, borderWidth: 1, borderColor: "#e2e8f0", marginTop: 12 },
  bloqueTitulo: { fontSize: 16, fontWeight: "700", color: "#0f172a", marginBottom: 8 },
  item: { marginBottom: 10 },
  itemFila: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  itemTexto: { flex: 1, color: "#475569", fontSize: 14 },
  itemValor: { color: "#0f172a", fontWeight: "700", fontSize: 14, marginLeft: 8 },
  barraFondo: { height: 8, backgroundColor: "#e2e8f0", borderRadius: 4, overflow: "hidden" },
  barra: { height: 8, backgroundColor: "#2563eb", borderRadius: 4 },
  detalle: { color: "#94a3b8", fontSize: 12, marginTop: 4 },
  vacio: { color: "#64748b", fontSize: 14, textAlign: "center" },
  error: { color: "#b91c1c", marginTop: 10 },
});
