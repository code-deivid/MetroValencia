# Licencias de los datos de la red ferroviaria

Este análisis no es asesoramiento jurídico. Aplica los textos de las licencias y las guías de la OpenStreetMap Foundation (OSMF) a lo que hace este proyecto. Revísalo antes de desplegar y cada vez que cambie el canal de datos.

## 1. Las licencias en juego

| Fuente                        | Licencia                               | Obligaciones principales                                                                                                                                                                                                                                                    |
| ----------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GTFS de FGV (NAP)             | Licencia de datos abiertos del MITRAMS | Citar al MITRAMS indicando que los datos están procesados; «Powered by MITRAMS» con enlace a https://www.transportes.gob.es; no desnaturalizar; conservar la fecha de actualización; no sugerir patrocinio. Las obras derivadas con valor añadido pueden usar otra licencia |
| OpenStreetMap (vía Geofabrik) | ODbL 1.0                               | Ver §2                                                                                                                                                                                                                                                                      |
| Ortofotos PNOA (IGN)          | CC BY 4.0 (scne.es)                    | Solo se consultaron para revisar 8 estaciones; no se redistribuyen. Se citan en `data/manual/stations.json` y en SOURCES.md                                                                                                                                                 |
| Wikidata                      | CC0                                    | Solo como prueba en las revisiones                                                                                                                                                                                                                                          |
| Geoportal de València         | CC BY 4.0                              | Descargado para comparar; no entra en ningún archivo generado (sus coordenadas son idénticas a las del GTFS)                                                                                                                                                                |
| metrovalencia.es              | Sin licencia de reutilización          | Solo se consultaron direcciones como prueba; no se copia ningún contenido                                                                                                                                                                                                   |

## 2. ODbL: qué exige

- **Base de datos derivada** (§4.4): toda base de datos derivada de OSM que se use públicamente debe ofrecerse bajo la ODbL. Hace falta poner a disposición de quien la recibe la base de datos completa o el método para reproducirla (§4.6).
- **Obra producida** (§4.3): una imagen o un mapa dibujado a partir de los datos (lo que verá el usuario) no tiene que ir bajo ODbL. Sí debe llevar un aviso de que contiene datos de OSM disponibles bajo la ODbL. La OSMF pide «© OpenStreetMap contributors» con enlace a https://www.openstreetmap.org/copyright.
- **Base de datos colectiva** (§4.5): juntar datos de OSM con datos independientes no obliga a licenciar el conjunto bajo ODbL, pero la parte procedente de OSM sigue bajo ODbL. Según la [guía de la OSMF](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline), los datos se consideran independientes si cada tipo de dato es **enteramente OSM o enteramente ajeno**. Pueden referenciarse por una clave de unión y no hace falta separarlos físicamente. En cambio, completar un conjunto propio con datos de OSM, por ejemplo eliminando duplicados, queda fuera de la guía y puede activar el «compartir igual».
- **Medidas técnicas** (§4.7): si se impide copiar los datos, hay que ofrecer también una copia sin restricciones.
- **Extracto sustancial:** el proyecto usa miles de vías y nodos, así que es un uso sustancial; no se puede alegar lo contrario.

## 3. Aplicación a cada archivo

| Archivo                              | Qué contiene                                                                                               | ¿Derivado de OSM?                                                                                                                                                                                                                | Licencia aplicada   |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `data/interim/osm-rail.json`         | Extracto filtrado de OSM                                                                                   | Sí (extracto)                                                                                                                                                                                                                    | ODbL; no se publica |
| Grafo de infraestructura             | Construido en memoria a partir del extracto                                                                | Sí                                                                                                                                                                                                                               | ODbL; no se publica |
| `geometry/segments.geojson`          | Geometría de las vías, ids de vías OSM                                                                     | Sí                                                                                                                                                                                                                               | **ODbL**            |
| `geometry/station-positions.json`    | Posición de cada estación sobre la vía                                                                     | Sí: posiciones de OSM asociadas a estaciones GTFS (emparejamiento)                                                                                                                                                               | **ODbL**            |
| `geometry/variant-paths.json`        | Variante GTFS → tramos OSM                                                                                 | **Sí.** No es una simple referencia: qué tramos recorre cada variante se calcula sobre la infraestructura de OSM                                                                                                                 | **ODbL**            |
| `service/*.json`, `timetable/*.json` | Horarios por estación, líneas, estaciones (coordenada GTFS original), variantes, calendario, clasificación | No. Se calcula solo con el GTFS y `data/manual/lines.json`; la clasificación de estaciones usa vecinas del GTFS, no OSM. Se relaciona con los archivos ODbL solo por clave (ids de estación y variante): base de datos colectiva | MITRAMS             |
| `data/manual/stations.json`          | 8 revisiones con ids de nodos OSM y descripción de las pruebas                                             | Contiene datos de OSM (ids y coordenadas citadas)                                                                                                                                                                                | Se trata como ODbL  |
| `data/baseline/network.json`         | Ids, recuentos y longitudes de las variantes                                                               | Longitudes calculadas sobre OSM                                                                                                                                                                                                  | Se trata como ODbL  |
| `manifest.json`                      | Fuentes, fechas, atribuciones y hashes                                                                     | Metadatos                                                                                                                                                                                                                        | —                   |

