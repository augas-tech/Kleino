# Mejora arquitectónica: query objects para espacios y disponibilidad

## 1. Problema identificado

La lógica de consulta estaba repartida entre el controller y el modelo:

- `EspaciosController#index` armaba directamente la consulta (`policy_scope(Espacio).order(:nombre)`).
- `Reserva#sin_solapamiento` mezclaba una regla de negocio (no permitir cruces de horario) con una consulta SQL larga dentro del modelo.

Eso dificultaba reutilizar la consulta de disponibilidad (por ejemplo, para el futuro filtro de espacios libres por fecha) y hacía que el controller y el modelo supieran demasiado sobre cómo se consultan los datos.

## 2. Situación inicial (código "antes")

En `app/controllers/espacios_controller.rb`:

```ruby
def index
  render json: policy_scope(Espacio).order(:nombre)
end
```

En `app/models/reserva.rb`:

```ruby
def sin_solapamiento
  return unless ocupa_cupo?
  return if espacio_id.blank? || fecha.blank? || hora_inicio.blank? || hora_fin.blank?

  conflicto = Reserva.where(espacio_id: espacio_id, fecha: fecha)
                      .where.not(id: id)
                      .where.not(estado: ESTADOS_SIN_CUPO)
                      .where("hora_inicio < ? AND hora_fin > ?", hora_fin, hora_inicio)
                      .exists?

  errors.add(:base, "el espacio ya está reservado en ese horario") if conflicto
end
```

## 3. Solución aplicada

Se crearon dos **query objects**:

- `app/queries/espacios/buscar_query.rb`: recibe el scope que entrega Pundit y devuelve el listado ordenado. El controller solo lo invoca.
- `app/queries/reservas/disponibilidad_query.rb`: encapsula la consulta de solapamiento. La usa el modelo y, en el siguiente PR, la usarán los filtros de disponibilidad.

Controller después del cambio:

```ruby
def index
  render json: Espacios::BuscarQuery.new(policy_scope(Espacio)).call
end
```

Modelo después del cambio:

```ruby
def sin_solapamiento
  return unless ocupa_cupo?
  return if espacio_id.blank? || fecha.blank? || hora_inicio.blank? || hora_fin.blank?

  ocupado = Reservas::DisponibilidadQuery.new(
    espacio_id: espacio_id,
    fecha: fecha,
    hora_inicio: hora_inicio,
    hora_fin: hora_fin,
    excluir_id: id
  ).ocupado?

  errors.add(:base, "el espacio ya está reservado en ese horario") if ocupado
end
```

**PR que implementa esta mejora:** https://github.com/augas-tech/Kleino/pull/43.

## 4. Beneficios

- **Una sola responsabilidad por clase:** el controller solo responde HTTP y el modelo solo valida reglas; la consulta vive en su query object.
- **Reutilización:** `Reservas::DisponibilidadQuery` se puede usar tanto para validar una reserva como para filtrar espacios libres por fecha.
- **Más fácil de testear:** los tests de los query objects no necesitan pasar por un controller ni por una sesión HTTP.
- **Permisos intactos:** el query object recibe el `policy_scope`, así que Pundit sigue siendo la única fuente de verdad sobre qué puede ver cada rol.

## Glosario breve

- **Query object:** clase pequeña que encapsula una consulta a la base de datos.
- **Scope:** consulta reutilizable de ActiveRecord; en este caso, el que devuelve Pundit con los registros permitidos para el usuario.
- **Pundit / `policy_scope`:** gema y método que limitan los registros según el rol y la propiedad.
- **N+1:** problema de rendimiento que ocurre cuando se hace una consulta por cada fila; no se introduce aquí y se vigila en el PR de performance.
