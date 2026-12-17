# Análisis del GTFS de Metrovalencia

**Fecha del análisis:** 16/12/2026 · **Archivo:** `data/raw/gtfs/metrovalencia.zip`, aportado por el autor (descarga del NAP)
**Reproducible con:** `npm run data:gtfs:analyze`. Escribe `data/reports/gtfs-analysis.json`, que no se versiona.

Todo lo que sigue sale del archivo. Lo que no está en el archivo se indica como ausente: no se ha completado con suposiciones.

## 1. Integridad y procedencia

| Comprobación                                          | Resultado                                                                                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SHA-256 del ZIP                                       | `b72fdd7b6d8303c051d32c502a4637f3f4c392fad04f3e9c2295ee3e828b83c2` (1.225.387 bytes)                                                                                  |
| Coincide con la copia de Mobility Database `mdb-2830` | **Sí, byte a byte.** Esa copia declara como origen `https://nap.transportes.gob.es/api/Fichero/download/1168`; ambas son el mismo archivo publicado por FGV en el NAP |
| Archivos descomprimidos                               | Idénticos al contenido del ZIP (`cmp` archivo por archivo)                                                                                                            |
| Fecha interna de los archivos                         | 13/12/2026 19:56                                                                                                                                                      |
| Codificación                                          | UTF-8 válido en todos los archivos, sin BOM. **Corrige el análisis de la Fase 0**, que indicó latin-1 en `stops.txt`: era un error de lectura                         |
| Comillas / separadores                                | Ningún campo entrecomillado; todas las filas con el número de columnas de su cabecera                                                                                 |
| Fin de línea                                          | `agency.txt` usa CRLF y sin salto final; el resto, LF                                                                                                                 |
| Agencia                                               | `Metro Valencia`, `http://www.metrovalencia.es`, zona horaria `Europe/Madrid`, idioma `es`                                                                            |

**Vigencia:** el servicio está definido del **13/12/2026 al 30/06/2027** (200 días consecutivos). A partir del 1/07/2027 el feed no contiene servicio: la aplicación debe avisar cuando la fecha consultada quede fuera de ese intervalo y no extrapolar horarios.

## 2. Archivos y campos

| Archivo              | Filas   | Campos                                                                                            |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------- |
| `agency.txt`         | 1       | agency_id, agency_name, agency_url, agency_timezone, agency_lang, agency_phone                    |
| `routes.txt`         | 153     | route_id, agency_id, route_short_name, route_long_name, route_type, route_color, route_text_color |
| `trips.txt`          | 11.904  | route_id, service_id, trip_id, trip_headsign, shape_id                                            |
| `stop_times.txt`     | 209.648 | trip_id, arrival_time, departure_time, stop_id, stop_sequence, timepoint                          |
| `stops.txt`          | 143     | stop_id, stop_name, stop_lat, stop_lon, zone_id                                                   |
| `calendar.txt`       | 8       | service_id, monday…sunday, start_date, end_date                                                   |
| `calendar_dates.txt` | 200     | service_id, date, exception_type                                                                  |
| `shapes.txt`         | 900     | shape_id, shape_pt_lat, shape_pt_lon, shape_pt_sequence                                           |

**Ausentes:** `feed_info.txt`, `transfers.txt`, `frequencies.txt`, `fare_*`, `pathways.txt`, `levels.txt`.
**Campos ausentes relevantes:** `direction_id` (trips), `block_id`, `wheelchair_accessible`, `bikes_allowed`, `location_type`, `parent_station`, `wheelchair_boarding`, `platform_code`, `stop_code`, `shape_dist_traveled`, `pickup_type`/`drop_off_type`.

> La ficha del NAP declara «accesibilidad» y «tarifas», pero el archivo no contiene ni campos de accesibilidad ni archivos de tarifas. La aplicación **no** mostrará accesibilidad sin otra fuente oficial. Las zonas (`zone_id`) sí están.

## 3. Cifras principales

