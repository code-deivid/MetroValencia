# Red ferroviaria normalizada (Fase 2.1)

Proceso reproducible que convierte el GTFS oficial y la infraestructura de OpenStreetMap en los archivos que consumirá la aplicación. Todo el trabajo pesado ocurre fuera del navegador; la aplicación solo cargará los archivos de `data/build/web/<versión>/`.

Resultados de la construcción `gb72fdd7b-o20261215` (GTFS del 14/12/2026, datos OSM del 15/12/2026 21:21 UTC).

## 1. Estructura de datos

| Carpeta                  | Contenido                                                                     | Git            |
| ------------------------ | ----------------------------------------------------------------------------- | -------------- |
| `data/raw/`              | Originales sin modificar (GTFS, PBF de Geofabrik, capa del Geoportal)         | No (licencias) |
| `data/raw/*/SOURCE.json` | Procedencia de cada descarga: URL, fecha, tamaño, MD5/SHA-256                 | No             |
| `data/interim/`          | Transformaciones intermedias (`osm-rail.json`)                                | No             |
| `data/build/web/`        | Archivos generados para la aplicación, por versión                            | No             |
| `data/reports/`          | Informes de análisis y de construcción                                        | No             |
| `data/manual/`           | Decisiones humanas revisables: colores, revisiones de estaciones, procedencia | **Sí**         |
| `data/baseline/`         | Línea base para detectar regresiones (solo ids, recuentos y longitudes)       | **Sí**         |

Los datos originales nunca se sobrescriben: las correcciones viven en `data/manual/` y se aplican al construir.

## 2. Herramientas

| Herramienta                    | Uso                                         | Motivo                                                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **pyosmium 4.4.0** (libosmium) | Lectura del PBF y extracción                | Se comprobó el equipo: Docker Desktop instalado pero sin motor en marcha; `osmium-tool` no instalado; Python 3.14 disponible y pyosmium publica rueda para Windows. Es el enlace oficial de Osmium y no necesita Docker ni compilar nada. |
| Python `venv` (`.venv-data/`)  | Entorno aislado solo para datos             | `npm run data:setup` lo crea e instala `scripts/osm/requirements.txt` (versión fijada).                                                                                                                                                   |
| Node 24 (TypeScript nativo)    | GTFS, grafo, variantes, salidas, validación | Sin dependencias nuevas: lector ZIP, CSV, Dijkstra y simplificación propios y cubiertos por pruebas.                                                                                                                                      |

La aplicación web no necesita Python ni Docker. No se añadió ninguna dependencia de npm.

## 3. Procedimiento

```sh
npm run data:setup          # una vez: crea .venv-data con pyosmium
# GTFS: el autor lo descarga del NAP (requiere sesión) en data/raw/gtfs/metrovalencia.zip
#       y registra su SHA-256 y fecha en data/manual/sources.json
npm run data:update         # = descarga OSM + extracción + construcción + validación
```

Por pasos:

| Comando                     | Qué hace                                                                                           | Tiempo medido  |
| --------------------------- | -------------------------------------------------------------------------------------------------- | -------------- |
| `npm run data:osm:download` | Descarga `valencia-latest.osm.pbf` de Geofabrik, verifica su MD5 publicado y escribe `SOURCE.json` | 259 s (142 MB) |
| `npm run data:osm:extract`  | Extrae relaciones, vías de ancho métrico con sus nodos y paradas a `data/interim/osm-rail.json`    | 44 s           |
| `npm run data:build`        | GTFS + OSM + registros manuales → `data/build/web/<versión>/` e informe                            | 0,9 s          |
| `npm run data:validate`     | Comprobaciones de integridad y comparación con la línea base; código de salida 1 si hay errores    | 0,5 s          |

Para usar un PBF ya descargado: `node scripts/osm/download.ts --file <ruta.pbf>`.

