# Fase 2 — Estrategia de implementación de la red ferroviaria

**Estado:** decisiones aprobadas por el autor el 16/12/2026. **Fase 2.1 implementada** (pendiente de aprobación): la implementación real y sus resultados están en [docs/data/red-ferroviaria.md](data/red-ferroviaria.md), que prevalece sobre el boceto de la 2.1 de este documento. Las fases 2.2 a 2.5 no empiezan sin aprobación de la Fase 1 y de la entrega de la 2.1.
**Base:** [docs/data/gtfs-analisis.md](data/gtfs-analisis.md) y [docs/data/osm-geometria.md](data/osm-geometria.md).

## Principios

1. **GTFS = verdad operativa:** líneas, estaciones, orden de paso, destinos, horarios y calendario. Lo que el GTFS no trae (accesibilidad, transbordos a pie, tarifas) no se muestra hasta tener una fuente oficial.
2. **OSM = geometría:** por dónde van las vías, túneles, puentes y tramos compartidos. No aporta horarios ni nombres visibles.
3. **Nada inventado:** si un tramo no puede situarse sobre vías verificadas, no se dibuja como vía (ver «Tramos sin geometría fiable»).
4. **Todo fuera del navegador:** un canal de scripts en `scripts/` produce archivos estáticos versionados. El navegador nunca consulta Overpass, el NAP ni Geofabrik.
5. **Reproducible y auditable:** cada ejecución registra el SHA-256 del GTFS, la fecha y el MD5 del extracto OSM, y genera un informe de calidad. Si una comprobación crítica falla, el canal se detiene y no publica datos a medias.
6. **Licencias según el origen de cada dato:** lo calculado a partir de OSM (geometría, posiciones, recorridos de las variantes) va bajo ODbL; lo calculado solo con el GTFS, bajo la licencia del MITRAMS. Se unen por identificadores. Separar archivos no basta por sí solo: ver [docs/data/licencias.md](data/licencias.md).

---

## Fase 2.1 — Análisis, importación y normalización de datos

### Canal de datos

```text
data/raw/gtfs/metrovalencia.zip ─┐
                                 ├─ 1. ingest-gtfs ──► data/work/gtfs.json (normalizado)
data/raw/osm/valencia.osm.pbf ───┤
                                 ├─ 2. extract-osm ──► data/work/osm-rail.json (vías y paradas FGV)
                                 ├─ 3. build-graph ──► grafo de vías (nodos = uniones y estaciones)
                                 ├─ 4. snap-stations ─► estaciones proyectadas sobre el grafo
                                 ├─ 5. route-patterns ► geometría de cada patrón (camino en el grafo)
                                 ├─ 6. corridors ────► tramos compartidos + orden de carriles
                                 ├─ 7. timetables ───► horarios por estación (carga diferida)
                                 └─ 8. validate+emit ► public/data/<versión>/… + informe
```

