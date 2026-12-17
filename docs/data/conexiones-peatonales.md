# Conexiones a pie entre estaciones

El GTFS de FGV no incluye `transfers.txt`, así que las conexiones a pie viven en un registro propio y revisable: `data/manual/transfers.json`. Última revisión de las fuentes: **17/12/2026**.

**Regla de entrada:** solo conexiones que FGV o la Generalitat reconocen como transbordo y que constan en servicio. La cercanía nunca basta. Las dos estaciones siguen siendo entidades independientes: la conexión es un registro aparte y no toca ni el GTFS ni el grafo ferroviario.

## 1. Conexiones publicadas

| Conexión              | Por dónde                                  | Distancia            | A pie               | Validación                                           | En servicio según |
| --------------------- | ------------------------------------------ | -------------------- | ------------------- | ---------------------------------------------------- | ----------------- |
| Xàtiva – Alacant      | Pasillo subterráneo, abierto el 18/12/2025 | 260 m, oficial       | **3 min, oficial**  | No se sale de la red                                 | FGV, 04/12/2026   |
| Bailén – Alacant      | Pasaje peatonal de Bailén (25 + 125 m)     | 150 m, oficial       | 3 min, **estimado** | Se sale; 20 min para volver a validar sin otro viaje | GVA, 18/02/2026   |
| Pl. Espanya – Alacant | Por la calle, sin recorrido oficial        | 580 m, medida en OSM | 9 min, **estimado** | Se sale; 20 min para volver a validar sin otro viaje | GVA, 18/02/2026   |

Todas funcionan en los dos sentidos. Los enlaces, la fecha de cada publicación y lo que dice cada una están en el registro.

**No incluidas:**

- **Pl. Espanya – Bailén.** El Plan 2030–2050 (14/12/2026) propone unirlas. Hoy no existe ni hay un transbordo reconocido.
- **Los demás pares cercanos** que aparecen en [gtfs-analisis.md](gtfs-analisis.md): no hay una fuente oficial que los reconozca.

## 2. Dos tiempos distintos

| Dato                                        | Cálculo                                                                   | ¿Se muestra?                           |
| ------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------- |
| Tiempo caminando (`walkSeconds`)            | El oficial; si no hay, distancia ÷ 1,2 m/s, redondeado al minuto superior | Sí: «≈ 3 min». Si es estimado, se dice |
| Mínimo de transbordo (`minTransferSeconds`) | Tiempo caminando + 2 min de margen para andenes y escaleras               | No. Solo ordena itinerarios            |

La velocidad y el margen son **criterios del proyecto**, no datos oficiales.

## 3. Archivos

| Archivo                      | Contenido                                                                                 | Licencia        |
| ---------------------------- | ----------------------------------------------------------------------------------------- | --------------- |
| `data/manual/transfers.json` | Registro: estaciones, estado, distancia, tiempos, fuentes, cierres conocidos, exclusiones | Propio          |
| `service/transfers.json`     | Lo que usa la aplicación: solo conexiones con estado `operational`                        | Registro propio |
| `geometry/transfers.geojson` | Una línea por conexión, con `geometry: mapped` o `schematic`                              | ODbL            |

- **`mapped`** (Xàtiva y Bailén): el pasillo tal como está en OpenStreetMap (vías 1433332278 y 265054659). Los enlaces entre el pasillo y el símbolo de cada estación son esquemáticos.
- **`schematic`** (Pl. Espanya): una recta entre las dos estaciones. La interfaz avisa de que no es el recorrido exacto.

La construcción falla si cambia el nombre de una estación, si falta una fuente o si el pasillo desaparece del extracto OSM.

## 4. Cómo las usa el planificador

- Un paseo puede ir al principio, entre dos trenes o al final, y puede ser el viaje entero (Xàtiva → Alacant). Nunca se encadenan dos paseos.
- Los transbordos cuentan trenes, no paseos. El tiempo en tren y el tiempo a pie se muestran por separado.
- Si la mejor opción sale a la calle, se ofrece también la mejor que no lo hace, siempre que exija como mucho un transbordo más.
- Con las tres conexiones, las 20.306 parejas de estaciones tienen itinerario; antes, la L10 quedaba aislada.

## 5. Límites

- **Cierres temporales.** FGV cerró el pasillo de Xàtiva durante las mascletaes de Fallas de 2026 y en dos noches. El registro los guarda (`knownClosures`), pero el planificador aún no usa fechas: no los tendrá en cuenta hasta la Entrega F.
- **Horario de los pasillos.** No hay uno publicado aparte del servicio.
- **Accesibilidad.** FGV cita ascensor y escalera mecánica en Xàtiva y rampa en Alacant. Está en el registro, pero no se muestra: falta saberlo de las otras conexiones.
- **L7 en Xàtiva.** Una nota de FGV la cita, pero en el GTFS no para allí. Prevalece el GTFS.

## 6. Revisar o añadir una conexión

1. Buscar una fuente oficial que la reconozca y otra, reciente, que confirme que está abierta.
2. Editar `data/manual/transfers.json` y actualizar `confirmedOn` y `verifiedOn`.
3. Si cita una vía OSM nueva, `npm run data:osm:extract`.
4. `npm run data:build`, `npm run data:validate` y `npm run data:publish`.