Al actualizar los datos, `data:validate` falla si cambia el conjunto de variantes, si una variante cambia de longitud más de un 2 %, si aparece un conector aproximado o si cambia la asociación de una estación. Tras revisar el cambio: `node scripts/network/validate.ts --update-baseline`.

## 4. Extracción OSM

`scripts/osm/extract.py` conserva la topología: cada vía se guarda con la lista completa de sus nodos (id y coordenadas), de modo que dos vías solo se conectan si comparten un nodo OSM. No se simplifica ni se «suelda» nada.

- **Relaciones:** 26 relaciones de ruta y 10 `route_master` de `network=Metrovalencia` (552 vías miembro, ninguna ausente; la construcción falla si faltara alguna).
- **Vías:** 2.412 vías ferroviarias en el área metropolitana (todos los anchos, incluidas agujas y apartaderos), más 253 vías en construcción o proyectadas.
- **Pasillos peatonales:** solo las vías que cita `data/manual/transfers.json` (dos).
- **Paradas:** 3.725 nodos de parada y estación (incluidas paradas de autobús, que no se usan).

## 5. Grafo de infraestructura

- **Vías incluidas:** las de las relaciones de Metrovalencia y cualquier vía de ancho métrico (1000 mm). Se excluyen las de ancho ibérico o estándar (Adif, Renfe), que son infraestructura incompatible, y las playas de vías (`service=yard`).
- **Tamaño:** 709 vías, 7.943 nodos y 16.130 aristas dirigidas, en 15 componentes conexas (la mayor, de 4.783 nodos; las demás son cocheras y ramales aislados).
- **Continuidad de marcha:** el enrutado trabaja sobre aristas dirigidas. En ningún nodo se permite invertir la marcha ni girar más de 60° (un desvío real ronda 5–15°). Así no hay cambios de vía imposibles ni atajos por una aguja tomada a contramano.

## 6. Estaciones GTFS ↔ OSM

El ancla de cada estación es siempre un nodo de parada (`stop_position`) de una relación de Metrovalencia, situado sobre la vía. **Nunca se asocia una estación a la vía más cercana.** Criterios, por orden:

1. **Nombre**, con normalización de tildes, artículos y abreviaturas (`Pl.` → Plaça, `Av.` → Avinguda, `Ll.` → Lloma) y alias registrados (`Vicente Zaragozá` ⇄ `Vicent Zaragozà`).
2. **Red y línea:** solo paradas de relaciones de Metrovalencia.
3. **Orden:** si el nombre no coincide, se acepta la única parada de la relación situada entre las dos estaciones vecinas ya asociadas (no hizo falta en este GTFS).
4. **Distancia, solo como control:** si la coordenada GTFS queda a más de 150 m de las paradas OSM, la estación queda «pendiente de revisión» y la validación falla hasta que una revisión manual la confirme.

**Resultado: 143 de 143 estaciones asociadas.** 135 de forma automática (142 por nombre y 1 por alias) y 8 revisadas a mano. La revisión manual solo sigue vigente mientras los nodos OSM sean los mismos: si cambian, la estación vuelve a quedar pendiente.

### Los ocho casos revisados

Pruebas detalladas en `data/manual/stations.json`. La web de Metrovalencia y el Geoportal repiten la coordenada del GTFS (es la misma base de datos de FGV), así que no sirven como confirmación independiente. Por eso se usaron las ortofotos PNOA del IGN, la dirección postal oficial, Wikidata y la prensa.

