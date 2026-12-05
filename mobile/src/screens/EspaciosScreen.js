import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { buscarEspacios } from "../api/espacios";
import { useAuth } from "../auth/AuthContext";
import { tipoLabel } from "../utils/format";

const PER_PAGE = 15;

export default function EspaciosScreen({ navigation }) {
  const { esAdmin } = useAuth();
  const [espacios, setEspacios] = useState([]);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [capacidadMin, setCapacidadMin] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const cargar = useCallback(async ({ pagina = 1, acumular = false, filtros } = {}) => {
    const filtrosUsados = filtros ?? { q, tipo, capacidad_min: capacidadMin };
    try {
      setError(null);
      const meta = await buscarEspacios({ ...filtrosUsados, page: pagina, per_page: PER_PAGE });
      const data = meta.data ?? [];
      setEspacios((prev) => (acumular ? [...prev, ...data] : data));
      setTotal(meta.total ?? data.length);
      setPage(pagina);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [q, tipo, capacidadMin]);

  useFocusEffect(useCallback(() => { cargar({ pagina: 1 }); }, [cargar]));

  const buscar = () => {
    setLoading(true);
    cargar({ pagina: 1 });
  };

  const limpiar = () => {
    setQ("");
    setTipo("");
    setCapacidadMin("");
    setLoading(true);
    cargar({ pagina: 1, filtros: {} });
  };

  const cargarMas = () => {
    if (loadingMore || espacios.length >= total) return;
    setLoadingMore(true);
    cargar({ pagina: page + 1, acumular: true });
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" /></View>;

  return (
    <View style={s.container}>
      {esAdmin && (
        <Pressable style={s.nuevo} accessibilityRole="button" onPress={() => navigation.navigate("EspacioForm")}>
          <Text style={s.nuevoText}>+ Nuevo espacio</Text>
        </Pressable>
      )}

      <View style={s.filtros}>
        <TextInput
          style={s.input} placeholder="Buscar por nombre"
          value={q} onChangeText={setQ} accessibilityLabel="Buscar por nombre"
        />
        <View style={s.fila}>
          <TextInput
            style={[s.input, s.mitad]} placeholder="Tipo (sala, cancha...)"
            value={tipo} onChangeText={setTipo} accessibilityLabel="Filtrar por tipo"
          />
          <TextInput
            style={[s.input, s.mitad]} placeholder="Capacidad mínima"
            value={capacidadMin} onChangeText={setCapacidadMin}
            keyboardType="number-pad" accessibilityLabel="Capacidad mínima"
          />
        </View>
        <View style={s.fila}>
          <Pressable style={[s.boton, s.buscar]} accessibilityRole="button" onPress={buscar}>
            <Text style={s.botonTexto}>Buscar</Text>
          </Pressable>
          <Pressable style={[s.boton, s.limpiar]} accessibilityRole="button" onPress={limpiar}>
            <Text style={s.limpiarTexto}>Limpiar</Text>
          </Pressable>
        </View>
      </View>

      {error && (
        <Pressable onPress={() => cargar({ pagina: 1 })}><Text style={s.error}>{error} Toca para reintentar.</Text></Pressable>
      )}
      <FlatList
        data={espacios}
        keyExtractor={(e) => String(e.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); cargar({ pagina: 1 }); }} />}
        ListEmptyComponent={<Text style={s.empty}>No hay espacios que coincidan con los filtros.</Text>}
        ListFooterComponent={
          espacios.length < total ? (
            <Pressable style={s.mas} accessibilityRole="button" onPress={cargarMas} disabled={loadingMore}>
              <Text style={s.masTexto}>{loadingMore ? "Cargando..." : "Cargar más"}</Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={s.card} accessibilityRole="button"
            onPress={() => navigation.navigate("EspacioDetalle", { espacio: item })}
          >
            <Text style={s.nombre}>{item.nombre}</Text>
            <Text style={s.meta}>
              {tipoLabel(item.tipo)}{item.capacidad ? ` · ${item.capacidad} personas` : ""}
            </Text>
            {item.ubicacion ? <Text style={s.meta}>{item.ubicacion}</Text> : null}
            {item.estado !== "activo" && <Text style={s.inactivo}>Inactivo</Text>}
          </Pressable>
        )}
      />
      <Text style={s.contador}>{espacios.length} de {total} espacios</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc", padding: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  filtros: { backgroundColor: "#fff", borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#e2e8f0" },
  fila: { flexDirection: "row", gap: 8, marginTop: 8 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 12, fontSize: 16 },
  mitad: { flex: 1 },
  boton: { flex: 1, padding: 12, borderRadius: 8, alignItems: "center" },
  buscar: { backgroundColor: "#2563eb" },
  botonTexto: { color: "#fff", fontWeight: "600", fontSize: 16 },
  limpiar: { borderWidth: 1, borderColor: "#cbd5e1" },
  limpiarTexto: { color: "#475569", fontWeight: "600", fontSize: 16 },
  card: { backgroundColor: "#fff", borderRadius: 10, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: "#e2e8f0" },
  nombre: { fontSize: 17, fontWeight: "700", color: "#0f172a", marginBottom: 4 },
  meta: { fontSize: 14, color: "#475569" },
  inactivo: { marginTop: 6, color: "#b91c1c", fontWeight: "600" },
  error: { color: "#b91c1c", marginBottom: 12 },
  empty: { textAlign: "center", color: "#64748b", marginTop: 32 },
  nuevo: { backgroundColor: "#2563eb", padding: 12, borderRadius: 8, alignItems: "center", marginBottom: 12 },
  nuevoText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  mas: { padding: 14, alignItems: "center", borderRadius: 8, borderWidth: 1, borderColor: "#2563eb", marginBottom: 8 },
  masTexto: { color: "#2563eb", fontWeight: "600", fontSize: 16 },
  contador: { textAlign: "center", color: "#64748b", fontSize: 13, marginTop: 4 },
});