| Concepto                                                | Valor                                                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Líneas comerciales (`route_short_name`)                 | **10** (1 a 10)                                                                                                            |
| Rutas GTFS (`route_id`)                                 | **153** — cada una es un par origen-destino de una línea, no una línea                                                     |
| Estaciones                                              | **143** `stop_id`, 143 nombres distintos, todas con servicio. Una estación = un `stop_id`, compartido por todas sus líneas |
| Viajes                                                  | **11.904**                                                                                                                 |
| Paradas programadas (`stop_times`)                      | 209.648                                                                                                                    |
| Patrones de recorrido distintos (secuencias de paradas) | **108**                                                                                                                    |
| Servicios (`service_id`)                                | 8                                                                                                                          |
| Primera y última salida                                 | 04:40 (L1, laborable) · 27:31, es decir, 03:31 del día siguiente                                                           |

**`route_id` no es una línea.** El identificador sigue el patrón `V{línea}-{origen}-{destino}` con los `stop_id` de los extremos (p. ej. `V1-13-20` = línea 1, Picassent → València Sud). Las 153 rutas se agrupan en 10 líneas por `route_short_name`; las 153 cumplen el patrón y su número coincide con `route_short_name`.

## 4. Líneas, variantes y sentidos

Tipo de transporte según la mayoría de sus viajes (`route_type`): **metro** (1) L1, L2, L3, L5, L7, L9; **tranvía** (0) L4, L6, L8, L10.

| Línea | Rutas GTFS | Viajes | Estaciones | Patrones | Servicio principal (viajes por sentido)                                                             | Destinos (`trip_headsign`)                                                                               |
| ----- | ---------- | ------ | ---------- | -------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1     | 43         | 1.073  | 41         | 30       | Bétera ⇄ Torrent (150 / 129); Castelló ⇄ Seminari-CEU                                               | Torrent, Bétera, Seminari - CEU, Castelló, Picassent, Empalme, València Sud, L'Alcúdia, Torrent Avinguda |
| 2     | 18         | 1.064  | 34         | 16       | Llíria ⇄ Torrent Avinguda (241 / 238); Paterna ⇄ Torrent Avinguda                                   | Torrent Avinguda, Llíria, Paterna, València Sud, Empalme                                                 |
| 3     | 16         | 1.002  | 27         | 9        | Rafelbunyol ⇄ Aeroport (440 / 437)                                                                  | Aeroport, Rafelbunyol, Machado, Alboraia Peris Aragó, Av. del Cid                                        |
| 4     | 14         | 2.219  | 32         | 11       | V. A. Estellés ⇄ Dr. Lluch (491 / 474); Mas del Rosari ⇄ Dr. Lluch; Ll. Llarga-Terramelar ⇄ Empalme | Dr. Lluch, Vicent Andrés Estellés, Mas del Rosari, Ll. Llarga - Terramelar, Empalme, Beteró              |
| 5     | 18         | 1.048  | 21         | 10       | Marítim ⇄ Aeroport (465 / 445)                                                                      | Marítim, Aeroport, Alameda, Machado, Av. del Cid                                                         |
| 6     | 11         | 1.041  | 21         | 8        | Marítim ⇄ Tossal del Rei (410 / 400)                                                                | Tossal del Rei, Marítim, Tarongers - Ernest Lluch, Beteró, Dr. Lluch                                     |
| 7     | 14         | 984    | 19         | 8        | Marítim ⇄ Torrent Avinguda (454 / 430)                                                              | Torrent Avinguda, Marítim, Machado, Alameda                                                              |
| 8     | 5          | 731    | 9          | 4        | Marítim ⇄ Neptú (360 / 360)                                                                         | Marítim, Neptú, Dr. Lluch                                                                                |
| 9     | 10         | 880    | 23         | 8        | Riba-roja de Túria ⇄ Alboraia Peris Aragó (219 / 217); Av. del Cid ⇄ Alboraia Peris Aragó           | Alboraia Peris Aragó, Riba-roja de Túria, Av. del Cid, Machado                                           |
| 10    | 4          | 1.862  | 8          | 4        | Alacant ⇄ Natzaret (508 / 508); Alacant ⇄ Ciutat Arts i Ciències - Justícia (423 / 423)             | Alacant, Natzaret, Ciutat Arts i Ciències - Justícia                                                     |

El detalle de los 108 patrones (origen, destino, número de paradas, viajes y shape) está en el informe JSON.