| Estación          | Distancia GTFS–OSM | Hallazgo                                                                                                             | Decisión |
| ----------------- | -----------------: | -------------------------------------------------------------------------------------------------------------------- | -------- |
| Col·legi El Vedat |            1.299 m | La ortofoto muestra andenes y doble vía en la posición OSM; en la del GTFS, vía única entre campos                   | OSM      |
| Espioca           |              539 m | Andén junto a la vía en la posición OSM; la del GTFS está en un campo a 75 m de la vía                               | OSM      |
| Castelló          |              431 m | Terminal con haz de vías y edificio en la posición OSM, junto a la calle de la dirección oficial (Gaspar Valentí)    | OSM      |
| La Vallesa        |              301 m | FGV trasladó el apeadero hacia Paterna con un tramo de doble vía; el GTFS conserva la ubicación antigua              | OSM      |
| Font del Barranc  |              189 m | Andenes en la posición OSM, junto a la calle de la dirección oficial; la del GTFS está en un solar a 190 m de la vía | OSM      |
| Florista          |              171 m | Andenes del tranvía en la posición OSM; la del GTFS está sobre la vía, sin andén                                     | OSM      |
| Torrent           |              164 m | Andenes de OSM junto a «C/ Sant Nicolau 1» (dirección oficial); el GTFS queda frente a los números 11–15             | OSM      |
| València Sud      |              153 m | Las dos posiciones están dentro del recinto de andenes; diferencia de posición dentro de la estación                 | OSM      |

La coordenada original del GTFS se conserva intacta en `service/stations.json`. La posición sobre la vía está en `geometry/station-positions.json`.

## 7. Variantes de recorrido

Una variante es una secuencia de paradas distinta dentro de una línea (no un `route_id`). El GTFS tiene 153 `route_id` y **108 variantes**.

**Identificador estable:** `L<línea>-<origen>-<destino>-<hash>`, donde el hash es el SHA-1 de la secuencia, por ejemplo `L2-54-107-725657`. Se mantiene entre actualizaciones mientras la secuencia no cambie.

**Sentido:** el GTFS no publica `direction_id`. Cada línea tiene un eje en `data/manual/lines.json`: el sentido 0 va de la primera estación a la segunda. El sentido de cada variante se deduce del orden de sus estaciones sobre el recorrido de referencia.

**Papel:**

| Papel         | Variantes | Criterio                                                                                                                                                    | Vista general                    |
| ------------- | --------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `full`        |        22 | Recorrido completo de la línea; no está contenido en otro del mismo sentido (incluye ramales)                                                               | Sí                               |
| `partial`     |        73 | Tramo continuo de un recorrido completo (servicios parciales)                                                                                               | No (misma vía)                   |
| `skip-stop`   |         2 | Subsecuencia que omite paradas (L2 sin Font del Barranc)                                                                                                    | No                               |
| `cross-track` |        11 | Pasa por estaciones que no son de la línea (menos del 10 % de sus viajes): L5 y L7 hasta Machado, L8 hasta La Cadena o Dr. Lluch, L1 hasta Torrent Avinguda | No, solo al seleccionar la línea |

Cada variante incluye los datos para los filtros futuros: línea, origen, destino, rótulos, sentido, papel, viajes por servicio (`tripsByService`), primera y última salida, y la mediana del tiempo entre paradas.

### Resolución sobre la infraestructura

Para cada variante se busca **un único recorrido continuo** que pase por las anclas de todas sus estaciones en orden (Dijkstra por capas: el estado es «siguiente parada pendiente + arista de llegada»). No es un camino más corto entre pares de estaciones:

- **Orden de paradas y continuidad:** las capas obligan al orden y el estado de arista impide invertir la marcha, también al pasar por una estación.
- **Sentido de circulación:** se prefieren las vías de la relación OSM de la propia línea en el mismo sentido. Así cada sentido usa su vía en la doble vía.
- **Relaciones existentes y tipo de vía:** el coste multiplica la longitud por 1 (propia línea, mismo sentido), 1,25 (propia línea, sentido contrario), 1,5 (otra línea de la red), 2 (agujas), 2,5 (vía de ancho métrico sin relación) y 8 (otras vías de servicio).
- **Control:** si un tramo entre estaciones mide más de 2,5 veces la distancia en línea recta, se rechaza. Entonces se resuelve estación a estación, y donde no hay vía fiable se genera un **conector aproximado**, identificado como tal en los datos (`quality: "approximate"`). Nunca se presenta como vía real.