| Paso                | Qué hace                                                                                                                                                                                                    | Decisiones ya tomadas por el análisis                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `ingest-gtfs`    | Lee el ZIP (UTF-8), comprueba archivos y referencias cruzadas, agrupa las 153 rutas en 10 líneas por `route_short_name`, obtiene los 108 patrones y expande el calendario                                   | Servicio solo desde `calendar_dates.txt`; `calendar.txt` se ignora salvo para el informe. Sentido = orden de las paradas sobre el trazado (no hay `direction_id`). Tipo metro/tranvía por mayoría de viajes de la línea. Color desde `config/line-colors.json`, no desde `route_color` |
| 2. `extract-osm`    | Del extracto Geofabrik filtra las relaciones `network=Metrovalencia`, sus vías y paradas, y las vías `railway=subway\|light_rail\|tram\|rail` cercanas que las unen                                         | Fecha del extracto y MD5 en el manifiesto; sin Overpass                                                                                                                                                                                                                                |
| 3. `build-graph`    | Grafo no dirigido sobre los nodos OSM compartidos entre vías; peso = longitud; las vías de las relaciones de una línea pesan menos para esa línea                                                           | Las 26 relaciones son continuas: el grafo de cada línea debería ser conexo (se verifica)                                                                                                                                                                                               |
| 4. `snap-stations`  | Proyecta cada estación del GTFS sobre las vías de sus líneas. Usa la parada OSM de la misma línea solo como comprobación                                                                                    | 135 de 143 a ≤ 150 m. Los 8 casos lejanos y los 4 nombres distintos van a `config/station-overrides.json`, cada uno con su motivo y la evidencia; sin entradas sin justificar                                                                                                          |
| 5. `route-patterns` | Para cada par de estaciones consecutivas de cada patrón, camino mínimo en el grafo con preferencia por las vías de su línea                                                                                 | Cubre los recorridos por la vía de otra línea (L5/L7 a Machado, L8 a La Cadena, L1 a Torrent Avinguda)                                                                                                                                                                                 |
| 6. `corridors`      | Une los caminos en tramos máximos con el mismo conjunto de líneas; asigna un orden de carriles estable por tramo (sin cruces innecesarios entre tramos contiguos) y calcula el desplazamiento de cada línea | Tramos compartidos medidos en OSM (p. ej. L1+L2+L7 18,4 km; L3+L5+L9 18,0 km)                                                                                                                                                                                                          |
| 7. `timetables`     | Un archivo por estación con las salidas por línea, destino y servicio; horas en segundos desde el inicio del día de servicio (admite > 24 h)                                                                | Servicio nocturno hasta 27:31                                                                                                                                                                                                                                                          |
| 8. `validate+emit`  | Comprobaciones, simplificación de geometría y escritura en una ruta versionada por hash                                                                                                                     | Ver «Comprobaciones»                                                                                                                                                                                                                                                                   |

### Tramos sin geometría fiable

Si un par de estaciones consecutivas no tiene camino en el grafo, o el camino mide más de 1,5 veces la distancia en línea recta, el tramo **no se dibuja como vía**. Queda marcado en el informe y la aplicación lo trata como _trazado no disponible_. Opciones para la interfaz, a decidir: no dibujarlo, o dibujar un conector esquemático discontinuo identificado en la leyenda como «trazado aproximado».

### Comprobaciones (el canal falla si no se cumplen)

- Las 143 estaciones, las 10 líneas y los 108 patrones del GTFS están en la salida, sin pérdidas.
- Cada estación queda a ≤ 60 m de las vías de todas sus líneas, salvo las excepciones justificadas en `station-overrides.json`.
- Cada tramo de patrón tiene geometría o está marcado explícitamente como no disponible.
- La longitud de cada patrón queda dentro de ±10 % de la suma de distancias entre estaciones × un factor de sinuosidad razonable; las desviaciones se listan.
- Las fechas de servicio cubren exactamente la vigencia del feed; un día sin servicio es un error.
- Pruebas unitarias de cada paso con un mini-GTFS y un mini-grafo de ejemplo (en `tests/unit/data/`, claramente marcados como datos de prueba).

### Salida (contrato con `src/`)

| Archivo (`public/data/<versión>/`) | Contenido                                                                      | Licencia | Tamaño estimado (a medir) |
| ---------------------------------- | ------------------------------------------------------------------------------ | -------- | ------------------------- |
| `manifest.json`                    | Versión, SHA-256 del GTFS, vigencia, fecha OSM, atribuciones                   | —        | < 2 kB                    |
| `network.json`                     | Líneas, patrones, estaciones (coordenada GTFS), relaciones línea-estación      | MITRAMS  | ~30 kB                    |
| `tracks.geojson`                   | Corredores con geometría, líneas por corredor, orden de carriles, túnel/puente | ODbL     | 100–250 kB sin comprimir  |
| `calendar.json`                    | Servicio activo por fecha                                                      | MITRAMS  | ~5 kB                     |
| `timetables/<estación>.json`       | Salidas de una estación, bajo demanda                                          | MITRAMS  | 10–60 kB cada uno         |

