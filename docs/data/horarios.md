# Horarios por estación (Entrega E)

La ficha de cada estación muestra sus salidas programadas. Salen del GTFS oficial de FGV; no hay ningún dato en directo. Análisis del origen: [gtfs-analisis.md](gtfs-analisis.md) §6.

**Regla principal:** cada salida es la hora de un viaje concreto en `stop_times.txt`. Nunca se calcula sumando las medianas entre estaciones, que solo usa el planificador teórico.

## 1. Archivos

| Archivo                     | Contenido                                         | Cuándo se descarga              |
| --------------------------- | ------------------------------------------------- | ------------------------------- |
| `service/calendar.json`     | 8 servicios con sus fechas                        | Al abrir la primera ficha       |
| `timetable/<estación>.json` | Todas las salidas de una estación                 | Al abrir esa ficha              |
| `timetable/index.json`      | Lista de los 143 archivos con su tamaño y SHA-256 | Nunca: solo lo usan los scripts |

Al abrir la aplicación no se descarga ningún horario. El índice va aparte del manifiesto para no añadir 6 KiB a la carga inicial. Son derivados del GTFS, con la misma licencia (MITRAMS).

| Tamaño por estación    | Sin comprimir |    gzip |
| ---------------------- | ------------: | ------: |
| Mediana                |       3,7 KiB | 0,5 KiB |
| Máximo (Àngel Guimerà) |      18,2 KiB | 2,0 KiB |
| Las 143 juntas         |       705 KiB |  80 KiB |

### Formato

```jsonc
{
  "station": "S20",
  // variante y posición de la estación en ella: de aquí salen línea, sentido y destino
  "calls": [["L1-1-29-791f15", 19]],
  // service_id → [índice en calls, primer minuto, incrementos…]
  "services": { "3091": [[0, 355, 30, 30]] },
}
```

- Las horas son minutos desde el inicio del día de servicio y pueden pasar de 1.440. Todo el GTFS tiene segundos `00`; si un día no fuera así, la construcción falla en lugar de redondear.
- La última parada de un viaje es una llegada y no se guarda como salida.
- El destino es la última parada de ese viaje. Un servicio parcial tiene su propia variante y, por tanto, su propio destino.

## 2. Tiempo

Código: `src/domain/serviceTime.ts`.

- **Día de servicio.** Empieza en «mediodía menos 12 horas» en Europe/Madrid, como define GTFS. Un tren a las 25:10 es del día anterior. La ficha consulta siempre el servicio de hoy y el de ayer.
- **Cambio de hora.** Al contar desde el mediodía, cada salida conserva su instante real. El 28/03/2027, un tren a las 26:30 del sábado sale a las 03:30, porque a las 2:00 el reloj pasa a las 3:00.
- **Zona horaria.** No depende del dispositivo: las pruebas se ejecutan con el navegador en Nueva York.
- **Minutos restantes.** Diferencia entre las dos horas de reloj: a las 10:04, un tren de las 10:05 está a 1 minuto. El tren sigue en la lista, con «<1 min», hasta que acaba su minuto.

## 3. Tipo de día

El GTFS no nombra los tipos de día. La aplicación los deduce **comparando calendarios**, sin lista de festivos:

| Se muestra                     | Condición                                                       | Ejemplo           |
| ------------------------------ | --------------------------------------------------------------- | ----------------- |
| Horario habitual               | El servicio más frecuente de ese día de la semana               | Jueves 17/12/2026 |
| Horario de domingos y festivos | El servicio habitual del domingo, en otro día                   | 6/01, 29/03, 5/04 |
| Horario especial               | Cualquier otro                                                  | Navidad, Fallas   |
| Sin servicio programado        | Fecha dentro de la vigencia y sin servicio (hoy no hay ninguna) | —                 |
| Fuera del periodo publicado    | Antes del 13/12/2026 o después del 30/06/2027                   | 15/07/2027        |

Los festivos del calendario oficial (Decreto 42/2026 del Consell y las dos fiestas locales de València) coinciden con fechas que no llevan el horario habitual. No todos usan el de domingo: FGV programa el 22/01, el 19/03 y otros con servicios propios, y la ficha los llama «especial».

## 4. Direcciones

El filtro de dirección agrupa todas las líneas que salen hacia el mismo lado. Dos servicios van juntos si comparten la siguiente parada, o la línea y su sentido. Resultado: 118 estaciones con dos direcciones, 18 con una, 5 con tres, Àngel Guimerà con cuatro y Empalme con cinco. Una dirección **no es una vía ni un andén** ([vias-y-andenes.md](vias-y-andenes.md)).

## 5. Comprobaciones

- `npm run data:validate`: cada viaje del GTFS sale una vez de cada parada salvo la última. El recuento se contrasta con `tripsByService`, que se calcula aparte. Total: 197.744 salidas.
- `tests/unit/data/timetable.spec.ts`: compara salida a salida los archivos publicados con una lectura directa del ZIP original, en 10 estaciones y 13 fechas (laborable, viernes, sábado, domingo, Navidad, Fin de Año, Reyes, Fallas, cambio de hora, último día). Más de 20.000 salidas, todas iguales. Necesita el GTFS en local; sin él se omite.
- `tests/unit/domain/timetable.spec.ts` y `tests/e2e/departures.spec.ts`: calendario, madrugada, filtros, minutos, estados vacíos, error y reintento.

## 6. Límites

- **Solo programado.** Ni retrasos, ni cancelaciones, ni cambios posteriores a la publicación del GTFS. La ficha lo dice siempre y muestra la fecha de publicación.
- **Estaciones cerradas.** En Fallas de 2026, FGV cerró Xàtiva y Colón de 12:30 a 14:30. El GTFS no lo refleja y los cierres de 2027 no están anunciados: la ficha mostrará salidas a esas horas. Está pendiente decidir cómo registrar avisos de estación.
- **Caducidad.** Después del 30/06/2027 la ficha dice que no hay datos. Para actualizarlos: [red-ferroviaria.md](red-ferroviaria.md) §3.
- **Para la Entrega F.** Estos archivos no identifican el viaje, así que no sirven para seguir un tren de una estación a otra. El planificador usa su propio archivo de viajes (§7).

## 7. Viajes por variante (Entrega F)

`service/trips.json` lo usa el planificador con horarios (`scripts/network/trips.ts`, desde la versión de datos `r5`). Cada viaje conserva su hora en todas sus paradas.

```jsonc
{
  "variants": {
    "L3-…": {
      // Minutos desde la salida de la primera parada hasta cada parada (uno por parada de la variante).
      "patterns": [[0, 2, 4, 6, …]],
      // service_id → [patrón, primera salida, incrementos…] (minutos del día de servicio, pueden pasar de 1440).
      "services": { "3395": [[0, 330, 20, 20, 15, …]] }
    }
  }
}
```

- 11.904 viajes y 214 patrones distintos en las 108 variantes: unos 63 KiB, 7 KiB comprimido.
- La construcción se detiene si una hora tiene segundos o si las horas de un viaje retroceden.
- `npm run data:validate` (`checkTrips`) reconstruye cada salida desde los viajes y la compara con los horarios por estación, salida a salida. Además comprueba que el total coincide con el del calendario y que cada patrón tiene una hora por parada sin retrocesos.
- El planificador ([ARCHITECTURE.md](../ARCHITECTURE.md) §8 bis, v2) solo usa estas horas programadas. Los márgenes de transbordo son nuestros y se presentan como tales.