**Resultado: 108 de 108 variantes resueltas** con recorrido continuo y **ningún conector aproximado**.

| Calidad del tramo entre estaciones                                                                                                                                                                           | Tramos |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -----: |
| Vías de la propia línea                                                                                                                                                                                      |  1.739 |
| Vías de otra línea de la red (recorridos `cross-track`)                                                                                                                                                      |     28 |
| Incluye vía sin relación OSM: enlace en túnel de FGV (vías 323441819 y 323441820, 28 + 48 m, `ref=VT-011`) entre la vía de L5/L7 y la de L3/L9 junto a Alameda, usado por los recorridos L5/L7 hacia Machado |      3 |

**Verificación independiente con los horarios:** la velocidad comercial de cada tramo es la longitud por vía dividida entre el tiempo del GTFS. La mediana es 28 km/h, el percentil 1 es 11,6 km/h y el 99 es 67,5 km/h. Los dos valores más altos (102 y 91 km/h) son tramos de 1,5–1,7 km con horarios redondeados al minuto; su longitud por vía coincide con la distancia en línea recta. Ningún tramo muestra un rodeo. Las longitudes por línea coinciden con las de las relaciones OSM: L1 72,05 km frente a 72,2; L2 40,01 frente a 40,1; L3 24,56 frente a 24,7.

## 8. Tramos, corredores y tramos compartidos

Los recorridos se descomponen en **604 tramos** reutilizables. Cada geometría se guarda una sola vez y cada variante es una lista de referencias. Un tramo se corta en las bifurcaciones (88 nodos con tres o más tramos), en las anclas de estación, donde cambia el conjunto de variantes que lo usan y donde cambia el tipo (túnel, puente, metro o tranvía). El id (`T` + hash) depende solo de la secuencia de nodos OSM, así que se mantiene mientras la topología no cambie.

- **Vía (sumando las dos vías de la doble vía):** 240,4 km. De ellos, 59,8 km en túnel (55,2 de metro y 4,6 de tranvía) y 4,3 km en puente.
- **Corredores:** los tramos paralelos a menos de 15 m (las dos vías de una doble vía) comparten un id de corredor `C…`. Hay 381 corredores, una agrupación heurística pensada para la Fase 2.2.
- **Cobertura:** de 39,08 a 39,62 N y de −0,596 a −0,326 E.

**Tramos compartidos en la vista general** (km de línea, una sola vía):

| Líneas       |   km | Líneas      |   km |
| ------------ | ---: | ----------- | ---: |
| L1 + L2 + L7 | 9,21 | L5 + L7     | 2,91 |
| L3 + L5 + L9 | 9,02 | L2 + L7     | 1,50 |
| L1 + L2      | 4,99 | L6 + L8     | 0,94 |
| L4 + L6      | 4,99 | L3+L5+L7+L9 | 0,91 |
| L3 + L9      | 3,84 | L3 + L5     | 0,39 |

> Corrección: la tabla de [osm-geometria.md](osm-geometria.md) daba el doble (18,4 km para L1+L2+L7, etc.) porque sumaba las vías de las dos relaciones, una por sentido. Allí se ha aclarado que son km de vía.

## 9. Estaciones compartidas e intercambiadores

La clasificación usa solo el GTFS: las estaciones vecinas de cada línea en sus recorridos completos. **No se crean transbordos a pie por proximidad.** Los tres que existen vienen de un registro con fuentes oficiales: [conexiones-peatonales.md](conexiones-peatonales.md).

| Tipo           | Estaciones | Criterio                                                                                                                                                                                                 |
| -------------- | ---------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `single`       |         91 | Una línea                                                                                                                                                                                                |
| `branch-point` |          2 | Una línea cuyos recorridos se separan: À Punt (L4, ramales de Parc Científic y Lloma Llarga – Terramelar) y Canyamelar (L6, cada sentido sigue un lado del bucle: por Dr. Lluch o por Platja les Arenes) |
| `shared`       |         36 | Varias líneas con las mismas vecinas: circulan juntas por el mismo tramo                                                                                                                                 |
| `interchange`  |         14 | Las líneas se separan (`branch`), se cruzan (`crossing`) o alguna termina (`terminus`)                                                                                                                   |