**Sentidos.** No hay `direction_id`. `trip_headsign` coincide siempre con el nombre de la última parada del viaje (0 discrepancias), así que el sentido se deriva del par (primera parada, última parada) y de su orden sobre el trazado de la línea, no de un campo.

**Tipos de variante observados:**

- **Servicio troncal** completo entre los extremos de la línea.
- **Servicios parciales** dentro del mismo trazado (p. ej. L2 Paterna ⇄ Torrent Avinguda, L10 Alacant ⇄ Ciutat Arts i Ciències - Justícia).
- **Ramales** de la propia línea: L1 hacia Castelló, Picassent o Torrent desde València Sud; L4 hacia Mas del Rosari, Vicent Andrés Estellés o Lloma Llarga - Terramelar desde À Punt.
- **Paradas no servidas por todos los viajes**: algunos viajes de L2 pasan sin detenerse en Font del Barranc (33 en lugar de 34 paradas).
- **Recorridos de una línea por la vía de otra**, de baja frecuencia (inicio y fin de servicio, cocheras): L5 y L7 a Machado (por la vía de L3/L9), L8 a La Cadena y Dr. Lluch (por la vía de L4/L6), L1 a Torrent Avinguda (por la vía de L2/L7). La lanzadera de L4 Lloma Llarga - Terramelar ⇄ Empalme (275 viajes por sentido) no es de este tipo: circula por vía de tranvía propia. Son reales —tienen horario— y deben dibujarse sobre la vía que realmente recorren, pero con menos peso visual que el servicio troncal.

## 5. Estaciones con varias líneas

**51 estaciones** tienen viajes de más de una línea. No todas son «correspondencias» en sentido comercial: muchas son estaciones de paso de un tronco compartido.

**Nodos de la red** (estaciones con más de dos estaciones vecinas en algún patrón): Torrent, Empalme, Àngel Guimerà, Jesús, Benimaclet, Alameda, Colón, Roses, Trinitat, Dr. Lluch, La Cadena, À Punt, Grau - La Marina, Canyamelar, Platja les Arenes. (La Canyada y Fuente del Jarro aparecen solo por los viajes de L2 que no paran en Font del Barranc; no son bifurcaciones.)

**Terminales (13):** Castelló, Bétera, Torrent Avinguda, Llíria, Aeroport, Rafelbunyol, Riba-roja de Túria, Mas del Rosari, Tossal del Rei, Ll. Llarga - Terramelar, Neptú, Alacant, Natzaret.

**Estaciones con más líneas:** Benimaclet (3, 4, 5, 6, 7, 9), Àngel Guimerà (1, 2, 3, 5, 9), Alameda, Colón, Facultats - Manuel Broseta y Machado (3, 5, 7, 9), Marítim (5, 6, 7, 8).

**Transbordos a pie entre estaciones distintas:** el GTFS no los declara (no hay `transfers.txt`). Hay 13 pares de estaciones a menos de 400 m con líneas diferentes (p. ej. Bailén [L7] ↔ Alacant [L10], 180 m; Pl. Espanya [L1, L2] ↔ Xàtiva [L3, L5, L9], 382 m). **Son candidatos, no correspondencias confirmadas**: no se muestran como transbordo sin una fuente oficial. Revisado el 17/12/2026: tres conexiones con Alacant la tienen ([conexiones-peatonales.md](conexiones-peatonales.md)).

## 6. Horarios y calendario

`calendar.txt` tiene 8 filas con **todos los días de la semana a 0**: no define servicio por sí mismo. El servicio se define **solo con `calendar_dates.txt`**: 200 fechas, todas `exception_type = 1`, **exactamente un servicio por día** y ningún día sin servicio. Las fechas `start_date`/`end_date` de `calendar.txt` no describen la vigencia real y no deben usarse.