Conclusiones:

1. **Separar los archivos no resuelve por sí solo las obligaciones.** La propia guía dice que la separación física no es el criterio: lo que importa es de qué se ha calculado cada dato. Por eso `variant-paths.json` y `station-positions.json` están bajo ODbL aunque relacionen datos del GTFS. A la inversa, los archivos `service/*` quedan fuera de la ODbL porque **ningún valor suyo procede de OSM**, no porque estén en otro archivo. `scripts/network/service.ts` no recibe datos de OSM, y la validación comprueba la licencia declarada de cada archivo en el manifiesto.
2. **Ids del GTFS dentro de archivos ODbL.** Los archivos de geometría incluyen ids de estación y de variante, que derivan de `stop_id` y de la secuencia de paradas, como claves de unión. La licencia del MITRAMS permite que las obras derivadas con valor añadido usen otra licencia. Se mantiene la cita al MITRAMS en el manifiesto y en la interfaz.
3. **El mapa que verá el usuario es una obra producida**, a partir de una base de datos derivada (ODbL) y de datos del MITRAMS. Necesita el aviso de OSM y, por §4.6, ofrecer la base de datos derivada o el método.

## 4. Cómo se cumple

**Ya hecho (Fase 2.1):**

- Datos originales, transformaciones y archivos generados separados (`data/raw`, `data/interim`, `data/build`).
- `manifest.json` declara la fuente, la fecha de los datos, la atribución y la licencia de cada archivo. Incluye la fecha de actualización del GTFS en el NAP, porque la licencia del MITRAMS exige conservarla.
- El método completo (scripts y registros manuales) está en el repositorio. Cumple §4.6(b) si el repositorio se publica; si no, hay que servir los archivos `geometry/*` completos, que es lo previsto.

**Hecho en la Fase 2.2:**

- Atribución visible junto al mapa en cuanto se carga la red: «Powered by MITRAMS», enlazado a https://www.transportes.gob.es; «© OpenStreetMap (ODbL)», enlazado a https://www.openstreetmap.org/copyright; y las de OpenFreeMap y OpenMapTiles, que ya estaban.
- En «Acerca de»: fecha de actualización del GTFS en el NAP y aviso de que son datos procesados; fecha de los datos OSM de las vías; sección ODbL que explica que vías y posiciones de estación son una base de datos derivada de OSM y enlaza cada archivo `geometry/*` de la versión cargada y su `manifest.json`.
- `npm run data:publish` copia todos los archivos del manifiesto a `public/data/<versión>/`: el propio despliegue los sirve sin restricciones técnicas.
- La interfaz sigue diciendo «Proyecto no oficial» y no usa marcas de FGV, del MITRAMS ni de la OSMF.

## 5. Referencias

- [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- [OSMF: Collective Database Guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline)
- [OSMF: Produced Work Guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline)
- [Atribución de OpenStreetMap](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
- [Licencia de datos del NAP (MITRAMS)](https://nap.transportes.gob.es/licencia-datos)
- [PNOA, condiciones de uso (CC BY 4.0)](https://www.scne.es/)

## Fichas de estación (18/12/2026)

| Dato                                                                          | Licencia                                                                                                                                                | Atribución                                                                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Fotografías (108)                                                             | La de cada archivo en Wikimedia Commons: CC BY-SA 2.0–4.0, CC BY 2.0–4.0, CC0 o dominio público. Las copias WebP redimensionadas mantienen esa licencia | Bajo la foto, en la ficha: autoría y licencia enlazadas. Registro completo en `data/manual/station-photos.json` |
| Municipio, distrito, barrio, situación subterránea y parte de las direcciones | ODbL 1.0 (OpenStreetMap)                                                                                                                                | «© colaboradores de OpenStreetMap», ya presente en «Fuentes y licencias»                                        |
| Elementos de Wikidata y parte de las direcciones                              | CC0                                                                                                                                                     | No exigida; se enlaza la fuente junto a la dirección                                                            |
| Zona tarifaria                                                                | GTFS de FGV (NAP)                                                                                                                                       | La del GTFS                                                                                                     |
| Descripciones                                                                 | Texto propio del proyecto                                                                                                                               | —                                                                                                               |