Los 14 intercambiadores son Torrent, Jesús, Àngel Guimerà, Empalme, Alboraia Peris Aragó, Benimaclet, Alameda, Colón, Trinitat, Platja les Arenes, Dr. Lluch, Marítim, Grau – La Marina y Roses. Las líneas que solo pasan en recorridos `cross-track` figuran aparte (`occasionalLines`), sin contar como línea de la estación.

## 10. Archivos generados

`data/build/web/<versión>/`. La versión combina el hash del GTFS y la fecha de los datos OSM.

| Archivo                            | Contenido                                                                      | Licencia |    Tamaño |     gzip |
| ---------------------------------- | ------------------------------------------------------------------------------ | -------- | --------: | -------: |
| `service/lines.json`               | 10 líneas: color, color de texto con contraste, terminales, estaciones propias | MITRAMS  |   4,6 KiB |  1,5 KiB |
| `service/stations.json`            | 143 estaciones: nombre, zona, coordenada GTFS original, tipo, líneas           | MITRAMS  |  24,3 KiB |  4,5 KiB |
| `service/variants.json`            | 108 variantes con sentido, papel, viajes por servicio y tiempos                | MITRAMS  |  59,6 KiB |  6,9 KiB |
| `service/calendar.json`            | 8 servicios con sus fechas y su distribución por día de la semana              | MITRAMS  |   2,7 KiB |  0,7 KiB |
| `timetable/<estación>.json`        | 143 archivos con las salidas programadas ([horarios.md](horarios.md))          | MITRAMS  |   705 KiB |   80 KiB |
| `timetable/index.json`             | Tamaño y SHA-256 de esos 143 archivos                                          | MITRAMS  |  15,7 KiB |  5,9 KiB |
| `geometry/segments.geojson`        | 604 tramos (LineString) con líneas, calidad, túnel/puente, corredor y vías OSM | ODbL     | 261,3 KiB | 48,5 KiB |
| `geometry/variant-paths.json`      | Variante → lista de tramos con sentido (`-T…` = inverso)                       | ODbL     |  62,5 KiB |  6,3 KiB |
| `geometry/station-positions.json`  | Posición sobre la vía de cada estación, general y por línea                    | ODbL     |  17,9 KiB |  2,6 KiB |
| `geometry/render-lanes.geojson`    | Recorridos de dibujo por línea: carriles, vías vecinas y túneles por distancia | ODbL     |  66,1 KiB | 17,1 KiB |
| `service/transfers.json`           | 3 conexiones a pie oficiales: tiempos, distancia, fuentes y fechas             | Propio   |   3,7 KiB |  1,2 KiB |
| `geometry/transfers.geojson`       | Dibujo de cada conexión a pie, cartografiado o esquemático                     | ODbL     |   1,1 KiB |  0,4 KiB |
| `geometry/render-stations.geojson` | Un símbolo por estación: en qué recorrido y a qué distancia para cada línea    | ODbL     |  26,5 KiB |  3,1 KiB |
| `manifest.json`                    | Versión, fuentes, fechas, atribuciones, licencias y SHA-256 de cada archivo    | —        |   3,0 KiB |  1,3 KiB |

`service/lines.json` incluye desde la Fase 2.2 los destinos principales de cada línea (`destinations`): las cabeceras de sus variantes completas que no son parada intermedia de otra, por sentido y ordenadas por viajes.

El cliente solo descarga `manifest.json`, `service/lines.json`, `service/stations.json`, los dos archivos `render-*` y los dos `transfers`: unos 31 KiB con gzip.

Originales: GTFS 1,2 MB; PBF 142 MB; extracto intermedio 2,4 MB.