| `service_id` | Viajes | Días | Lectura del calendario (descriptiva; el nombre oficial de cada tipo de día está en los calendarios de circulación de FGV, aún no contrastados) |
| ------------ | ------ | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 3091         | 1.714  | 90   | Lunes a jueves laborables                                                                                                                      |
| 3395         | 1.816  | 20   | Viernes; con viajes después de medianoche                                                                                                      |
| 3076         | 1.390  | 27   | Sábados; con viajes después de medianoche                                                                                                      |
| 3078         | 1.154  | 30   | Domingo y festivo (incluye 6/01, 29/03 y 5/04/2027)                                                                                            |
| 3184         | 1.594  | 20   | Laborables con menos viajes (1.594): 24 y 28–31/12, 4/01, 16–18/03, 30/03–1/04 y 21–30/06                                                      |
| 3421         | 1.696  | 7    | 5/01, 22/01, 19/03, 25/03, 2/04, 18/06 y 25/06; con viajes después de medianoche                                                               |
| 3080         | 1.276  | 5    | 1/01, 26/03, 28/03, 4/04 y 1/05/2027; con viajes después de medianoche                                                                         |
| 2695         | 1.264  | 1    | 25/12/2026; con viajes después de medianoche                                                                                                   |

**Servicio nocturno:** los servicios 2695, 3076, 3080, 3395 y 3421 tienen unos 104–107 viajes con salida posterior a las 24:00 (hasta las 27:31). Los horarios usan la notación GTFS de más de 24 h, que pertenecen al día de servicio anterior: la aplicación debe convertirlos respetando la zona `Europe/Madrid` y los cambios de hora (28/03/2027).

**Uso en la aplicación:** [horarios.md](horarios.md).

**Primeras salidas en laborable:** L1 04:40, L4 04:44, L3 04:52, L2 05:00, L9 05:14, L6 05:19, L5 05:25, L10 05:41, L7 05:48, L8 07:30.

**Calidad de horarios:** 0 viajes sin horarios, 0 viajes con una sola parada, 0 tiempos decrecientes, 0 llegadas posteriores a la salida, 0 paradas repetidas en un viaje, 0 saltos en `stop_sequence`. Todos los `timepoint = 1` (horas exactas, no estimadas).

## 7. Colores de las líneas

**`route_color` no es fiable por ruta.** Las líneas 1 a 9 tienen dos colores entre sus rutas, y el color minoritario de cada línea coincide con su color oficial mientras que el mayoritario pertenece a otra línea:

| Línea | Color mayoritario en GTFS (viajes) | Color minoritario en GTFS (viajes) | OSM `colour` | metrovalencia.es (CSS `.linea-N`) | Coherente con el oficial |
| ----- | ---------------------------------- | ---------------------------------- | ------------ | --------------------------------- | ------------------------ |
| 1     | `FEC601` (1.025)                   | `E60096` (48)                      | `#FDC600`    | `#e4be36` amarillo                | `FEC601`                 |
| 2     | `CE142B` (1.055)                   | `E60096` (9)                       | `#E70095`    | `#b4397f` magenta                 | `E60096`                 |
| 3     | `DD052C` (902)                     | `014A99` (100)                     | `#DD052B`    | `#b11c2f` rojo                    | `DD052C`                 |
| 4     | `F28D01` (2.126)                   | `014A99` (93)                      | `#004A99`    | `#2b498b` azul                    | `014A99`                 |
| 5     | `8884BF` (1.039)                   | `008F71` (9)                       | `#009870`    | `#4e886d` verde                   | `008F71`                 |
| 6     | `F28D01` (877)                     | `8884BF` (164)                     | `#8884BF`    | `#817fb3` lila                    | `8884BF`                 |
| 7     | `82CEE6` (976)                     | `F28D01` (8)                       | `#f28c00`    | `#ce7d28` naranja                 | `F28D01`                 |
| 8     | `B8804F` (721)                     | `82CEE6` (10)                      | `#82cee6`    | `#97c4da` azul claro              | `82CEE6`                 |
| 9     | `B7DD79` (879)                     | `B8804F` (1)                       | `#B7814F`    | `#a47e52` marrón                  | `B8804F`                 |
| 10    | `B7DD79` (1.862)                   | —                                  | `#b3cb6d`    | `#b7dd79` verde claro             | `B7DD79`                 |

