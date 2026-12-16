# Geometría ferroviaria desde OpenStreetMap

**Fecha de la investigación:** 16/12/2026 · **Datos OSM a:** 16/12/2026 15:20 UTC (marca `osm_base` de Overpass)
**Reproducible con:** `scripts/osm/relations.overpassql` (consulta) + `npm run data:osm:analyze -- <respuesta.json>`. Escribe `data/reports/osm-relations.json`, que no se versiona.
**Licencia:** datos © colaboradores de OpenStreetMap, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## 1. Por qué hace falta

`shapes.txt` une las estaciones con tramos casi rectos, comparte un único shape entre todos los recorridos de una línea y lo usa al revés en la mitad de los viajes ([gtfs-analisis.md §8](gtfs-analisis.md#8-geometría-shapestxt)). Para que las líneas sigan las vías (curvas, túneles, ramales, tramos compartidos) se necesita otra fuente. El GTFS sigue siendo la fuente de todo lo operativo: estaciones, orden de paso, horarios y calendario.

## 2. Qué hay en OpenStreetMap

Hay **26 relaciones `type=route`** con `network=Metrovalencia` y `operator=Ferrocarrils de la Generalitat Valenciana`, todas con `public_transport:version=2` (cada relación es un recorrido en un sentido, con las vías en orden y las paradas como miembros).

| Línea | Tipo OSM | Relaciones | Recorridos en OSM                                                      | Longitud   | En túnel | Puentes    |
| ----- | -------- | ---------- | ---------------------------------------------------------------------- | ---------- | -------- | ---------- |
| 1     | `subway` | 2          | Castelló ⇄ Bétera                                                      | 72,2 km    | 6,6 km   | 2,0 km     |
| 2     | `subway` | 2          | Torrent Avinguda ⇄ Llíria                                              | 40,1 km    | 8,2 km   | 0,9 km     |
| 3     | `subway` | 2          | Aeroport ⇄ Rafelbunyol                                                 | 24,7 km    | 14,5 km  | 0,1 km     |
| 4     | `tram`   | 6          | Dr. Lluch ⇄ Mas del Rosari, ⇄ Fira València, ⇄ Lloma Llarga Terramelar | 12,5–15 km | < 0,1 km | 0,2–0,3 km |
| 5     | `subway` | 2          | Aeroport ⇄ Marítim                                                     | 13,3 km    | 13,3 km  | —          |
| 6     | `tram`   | 2          | Tossal del Rei ⇄ Marítim                                               | 8,6–8,9 km | 0,2 km   | —          |
| 7     | `subway` | 2          | Marítim ⇄ Torrent Avinguda                                             | 15,7 km    | 7,4 km   | 0,5 km     |
| 8     | `tram`   | 2          | Marítim ⇄ Neptú                                                        | 1,3 km     | 0,2 km   | —          |
| 9     | `subway` | 2          | Alboraia Peris Aragó ⇄ Riba-roja de Túria                              | 23,4 km    | 14,5 km  | 0,2 km     |
| 10    | `tram`   | 4          | Alacant ⇄ Natzaret, Alacant ⇄ Ciutat Arts i Ciències - Justícia        | 3,4–5,0 km | 2,1 km   | 0,2 km     |

**Calidad de las relaciones:**

- **Continuidad:** las 26 relaciones forman una cadena de vías sin huecos (0 discontinuidades) y sin miembros que falten en la descarga.
- **Longitudes coherentes con el GTFS:** L1 72,2 km frente a 70,9 km del shape; L2 40,1 frente a 39,8; L3 24,7 frente a 24,6.
- **Túneles y puentes** etiquetados (`tunnel=yes`, `bridge=yes`): permiten dibujar los tramos subterráneos de forma distinta.
- **Colores** (`colour`) presentes en 25 de las 26 relaciones y coherentes con la web oficial ([gtfs-analisis.md §7](gtfs-analisis.md#7-colores-de-las-líneas)).
- No se encontraron relaciones `route_master` con `network=Metrovalencia`; no son necesarias.

**Infraestructura compartida** (km de vía usados por varias líneas según las relaciones, **sumando las dos vías** de la doble vía; los km de línea, la mitad aproximadamente, están en [red-ferroviaria.md §8](red-ferroviaria.md#8-tramos-corredores-y-tramos-compartidos)):

| Líneas    | km   | Líneas        | km  |
| --------- | ---- | ------------- | --- |
| 1 + 2 + 7 | 18,4 | 2 + 7         | 3,1 |
| 3 + 5 + 9 | 18,0 | 6 + 8         | 1,9 |
| 1 + 2     | 10,0 | 3 + 5 + 7 + 9 | 1,8 |
| 4 + 6     | 9,5  | 3 + 5         | 0,8 |
| 3 + 9     | 7,8  |               |     |
| 5 + 7     | 5,8  |               |     |

Estos tramos son los que se dibujarán como **líneas paralelas** (una por línea, desplazadas lateralmente).

## 3. Correspondencia con las estaciones del GTFS

Para cada estación del GTFS se buscó la parada (`stop*`) más cercana en las relaciones de **sus mismas líneas**, y su distancia a las vías de cada línea que la sirve.

| Resultado                                    | Estaciones |
| -------------------------------------------- | ---------- |
| Parada OSM a ≤ 50 m                          | 102 de 143 |
| Parada OSM a ≤ 150 m                         | 135 de 143 |
| Más de 150 m (revisión manual)               | 8          |
| Nombre distinto pero misma estación (≤ 60 m) | 4          |

**Revisados a mano (parada OSM a más de 150 m):** Col·legi El Vedat (1.299 m), Espioca (539 m), Castelló (431 m), La Vallesa (301 m), Font del Barranc (187 m), Florista (171 m), Torrent (164 m) y València Sud (153 m). Que la coordenada GTFS esté cerca de la vía no prueba que esté en la estación: en El Vedat y Castelló cae sobre la vía, pero lejos de los andenes. **Resuelto en la Fase 2.1** con ortofotos del IGN, direcciones oficiales, Wikidata y prensa. En los ocho casos los andenes reales están en la posición de OSM; en La Vallesa, porque el apeadero se trasladó. Detalle en [red-ferroviaria.md §6](red-ferroviaria.md#6-estaciones-gtfs--osm) y pruebas en `data/manual/stations.json`. El GTFS no se modifica.

**Nombres que difieren:** Pl. Espanya / Plaça Espanya, Av. del Cid / Avinguda del Cid, Vicente Zaragozá / Vicent Zaragozà, Ll. Llarga - Terramelar / Lloma Llarga Terramelar. La aplicación muestra el nombre del GTFS. Una relación de L4 se titula «Fira València» mientras el GTFS llama al terminal «Vicent Andrés Estellés»; el emparejamiento es por posición, no por nombre.

**Estaciones lejos de la vía de una línea que las sirve:** corresponden a los recorridos del GTFS que circulan por la vía de otra línea y que OSM no modela como parte de esa línea: L5 y L7 a Facultats - Manuel Broseta, Benimaclet y Machado (por la vía de L3/L9), L8 a Canyamelar, Platja les Arenes, Platja Malva-rosa, La Cadena y Dr. Lluch (por la vía de L4/L6), L1 a Torrent Avinguda (por la vía de L2/L7). También Font del Barranc (L2), a 186 m de la vía en el GTFS y a 187 m en OSM: pendiente de verificación.

**Conclusión:** no basta con «una relación OSM por línea». Las relaciones sirven para identificar qué vías usa cada línea y su color, pero la geometría de cada **patrón del GTFS** debe calcularse recorriendo un **grafo de vías** formado por todas las vías de las relaciones (y, si hace falta, por las vías `railway=subway|light_rail|tram|rail` de FGV que unen ramales). Así se cubren los 108 patrones, incluidos los que pasan por la vía de otra línea.

## 4. Extracción reproducible (sin Overpass en el navegador)

Overpass **no** se consultará desde la aplicación. Durante esta investigación, la instancia pública principal respondió 502 repetidamente («at capacity») y pide expresamente no usarla de forma automatizada; además, el resultado cambia con cada edición de OSM.

| Opción                                                                                               | Ventajas                                                 | Inconvenientes                                                                                                 |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **A. Extracto Geofabrik** `europe/spain/valencia` (142 MB, diario) + filtro con `osmium tags-filter` | Sin límites de uso; fecha y MD5 publicados; reproducible | Requiere `osmium` (no instalado; disponible vía Docker) o un lector PBF en Node como dependencia de desarrollo |
| B. Instantánea Overpass guardada en `data/raw/osm/` con su marca `osm_base`                          | Ya probada; consulta pequeña (≈ 0,9 MB)                  | Depende de la disponibilidad de un servicio público; hay que respetar sus límites                              |

**Recomendación:** A como vía principal (el script anota la fecha y el MD5 del extracto usado), B como alternativa documentada. En ambos casos el archivo de entrada se guarda en `data/raw/osm/` (fuera de Git) y el resultado procesado indica la fecha de los datos OSM.

## 5. Licencias y atribución

- **OSM (ODbL 1.0):** la geometría procesada es una base de datos derivada y la aplicación la sirve al público; por tanto, ese archivo se ofrecerá bajo ODbL y la interfaz mostrará «© colaboradores de OpenStreetMap» (ya visible por la cartografía base). Para no mezclar licencias, la geometría derivada de OSM irá en un archivo propio (`tracks`), separado de los datos derivados del GTFS (`network`, `stops`, `timetables`), unidos por identificadores.
- **GTFS (Licencia de datos abiertos del MITRAMS):** permite el uso comercial y no comercial. Obliga a citar al MITRAMS como fuente indicando si son datos en bruto o explotados, y en plataformas digitales a mostrar el texto «**Powered by MITRAMS**» con enlace a https://www.transportes.gob.es. También obliga a no desnaturalizar la información, a conservar la fecha de actualización y a no sugerir que el Ministerio o FGV respaldan la aplicación. La redistribución de los datos debe hacerse bajo el mismo tipo de licencia.
- Este análisis no es asesoramiento jurídico; las condiciones literales están en SOURCES.md.