**Niveles de detalle:** no se justifican. La geometría completa son 48,5 KiB con gzip; simplificarla a 5 m solo la deja en 32 KiB, y MapLibre ya simplifica por nivel de zoom al teselar GeoJSON. Se aplica una simplificación de 0,5 m que conserva los extremos (continuidad) y la forma de las curvas, y coordenadas con 6 decimales (≈ 0,1 m).

**Infraestructura futura:** no se publica en la 2.1. De las 253 vías en construcción o proyectadas del extracto, casi todas son de Adif o del puerto: alta velocidad, bypass de mercancías, acceso al puerto de Sagunto. Solo 7 son de FGV, marcadas como tranvía «proposed». La red futura se tratará con fuentes oficiales en su fase. El modelo ya distingue la calidad de cada tramo: `osm` (vía verificada), `approximate` (conector aproximado) y, más adelante, `future`.

## 10 bis. Representación cartográfica (Fase 2.2)

`scripts/network/render.ts` prepara fuera del navegador todo lo que el mapa dibuja; el cliente no calcula geometría. Parte de las variantes completas (`role: full`) ya resueltas sobre la vía.

1. **Una vía por tramo.** En doble vía, cada sentido recorre una vía distinta. Para cada línea y par de estaciones se elige una sola: la que ya usa otra línea (en orden L1…L10) o, si no, la del sentido 0. Así una línea no se dibuja dos veces y las que comparten tronco comparten vía.
2. **Cadenas.** Los tramos se unen mientras el conjunto de líneas no cambia. Resultado: 58 cadenas, 28 de ellas compartidas.
3. **Orden de carriles.** En cada cadena compartida se busca la permutación con menos conflictos: para cada par de líneas se recorre la vía hasta donde se separan y se mira cuál gira a cada lado. Resultado: 0 conflictos. Sin separación (tronco hasta la cabecera), orden por número de línea.
4. **Recorridos continuos (`r2`, 17/12/2026).** Las cadenas de cada línea se encadenan de terminal a terminal eligiendo la continuación más recta. Cada ramal va aparte, con hasta 400 m de vía común a cada lado para que el carril entre ya colocado; `draw` dice qué parte se dibuja. Resultado: 12 recorridos (uno por línea, más un ramal en L4 y otro en L6).
5. **Carriles por distancia.** `lanes` es una lista `[desde, carril]` en metros desde el inicio. Los datos dicen dónde cambia el carril; la transición suave la hace el cliente.
6. **Vías vecinas.** `beside` describe los tramos en que otra vía corre a menos de 60 m y casi paralela (±35°), a cada lado por separado: distancia real a lo largo del tramo, carriles que hacen falta para no solaparse y hacia dónde apartarse. El cliente aplica solo lo que falta a cada zoom. Una línea puede ser vecina de sí misma (bucle de L4 en Pont de Fusta, unos 20 m entre ida y vuelta).
7. **Túneles.** Intervalos `[desde, hasta]` sobre el recorrido. No cortan la línea.
8. **Estaciones.** Un símbolo por estación con sus paradas agrupadas por vía: `{línea, recorrido, distancia}`. Cinco estaciones tienen dos grupos: Àngel Guimerà, Empalme, Benimaclet, Alameda y Marítim.

El formato anterior (piezas con desplazamiento constante, escalones de transición y nodos de «vista general» y «detalle») se retiró: cada junta entre piezas podía verse como una grieta. La versión de los datos lleva el sufijo `-r2` para que la caché inmutable no mezcle formatos.

**`r3` (17/12/2026)** añade los dos archivos `transfers`. Los tramos, recorridos, posiciones y archivos `render-*` son idénticos byte a byte a los de `r2`.

`checks.ts` comprueba además: longitud y tramo dibujado de cada recorrido; |carril| ≤ 2; vecinos e intervalos ordenados y dentro del recorrido; las diez líneas dibujadas; un símbolo por estación con todas sus líneas, sobre su recorrido y a distancia admisible de la estación.