Tres fuentes independientes (la hoja de estilos de la web oficial, las etiquetas de OpenStreetMap y el color minoritario del GTFS) coinciden en el tono de cada línea. El GTFS contiene, por tanto, la paleta oficial completa (una tonalidad por línea), pero mal asignada en la mayoría de las rutas de las líneas 2 a 9. `route_text_color` es siempre `FFFFFF`, lo que no da contraste suficiente sobre el amarillo, el azul claro ni el verde claro.

**Propuesta (decisión del autor):** tomar como color canónico de cada línea el valor de la columna «Coherente con el oficial» —es un valor del propio GTFS, verificado contra la web oficial y OSM— en una tabla de configuración documentada (`line-colors.json`), y no leer `route_color` ruta a ruta. Alternativa: usar los valores de la web oficial, más apagados. El color de texto sobre cada placa se calculará por contraste (WCAG), no se tomará de `route_text_color`.

## 8. Geometría: `shapes.txt`

| Indicador                                                   | Valor                                                                                                                             |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Shapes                                                      | 20 (2 por línea), 4–86 puntos, 900 puntos en total                                                                                |
| Puntos a menos de 15 m de una estación                      | 426 de 900                                                                                                                        |
| Segmento más largo                                          | 3,8 km (L1)                                                                                                                       |
| Viajes cuyo shape va **en sentido contrario** a sus paradas | **6.053 de 11.904**                                                                                                               |
| Viajes con alguna parada a más de 100 m de su propio shape  | **4.302** (hasta 2,2 km)                                                                                                          |
| Shapes por patrón                                           | Uno por línea y «sentido», compartido por todos los patrones, incluidos los parciales y los que circulan por la vía de otra línea |

**Conclusión:** `shapes.txt` es una aproximación de parada a parada, asignada por línea y no por recorrido, y con el sentido invertido en la mitad de los viajes. No sirve para dibujar las vías, ni para saber por dónde pasa un viaje concreto, ni para interpolar la posición de los trenes. La geometría se obtendrá de OpenStreetMap ([osm-geometria.md](osm-geometria.md)); el GTFS aporta las paradas, su orden y los horarios.

## 9. Inconsistencias y riesgos detectados

| Tipo                   | Detalle                                                                                                                                | Tratamiento propuesto                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Colores                | `route_color` asignado al color de otra línea en la mayoría de las rutas de L2–L9                                                      | Tabla canónica por línea (sección 7)                                                                 |
| `route_type`           | 3 rutas con tipo distinto al de su línea: `V4-87-98` (L4, metro), `V6-95-132` (L6, metro), `V7-70-123` (L7, tranvía), 1 viaje cada una | Tipo por línea comercial (mayoría), registrando la excepción                                         |
| Calendario             | `calendar.txt` sin días activos y con fechas que no reflejan la vigencia                                                               | Usar solo `calendar_dates.txt`; vigencia = primera y última fecha con servicio                       |
| Shapes                 | Ver sección 8                                                                                                                          | Geometría de OSM                                                                                     |
| Sin `direction_id`     | —                                                                                                                                      | Sentido derivado del orden sobre el trazado                                                          |
| Sin `transfers.txt`    | No hay transbordos ni tiempos de transbordo declarados                                                                                 | Transbordo solo en la misma estación (`stop_id`); a pie, solo las tres conexiones con fuente oficial |
| Sin accesibilidad      | Ni `wheelchair_boarding` ni `wheelchair_accessible`                                                                                    | No mostrar accesibilidad                                                                             |
| Sin `feed_info.txt`    | Sin versión ni fechas del feed                                                                                                         | Versión = SHA-256 del ZIP; vigencia de `calendar_dates`                                              |
| Nombres abreviados     | `Pl. Espanya`, `Av. del Cid`, `Ll. Llarga - Terramelar`; `Vicente Zaragozá` en castellano frente a `Vicent Zaragozà` en OSM            | Mostrar el nombre del GTFS (fuente oficial); los nombres de OSM solo para el emparejamiento          |
| Zona `+`               | Una estación con `zone_id = "+"`                                                                                                       | Mostrar tal cual; documentar al tratar tarifas                                                       |
| Sin estaciones sin uso | Las 143 estaciones tienen servicio; no hay referencias rotas entre archivos                                                            | —                                                                                                    |