**Cambios al modelo de [ARCHITECTURE.md §6](ARCHITECTURE.md#6-modelos-de-datos):**

- `Line.color` sale de la tabla canónica y `textColor` se calcula por contraste.
- `Pattern.directionId` es derivado.
- `Pattern.shapeId` desaparece y se sustituye por `segments`, los tramos de corredor recorridos.
- `Station.wheelchair` es siempre `'unknown'` mientras no haya fuente oficial.
- `Station.transfers` solo contiene la propia estación.
- Se añade `geometryStatus: 'osm' | 'unavailable'` por tramo.

### Herramientas y dependencias (a justificar al implementar)

- Lectura del ZIP: `fflate` (desarrollo, ya prevista en ARCHITECTURE). El parser CSV propio es suficiente porque el feed no usa comillas; si un feed futuro las usa, el canal falla y se añade `csv-parse`.
- Lectura del PBF: `osmium` vía Docker (sin dependencia npm) o un lector PBF en Node como dependencia de desarrollo. Decisión del autor.
- Grafo y camino mínimo: implementación propia (Dijkstra sobre unos pocos miles de nodos).
- Simplificación: Douglas-Peucker propio con tolerancia validada visualmente a zoom 16.

---

## Fase 2.2 — Representación cartográfica de líneas y estaciones

Capas de MapLibre dentro de `MapEngine`, sin componentes Vue por elemento y sin marcadores DOM:

| Elemento                           | Implementación                                                                                                                                                                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Líneas con su color oficial**    | Capa `line` sobre `tracks.geojson`, una feature por (corredor × línea)                                                                                                                                                                              |
| **Tramos compartidos en paralelo** | `line-offset` = índice de carril × separación, interpolado por zoom; orden de carriles precalculado en 2.1 para que no se crucen                                                                                                                    |
| **Visibilidad sobre la ciudad 3D** | Las líneas van en una capa posterior a los edificios para no quedar ocultas; contorno (`casing`) claro u oscuro según el tema; grosor creciente con el zoom. Se evaluará con capturas si conviene bajar la opacidad de los edificios junto a la red |
| **Túneles**                        | Mismo color con el contorno discontinuo o atenuado, según `tunnel` de OSM, para distinguir subterráneo y superficie sin perder continuidad                                                                                                          |
| **Nodos circulares**               | Capa `circle`: relleno de papel y borde del color de la línea; en tramos compartidos, un nodo por carril                                                                                                                                            |
| **Cápsulas de correspondencia**    | Estaciones con varias líneas: «píldora» que une los nodos de los carriles, orientada perpendicularmente al corredor (geometría precalculada en 2.1); borde de tinta                                                                                 |
| **Ramificaciones**                 | Los nudos de bifurcación (Empalme, Àngel Guimerà, Benimaclet, À Punt, Torrent, Jesús…) muestran la separación de carriles; los ramales de baja frecuencia (recorridos por la vía de otra línea) con trazo más fino                                  |
| **Etiquetas por zoom**             | Capa `symbol` con prioridad: terminales e intercambiadores primero, luego el resto según el zoom; colisión nativa de MapLibre; Barlow mediante glifos propios si se aprueba generarlos, si no la fuente actual                                      |
| **Atenuación**                     | `feature-state` de selección: las líneas no seleccionadas bajan de opacidad sin regenerar geometría                                                                                                                                                 |

Tema oscuro: los mismos colores oficiales, con el contorno y el relleno de los nodos adaptados al fondo grafito. El contraste se verifica en ambos temas.

## Fase 2.3 — Interacción, selección, filtros y cámara

- **Selección de línea:** desde el panel o con un clic en el mapa. La línea se resalta, el resto se atenúa y la cámara encuadra la línea con `fitBounds` teniendo en cuenta el espacio de los paneles. La duración se adapta a la distancia; sin animación si el sistema pide movimiento reducido.
- **Selección de estación:** desde el mapa o el buscador (que pasa a tener datos reales). Muestra la ficha básica: líneas, destinos y próximas salidas programadas (Fase 3 completa los horarios).
- **Filtros metro/tranvía/todo:** los controles ya existentes, ahora operativos. Filtran con expresiones de capa, sin recargar datos.
- **Estado en la URL:** `?linea=3`, `?estacion=xativa`, para poder compartir enlaces. El botón atrás deshace la selección.
- **Teclado y lector de pantalla:** las líneas son una lista navegable. Las selecciones se anuncian en una región `aria-live`. El mapa no es la única vía de acceso a la información.

## Fase 2.4 — Diagramas inspirados en Git Graph

Diagrama esquemático por línea en el panel (SVG en Vue, no en el mapa):

- **Estaciones como «commits»:** un nodo circular por estación, en vertical y en el orden del trazado.
- **Ramales como «ramas»:** cuando la línea se divide (L1 hacia Castelló, Picassent o Torrent; L4 hacia Mas del Rosari, Vicent Andrés Estellés o Terramelar), cada ramal ocupa su propio carril y se une con curvas suaves, como las ramas de Git Graph.
- **Tramos compartidos:** carriles paralelos con los colores de las otras líneas, más tenues.
- **Intercambiadores:** cápsula con las placas de las líneas de correspondencia.
- **Viajes parciales:** marca de «fin de servicio parcial» en las estaciones donde terminan muchos viajes (p. ej. Paterna en L2).

La disposición se calcula a partir del grafo de patrones de 2.1: el troncal más frecuente forma el eje y los ramales ocupan carriles laterales. Es determinista y se prueba con capturas de referencia.

## Fase 2.5 — Auditoría

- **Diseño:** detector de Impeccable, revisión final con el contrato de dirección y referencias de Taste, capturas en claro y oscuro, en 2D y 3D, a 320–1920 px.
- **Rendimiento:** fotogramas con la red cargada (en reposo, rotación 3D, CPU ×6), tamaño de los datos, tiempo hasta la red visible y memoria. Se actualiza docs/performance.md.
- **Accesibilidad:** contraste de los colores de línea sobre ambos fondos y de los textos sobre las placas, navegación por teclado y anuncios del lector de pantalla.
- **Calidad de datos:** el informe del canal sin errores, los casos de `station-overrides.json` revisados uno a uno y una comparación visual de las 10 líneas con el plano oficial.
- **Licencias:** «Powered by MITRAMS» enlazado a transportes.gob.es, «© colaboradores de OpenStreetMap» y ODbL en `tracks.geojson`. SOURCES.md actualizado.

---

## Decisiones del autor (aprobadas el 16/12/2026)

1. **Colores:** paleta contrastada del GTFS (`FEC601`, `E60096`, `DD052C`, `014A99`, `008F71`, `8884BF`, `F28D01`, `82CEE6`, `B8804F`, `B7DD79`), centralizada en `data/manual/lines.json`. `route_color` no es fuente de verdad. En la 2.2 los contornos y el contraste se adaptan a cada tema sin cambiar la identidad cromática.
2. **Extracción OSM:** extracto de Geofabrik procesado con Osmium. Implementado con **pyosmium** (enlace oficial de libosmium) en un entorno Python local. Docker estaba instalado pero sin motor en marcha, y `osmium-tool` no estaba disponible; pyosmium no necesita ninguno de los dos. Docker no es requisito de nada.
3. **Tramos sin geometría fiable:** conector aproximado identificado en los datos (`quality: "approximate"`) y, en la 2.2, línea discontinua con explicación. En este GTFS no ha hecho falta ninguno.
4. **Recorridos por la vía de otra línea:** solo al seleccionar la línea, con trazo más fino e identificación de la variante. Los datos permiten filtrar por línea, destino, variante, sentido y servicio.
5. **Transbordos a pie:** no se incluyen por proximidad. Se distinguen las estaciones compartidas de los intercambiadores según el GTFS.
6. **Atribución:** «Powered by MITRAMS» con su enlace en la atribución del mapa (Fase 2.2), manteniendo OpenStreetMap y OpenFreeMap, más el aviso ODbL de la geometría derivada.

### Cambios respecto al boceto de la 2.1

| Boceto                                         | Implementado                                                                                              | Motivo                                                                                                      |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Salida en `public/data/<versión>/`             | `data/build/web/<versión>/`, fuera de Git                                                                 | No tocar la aplicación ni el despliegue hasta la 2.2; la atribución ODbL debe llegar a la vez que los datos |
| `network.json` + `tracks.geojson` por corredor | `service/*` (GTFS) + `geometry/*` (ODbL): tramos por vía, recorridos por variante, posiciones de estación | Tramos con id estable reutilizados por las 108 variantes; el carril de cada corredor se calcula en la 2.2   |
| Camino más corto entre estaciones consecutivas | Un recorrido continuo por variante (Dijkstra por capas con continuidad de marcha)                         | Evita invertir la marcha en las estaciones y cambios de vía imposibles                                      |
| Horarios por estación                          | Aplazados a la Fase 3                                                                                     | Las variantes ya llevan viajes por servicio y tiempos entre paradas                                         |
| Infraestructura futura desde OSM               | No se publica                                                                                             | El extracto casi solo tiene obras de Adif; la red futura requiere fuentes oficiales                         |