`npm run data:publish` valida la última construcción y la copia, verificando el SHA-256 de cada archivo, a `public/data/<versión>/`, con `public/data/latest.json` apuntando a ella. Se publican todos los archivos del manifiesto, no solo los que usa el cliente: la ODbL (§4.6) exige ofrecer la base de datos derivada.

## 11. Validación y pruebas

`scripts/network/checks.ts` (lo usan `data:validate` y Vitest) comprueba:

- Colores válidos y contraste del texto de línea ≥ 3:1.
- Todas las estaciones asociadas: ninguna pendiente ni sin asociar.
- Ids de variante coherentes con su secuencia.
- Cada variante es continua, pasa a ≤ 75 m de cada estación y en orden. El peor caso es 54 m, en Àngel Guimerà, estación de cruce a dos niveles.
- Velocidad por tramo ≤ 110 km/h (aviso).
- Uso declarado de cada tramo igual al real.
- Licencia correcta de cada archivo.
- Conexiones a pie: estaciones existentes, fuentes, fechas, tiempos coherentes y extremos del dibujo en sus estaciones.
- Comparación con la línea base.

Se comprobó que detecta errores: al quitar un tramo y desordenar una variante salen 75 errores.

Pruebas en `tests/unit/data/` (110 en total en el proyecto tras la Fase 2.2, todas en verde):

| Archivo                  | Cubre                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `gtfs.spec.ts`           | ZIP, CSV, horas > 24:00, calendario, feed incompleto o mal formado                                          |
| `graph.spec.ts`          | Topología, filtro de anchos, prohibición de invertir la marcha, orden de paradas, aguja y vía paralela      |
| `segments.spec.ts`       | Tramos compartidos, ids estables, cortes en estaciones, conectores aproximados, corredores                  |
| `stations.spec.ts`       | Nombres y abreviaturas, asociación por nombre, alias y orden, revisión manual y su caducidad                |
| `service.spec.ts`        | Variantes, sentido, papeles, viajes y tiempos, compartidas, intercambiadores, bifurcación                   |
| `render.spec.ts`         | Recorridos continuos, una vía por tramo, orden de carriles por divergencia, túneles, vías vecinas, símbolos |
| `transfers.spec.ts`      | Conexiones a pie: tiempos oficiales y estimados, pasillo, exclusiones, errores del registro                 |
| `network-output.spec.ts` | La red real: integridad, paleta, 143 estaciones, 108 variantes, 8 revisiones, continuidad y línea base      |

`network-output.spec.ts` se omite si no hay construcción local, porque los datos originales no están en Git.

## 12. Limitaciones pendientes

- **Posición de estación en cruces a dos niveles:** la posición general es el centro de todas sus paradas (Àngel Guimerà queda a 54 m de cada línea). Para dibujar se usará la posición por línea (`byLine`).
- **Corredores:** la agrupación de vías paralelas es heurística. En la Fase 2.2 se resuelve para dibujar (§10 bis, paso 6) con umbrales fijos; un caso nuevo de vías paralelas fuera de esos umbrales podría solaparse.
- **Horarios por estación:** no se generan todavía. Las variantes ya llevan viajes por servicio y tiempos; las tablas por estación son trabajo de la Fase 3.
- **Etiquetas de tipo de día:** `calendar.json` da la distribución de fechas por día de la semana de cada servicio, pero sin nombres («laborable», etc.). Ponerlos requiere confirmar con el calendario oficial de FGV.
- **Accesibilidad, transbordos y tarifas:** no están en el GTFS (ver [gtfs-analisis.md](gtfs-analisis.md)).
- **Despliegue:** resuelto en la Fase 2.2 con `npm run data:publish` (§10 bis).
- **Ortofotos:** la fecha exacta de la imagen PNOA consultada no se registró. Si una obra reciente cambia una estación, conviene repetir la revisión.
