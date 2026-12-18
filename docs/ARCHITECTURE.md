# Arquitectura técnica — MetroVLC Explorer

> Propuesta de Fase 0 (16/12/2026). Pendiente de aprobación. Ningún código de producción escrito todavía.

## 1. Visión general

```
             ┌──────────────── FUERA DEL NAVEGADOR (Node 24, scripts/) ────────────────┐
 GTFS .zip ─▶│ extraer → validar → normalizar → derivar → particionar → escribir      │──▶ public/data/<versión>/
 Geoportal ─▶│ (estaciones, accesos)          (líneas, corredores, offsets, horarios) │     *.json / *.geojson
 Commons   ─▶│ fotos → WebP + manifiesto de licencias                                  │     img/stations/*.webp
             └─────────────────────────────────────────────────────────────────────────┘
                                             │  (estático, cacheable, inmutable)
                                             ▼
 ┌────────────────────────────── NAVEGADOR (Vue 3) ─────────────────────────────────────┐
 │ services/      repositorio de datos (fetch + caché) · proveedor de salidas            │
 │ domain/        lógica pura: calendario, próximas salidas, RAPTOR, interpolación       │
 │ map/           MapEngine (TS puro): instancia MapLibre, estilo, capas, cámara         │
 │ stores/        estado global mínimo (selección, filtros, preferencias)                │
 │ composables/   puentes Vue ↔ MapEngine / servicios                                    │
 │ components/    presentación                                                          │
 └──────────────────────────────────────────────────────────────────────────────────────┘
```

Principios:

1. **El GTFS nunca llega al navegador.** Se transforma en archivos pequeños, tipados y particionados en el momento de la importación.
2. **La lógica de dominio es TypeScript puro**, sin Vue ni MapLibre: se prueba con Vitest sin DOM.
3. **MapLibre vive fuera de la reactividad.** `MapEngine` es una clase TS que posee la instancia; Vue solo le envía órdenes («selecciona línea 3», «cambia a 3D») y escucha eventos tipados. La instancia se guarda con `markRaw`/`shallowRef` y se destruye (`map.remove()`, desuscripción de eventos, `AbortController`) en `onBeforeUnmount`.
4. **Datos versionados.** Cada importación escribe en `public/data/<hash>/` y un `manifest.json` raíz apunta a la versión vigente. Los componentes no conocen rutas de archivos.
5. **Proveedor de salidas intercambiable.** `DepartureProvider` con implementación `ScheduledDepartureProvider` (GTFS). Un futuro `RealtimeDepartureProvider` solo necesita implementar la misma interfaz y declarar `kind: 'realtime'`.

## 2. Estructura de carpetas

```
MetroValencia/
├─ PRODUCT.md · DESIGN.md · SOURCES.md · ROADMAP.md · README.md
├─ docs/
│  ├─ ARCHITECTURE.md            este documento
│  ├─ decisions/                 ADR breves (NNNN-titulo.md)
│  └─ performance.md             mediciones reales y sus condiciones
├─ data/
│  ├─ raw/                       ENTRADAS, fuera de git (.gitignore)
│  │  ├─ gtfs/                   el .zip del NAP que aporta el autor
│  │  └─ geoportal/              descargas CC BY 4.0
│  ├─ curated/                   ENTRADAS mantenidas a mano, en git
│  │  ├─ expansion/projects.json proyectos futuros con fuente por campo
│  │  ├─ expansion/geometry/     solo geometrías con fuente oficial o marcadas como aproximadas
│  │  ├─ lines.overrides.json    correcciones documentadas (nombres, orden de carriles)
│  │  └─ photos/manifest.json    fotos de Commons con autor y licencia
│  └─ schemas/                   JSON Schema de las salidas (validación en CI)
├─ scripts/
│  └─ import/
│     ├─ index.ts                orquestador: `npm run data:import`
│     ├─ gtfs/                   lectura, validación, normalización por archivo
│     ├─ derive/                 líneas, corredores, offsets, patrones, horarios por estación
│     ├─ geoportal/              cruce estaciones/accesos
│     ├─ photos/                 descarga Commons + WebP
│     └─ report.ts               informe de importación (conteos, avisos, archivos ausentes)
├─ public/
│  ├─ data/<versión>/            SALIDAS generadas (ver §6)
│  ├─ fonts/                     Barlow (woff2) y glifos PBF del mapa
│  └─ img/stations/              WebP derivados
├─ src/
│  ├─ main.ts · App.vue · router.ts
│  ├─ map/
│  │  ├─ MapEngine.ts            ciclo de vida de la instancia, API imperativa
│  │  ├─ style/                  estilo base (MapLibre Style Spec, TS)
│  │  ├─ rail/                   red ferroviaria: geometría suavizada, símbolos y capas WebGL
│  │  ├─ layers/                 network.ts, stations.ts, buildings.ts, expansion.ts, trains.ts, route.ts
│  │  ├─ camera.ts               encuadres, padding por paneles, reduced-motion
│  │  ├─ interaction.ts          hover, clic, teclado sobre features
│  │  └─ capabilities.ts         detección de bajo rendimiento / WebGL
│  ├─ domain/
│  │  ├─ time/                   día de servicio, horas >24:00, Europe/Madrid, DST
│  │  ├─ calendar/               servicios activos por fecha
│  │  ├─ departures/             próximas salidas, primer/último servicio
│  │  ├─ network/                grafo de estaciones, vecinos por línea y sentido
│  │  ├─ planner/                RAPTOR
│  │  ├─ simulation/             interpolación de posiciones sobre la geometría
│  │  └─ expansion/              escenarios por horizonte
│  ├─ services/
│  │  ├─ dataRepository.ts       carga perezosa + caché en memoria + Cache Storage
│  │  └─ departures/             DepartureProvider, ScheduledDepartureProvider
│  ├─ stores/                    selection.ts, filters.ts, preferences.ts (modo ligero, movimiento)
│  ├─ composables/               useMapEngine, useStation, useDepartures, useScreens, useJourneySummary, useMediaQuery
│  ├─ components/
│  │  ├─ shell/                  AppHeader, SearchBox, LocaleSwitch
│  │  ├─ network/                LinePanel, LineBadge, LineDiagram (Git Graph)
│  │  ├─ station/                StationSheet, DepartureBoard, StationPhoto
│  │  ├─ expansion/              HorizonSelector, ProjectSheet
│  │  ├─ planner/                PlannerForm, JourneyList, JourneyDiagram
│  │  ├─ mobile/                 MobileScreen, MobileToolbar, MobilePeek (pantallas del móvil)
│  │  └─ ui/                     SidePanel, SegmentedControl, IconButton
│  ├─ views/                     MapView, PlannerView, FutureView, AboutView (rutas perezosas)
│  ├─ i18n/                      index.ts + es.ts · ca-ES-valencia.ts · en.ts (tipados)
│  ├─ styles/                    tokens.scss, theme.scss, base.scss, mixins.scss
│  ├─ types/                     tipos de datos generados compartidos con scripts/
│  └─ utils/                     geo.ts, text.ts (búsqueda sin acentos), format.ts
├─ tests/
│  ├─ unit/                      espejo de src/domain y scripts/import
│  ├─ fixtures/gtfs-mini/        GTFS sintético pequeño SOLO para pruebas (marcado como ficticio)
│  └─ e2e/                       Playwright: flujos y capturas 320–1920 px
└─ vercel.json · vite.config.ts · tsconfig*.json · eslint.config.js · .prettierrc
```

Los tipos de `src/types/data.ts` los importan tanto los scripts como la aplicación: un único contrato entre importación e interfaz.

## 3. Dependencias

### Producción (6)

| Paquete              | Justificación                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `vue`                | Exigido                                                                                                             |
| `vue-router`         | Exigido; rutas perezosas y estado compartible por URL                                                               |
| `pinia`              | Exigido; limitado a selección, filtros y preferencias                                                               |
| `maplibre-gl`        | Motor cartográfico; se carga de forma diferida con la vista de mapa                                                 |
| `lucide-vue-next`    | Iconos con importación por icono (tree-shaking)                                                                     |
| `@fontsource/barlow` | Barlow autoalojada (sin peticiones a terceros ni rastreo); solo los 4 pesos usados, subconjunto por `unicode-range` |

Barlow Condensed (aprobada «donde esté justificado») se añadirá en la Fase 2 para las placas de número de línea, si las pruebas visuales lo justifican. En la Fase 1 no la usa ningún componente y no se instala.

**Deliberadamente sin dependencia:**

| Necesidad              | Solución propia                                                                        | Motivo                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| i18n                   | Módulo de ~60 líneas con claves tipadas, `Intl.PluralRules`, carga perezosa por idioma | 3 idiomas, sin ICU complejo; el tipado comprueba que los tres idiomas tienen todas las claves |
| Búsqueda de estaciones | Normalización sin acentos + puntuación por prefijo/palabra                             | 143 estaciones; Fuse.js no aporta nada a esta escala                                          |
| Fechas y zona horaria  | `Intl.DateTimeFormat` con `timeZone: 'Europe/Madrid'`                                  | Evita date-fns-tz/Luxon; se prueban los dos cambios de hora                                   |
| Pantallas del móvil    | Componentes propios (`components/mobile`) con `vue-router` para el historial             | Sin dependencias: una transición CSS y la URL bastan                                          |
| Geometría en cliente   | Utilidades propias (haversine, longitud acumulada, interpolación)                      | Solo se necesitan 4 funciones                                                                 |

### Desarrollo

| Paquete                                                                                                                                                           | Uso                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `vite`, `@vitejs/plugin-vue`                                                                                                                                      | Build                                                             |
| `typescript`, `vue-tsc`                                                                                                                                           | Tipado estricto                                                   |
| `sass-embedded`                                                                                                                                                   | SCSS                                                              |
| `vitest`, `@vue/test-utils`, `jsdom`                                                                                                                              | Pruebas unitarias y de componentes                                |
| `@playwright/test`                                                                                                                                                | E2E y capturas responsive                                         |
| `eslint`, `@vue/eslint-config-typescript`, `eslint-plugin-vue`, `eslint-plugin-playwright`, `@vitest/eslint-plugin`, `eslint-config-prettier`, `prettier`, `jiti` | Calidad (`jiti` permite `eslint.config.ts`)                       |
| `@maplibre/maplibre-gl-style-spec`                                                                                                                                | Valida el estilo generado contra la especificación en las pruebas |
| `npm-run-all2`                                                                                                                                                    | `build` ejecuta type-check y build en paralelo                    |
| `csv-parse`                                                                                                                                                       | Lectura robusta de GTFS (comillas, BOM) en importación            |
| `fflate`                                                                                                                                                          | Descompresión del .zip GTFS en importación                        |
| `@turf/line-slice-along`, `@turf/simplify` (a confirmar)                                                                                                          | Solo en importación, si las utilidades propias no bastan          |

Los scripts se ejecutan con Node 24 (eliminación nativa de tipos), sin `tsx`.

**Más adelante (cuando la fase lo requiera):** `vite-plugin-pwa` (Fase 5/6), generador de glifos PBF (herramienta de un solo uso, no dependencia del proyecto).

## 4. Integración de MapLibre

- `MapEngine` recibe el contenedor y un objeto de opciones; expone métodos (`setDimension('2d'|'3d')`, `selectLine`, `selectStation`, `setHorizon`, `fitTo`, `resetCamera`) y emite eventos tipados (`station:click`, `line:click`, `camera:idle`).
- Cada capa es un módulo con `add(map, ctx)`, `update(state)` y `remove(map)`. Las capas no dependen de Vue.
- El estilo base es un objeto TS generado por `buildStyle({ locale, dimension, lowPower, network })` sobre el esquema OpenMapTiles, con una paleta propia (`palettes.ts`). El cambio de idioma aplica el estilo nuevo con `setStyle(..., { diff: true })`: MapLibre solo actualiza lo que cambia (medido: 0 teselas descargadas). Ver docs/decisions/0001-motor-de-mapa.md.
- El worker de MapLibre se registra con `setWorkerUrl` y una importación `?worker&url` de Vite.
- `useMapEngine()` crea la instancia en `onMounted`, la guarda en `shallowRef(markRaw(engine))` y la destruye en `onBeforeUnmount`.
- La selección vive en `RailScene` (`map/rail/scene.ts`): atenuar, resaltar o seleccionar cambia uniformes, no geometrías. Los nombres se filtran con `global-state`.

## 5. Estrategia de rendimiento cartográfico

| Medida                   | Aplicación                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Teselas vectoriales      | OpenFreeMap; nunca modelos 3D completos                                                                                                                                                                      |
| Edificios progresivos    | `fill-extrusion` desde z 14 (OpenFreeMap solo trae edificios desde z 14); altura de 0 a `render_height` entre z 14 y 14,4; pose inicial z 14,6; degradado vertical y luz anclada al mapa (2.2-R)             |
| Red ferroviaria en WebGL | Dos capas propias (`map/rail/LanesLayer.ts`, `MarksLayer.ts`): una malla por nivel de detalle, subida una vez; al hacer zoom solo cambian uniformes. Nombres en una capa `symbol`. Cero marcadores DOM       |
| Tramos compartidos       | Orden de carriles precalculado en la importación; el desplazamiento es un atributo por vértice que varía de forma continua (no `line-offset`, que es constante por pieza)                                    |
| Etiquetas                | Prioridad por importancia (intercambiadores primero), aparición por zoom, colisiones nativas de MapLibre                                                                                                     |
| Geometrías               | Simplificación Douglas-Peucker en la importación con tolerancia validada visualmente a z 16                                                                                                                  |
| Carga diferida           | MapLibre y la vista de mapa en un chunk propio; planificador y futuro como rutas perezosas; horarios por estación a demanda                                                                                  |
| Caché                    | Archivos de datos con ruta versionada y `Cache-Control: immutable`; manifiesto sin caché                                                                                                                     |
| Fotos                    | WebP en 2 tamaños, `loading="lazy"`, `srcset`, dimensiones fijas para evitar saltos                                                                                                                          |
| Animación                | Simulación con `requestAnimationFrame` solo si está activa, pestaña visible y mapa en vista; actualización de fuente a ≤ 10 Hz si las mediciones lo exigen                                                   |
| Bajo rendimiento         | Detección (WebGL, `deviceMemory`, `hardwareConcurrency`, `prefers-reduced-motion`, fps medidos en los primeros segundos) → 2D, sin edificios, sin antialias, `pixelRatio` limitado; también activable a mano |
| Workers                  | Solo si las mediciones lo justifican (candidato: RAPTOR en Fase 5)                                                                                                                                           |

Mediciones: `docs/performance.md`, con dispositivo, navegador, condiciones y fecha. No se publican cifras que no se hayan medido.

## 6. Modelos de datos

Tipos de salida de la importación (contrato entre `scripts/` y `src/`). Identificadores estables derivados del GTFS.

> **Fase 2.1 implementada (16/12/2026):** el contrato real de datos es el de [data/red-ferroviaria.md §10](data/red-ferroviaria.md#10-archivos-generados): `service/*` (GTFS, licencia MITRAMS) y `geometry/*` (ODbL), unidos por ids estables (`S<stop_id>`, `L<n>`, `L<n>-<origen>-<destino>-<hash>`, `T<hash>`). El color de línea viene de `data/manual/lines.json`, el sentido se deriva, no hay `shapeId` y la accesibilidad no consta. Los tipos de `src/` se alinearán con ese contrato en la Fase 2.2; hasta entonces, ese documento prevalece sobre este modelo.

```ts
// Versión de datos -------------------------------------------------------------
interface DataManifest {
  version: string // hash del contenido
  generatedAt: string // ISO
  gtfs: { feedVersion?: string; validFrom: string; validTo: string; downloadedAt: string }
  files: Record<string, string> // nombre lógico → ruta relativa
}

// Red ----------------------------------------------------------------------------
type TransportMode = 'metro' | 'tram'

interface Line {
  id: string // p. ej. "L3"
  shortName: string // "3"
  longName: string // tal cual el GTFS
  mode: TransportMode // de route_type
  color: string // route_color
  textColor: string // route_text_color
  gtfsRouteIds: string[] // 153 rutas GTFS se agrupan en líneas comerciales
  termini: [stationId: string, stationId: string]
  patternIds: string[]
}

interface Pattern {
  // variante de recorrido: secuencia única de paradas + sentido
  id: string
  lineId: string
  directionId: 0 | 1
  headsign: string
  stationIds: string[]
  shapeId?: string
  isMain: boolean // el patrón más frecuente por sentido
}

interface Station {
  id: string // parent_station o stop_id normalizado
  name: string // denominación oficial, sin traducir
  municipality?: string
  lon: number
  lat: number
  lineIds: string[]
  wheelchair: 'accessible' | 'not-accessible' | 'unknown' // wheelchair_boarding
  geoportalCode?: string // cruce con «FGV Estaciones»
  entrances: Entrance[] // vacío fuera de València ciudad
  transfers: { toStationId: string; minSeconds?: number }[]
  officialUrl?: string
  photo?: PhotoRef
}

interface Entrance {
  id: string
  lon: number
  lat: number
  name?: string
  source: 'geoportal' | 'gtfs'
}

interface PhotoRef {
  src: string
  srcSmall: string
  width: number
  height: number
  author: string
  license: string
  licenseUrl: string
  sourceUrl: string
  retrievedAt: string
}

// Geometría (GeoJSON) --------------------------------------------------------------
// corridors.geojson: LineString por tramo entre dos nudos de la red, con las líneas que lo recorren
interface CorridorProps {
  corridorId: string
  lineIds: string[] // orden canónico de carriles
  layer: 'surface' | 'underground' | 'unknown'
  layerSource?: 'osm' | 'gtfs' | 'curated'
}
// network-lines.geojson: una feature por (corredor × línea) con su offset precalculado
interface LineSegmentProps {
  lineId: string
  corridorId: string
  offsetIndex: number
  laneCount: number
}

// Calendario y horarios --------------------------------------------------------------
interface ServiceCalendar {
  // calendar.json — expandido a fechas concretas
  validFrom: string
  validTo: string // YYYY-MM-DD
  services: Record<string, string[]> // serviceId → fechas activas (tras calendar_dates)
}

// Horarios por estación (implementado): timetable/<stationId>.json, ver docs/data/horarios.md
interface RawTimetable {
  station: string
  calls: [variant: string, index: number][] // línea, sentido y destino salen de la variante
  services: Record<string, number[][]> // serviceId → [índice en calls, minuto, incrementos…]
}

// Próximas salidas (src/domain/timetable.ts) --------------------------------------------
interface Departure {
  key: string
  at: number // instante absoluto de la salida programada de un viaje
  serviceDate: string // día de servicio: el anterior si sale de madrugada
  line: string
  direction: 0 | 1
  destination: string // última parada de ese viaje
  variant: string
  last: boolean
}

// Expansión futura -------------------------------------------------------------------
type Locale = 'es' | 'ca-ES-valencia' | 'en' // BCP 47
type ProjectStatus = 'in-service' | 'under-construction' | 'approved' | 'planned' | 'study'
type Horizon = 'current' | '2030' | '2050'
type GeometryPrecision = 'official' | 'approximate' | 'schematic' | 'none'

interface ExpansionProject {
  id: string // "L11", "orbital", "L10-ext-benicalap"…
  name: Record<Locale, string>
  description: Record<Locale, string>
  type: 'new-line' | 'extension' | 'tunnel' | 'connection' | 'upgrade' | 'station'
  status: ProjectStatus
  horizon: Horizon
  expectedDate?: string // solo si está publicada
  geometryFile?: string // ausente si precision === 'none'
  geometryPrecision: GeometryPrecision
  plannedStations: { name: string; lon?: number; lat?: number; precision: GeometryPrecision }[]
  sources: { title: string; url: string; publishedAt: string }[]
  lastReviewed: string
}
```

### Particionado y tamaños

| Archivo                                                                | Cuándo se carga                       |
| ---------------------------------------------------------------------- | ------------------------------------- |
| `manifest.json`                                                        | Al arrancar                           |
| `network.json` (líneas, patrones, estaciones sin horarios)             | Al arrancar                           |
| `network-lines.geojson`, `stations.geojson`                            | Con el mapa                           |
| `service/calendar.json`                                                | Al abrir la primera ficha de estación |
| `timetable/<stationId>.json` (mediana de 0,5 KiB con gzip)             | Al abrir esa estación                 |
| `trips/<lineId>.json` (tiempos por viaje, codificados por diferencias) | Solo simulación o planificador        |
| `expansion/*.json`                                                     | Solo en «Valencia del futuro»         |

Los tamaños reales se medirán tras la primera importación.

## 7. Tiempo y calendario (reglas)

- El día de servicio empieza a las 00:00 locales de la fecha de servicio; un horario `25:10:00` pertenece al día anterior. Las próximas salidas consultan **el día de servicio de hoy y el de ayer**.
- Conversión a instante absoluto mediante la regla GTFS «mediodía menos 12 h» en Europe/Madrid, correcta en los días de cambio de hora.
- Servicio activo en fecha D = (`calendar.txt` lo incluye por día de la semana y rango) **más** adiciones de `calendar_dates.txt` (tipo 1) **menos** supresiones (tipo 2). Si solo existe `calendar_dates.txt`, se usa solo ese.
- Festivos: no se infieren; los marca el propio GTFS mediante `calendar_dates.txt`. Se verificará con fechas festivas conocidas del periodo de vigencia.
- Fuera de la vigencia del GTFS: la aplicación lo indica y no muestra salidas.

**Implementado en la Entrega E** ([data/horarios.md](data/horarios.md)):

- `serviceTime.ts` (día de servicio, zona, cambio de hora) y `timetable.ts` (salidas, direcciones, tipo de día) son dominio puro.
- `data/timetable.ts` descarga el calendario y el archivo de una estación, una vez por visita. Si falla, se puede reintentar.
- `composables/useNow.ts` avanza con cada minuto mientras la ficha está en pantalla. Se para al cerrarla o al ocultar la pestaña, y se pone al día al volver.
- La interfaz son `StationDepartures.vue` (filtros y estados), `DepartureBoard.vue` (próximas) y `DayTimetable.vue` (un día completo).
- Si algún día hay tiempo real autorizado, será otra fuente con su propia etiqueta. Estos tipos solo describen horario programado.

## 8. Algoritmos

- **Tramos compartidos:** en la importación se proyectan todas las `shapes` sobre un grafo de corredores (se fusionan tramos casi coincidentes con tolerancia de pocos metros); cada corredor recibe la lista ordenada de líneas; el orden de carril se elige para minimizar cruces entre corredores contiguos. En el cliente, el desplazamiento se suaviza a lo largo de la línea (§8 ter).
- **Planificador:** RAPTOR (Delling et al., 2012) por rondas = número de transbordos, con `transfers.txt` si existe o entre andenes de la misma estación. Devuelve el frente de Pareto (llegada más temprana × transbordos). La red (143 estaciones, ~12.000 viajes) cabe en el cliente; se medirá antes de decidir si usa un Worker. Detalle en §8 bis.
- **Simulación:** para cada viaje activo, la posición es la interpolación lineal en distancia a lo largo de la `shape` entre la salida de la parada anterior y la llegada a la siguiente; detenido durante el tiempo de parada. Siempre con leyenda «Simulación a partir de horarios programados».

## 8 bis. Planificador y navegación animada (Fase 3.5, diseño)

Requisitos del autor (17/12/2026).

### Implementado (v1, 17/12/2026)

- **Dominio puro** (`src/domain/`, sin Vue ni MapLibre):
  - `search.ts`: índice normalizado (NFD, sin marcas, `l·l` → `ll`) con puntuación por exacto, prefijo y prefijo de palabra.
  - `service.ts`: llamadas por estación, destinos por sentido, servicios ocasionales (menos del 5 % de los viajes de la línea).
  - `planner.ts`: búsqueda en profundidad con profundización iterativa sobre las variantes (máximo 4 trayectos a bordo). Transbordo en la misma estación o por una conexión a pie oficial.
    - Un itinerario es una lista de tramos `ride` o `walk`. Nunca hay dos `walk` seguidos. Para comparar, un paseo cuesta su mínimo de transbordo (a pie + margen); lo que se muestra es solo el tiempo caminando.
    - La búsqueda se poda con el número mínimo de trenes hasta el destino. Es una cota inferior: no pierde itinerarios (comprobado contra la versión sin poda en 3.456 parejas).
    - Se agrupan opciones por tramo (líneas que hacen ese recorrido) y se descartan los transbordos innecesarios.
    - Se seleccionan alternativas y se deduplican por secuencia de líneas.
    - El tiempo es la suma de medianas GTFS a bordo y se presenta como tal: sin esperas ni horarios.
  - `walks.ts`: conexiones de una estación, en los dos sentidos. Datos en `network.transfers` ([conexiones-peatonales.md](data/conexiones-peatonales.md)).
  - `routeGeometry.ts`: recorte de la geometría OSM de la variante entre las estaciones (proyección monótona). Si falla, no se dibuja nada (nunca una recta).
- **Estado** en `stores/explore.ts` (estación, línea, origen, destino, resultado, petición de cámara). `composables/useMapSync.ts` lo traduce al motor del mapa.
- **Atenuación** en las capas propias de la red (`RailScene.setFocus`, 200 ms) y con `global-state` para los nombres (`mvlcLabels`) y las conexiones a pie (`mvlcWalks`): sin reconstruir capas. Se aplica en cuanto existen las capas, sin esperar a que carguen las teselas.
- **Itinerario** en la fuente `mvlc-route` (`map/route.ts`, `map/style/focus.ts`).
- **Chevrones**: capa WebGL personalizada (`map/chevrons.ts`, opción 3 abajo).
  - Una cinta por tramo con su distancia acumulada; por fotograma solo cambian unos pocos uniformes.
  - Los tramos a pie van en la misma capa con un atributo por vértice: el shader dibuja guiones neutros a 10 px/s en lugar de chevrones a 24.
  - Bucle limitado a 30 fps, solo con itinerario, página visible y sin movimiento reducido (entonces quedan estáticas).
  - Las capas personalizadas no forman parte del documento de estilo: se vuelven a añadir tras cada carga completa (`style.load`), justo encima de la línea del itinerario.
- **Pendiente del diseño de abajo**: estado en la URL y vista previa del recorrido. RAPTOR con horarios: hecho en la v2.

### Implementado (v2, 18/12/2026): planificador con horarios

- **Datos:** `service/trips.json` (versión de datos `r5`, ≈ 63 KiB, 7 KiB comprimido). Contiene todos los viajes de cada variante con su hora en cada parada. Formato y comprobaciones: [horarios.md](data/horarios.md) §7. Se descarga en la primera búsqueda (`loadPlannerData`) junto con `calendar.json`.
- **Motor** (`domain/schedulePlanner.ts`, puro, `planScheduled`): RAPTOR sobre rutas = variante × patrón de tiempos. Con rondas ≤ 4 trenes.
  - **Días de servicio:** el anterior (sus trenes pasadas las 24:00), el pedido y el siguiente (primer tren tras la noche). Cada día usa el único servicio que el calendario da a esa fecha, así que los festivos y las excepciones salen solos. Las horas cuentan desde «mediodía menos 12 h» (`serviceTime.ts`), también los días de cambio de hora.
  - **Transbordos:**
    - En la misma estación, al menos `CHANGE_MINUTES` (2 min). Es una **estimación** nuestra, no un dato verificado: el GTFS no trae `transfers.txt`. La interfaz lo dice así hasta que haya tiempos de transbordo comprobados.
    - A pie, solo las conexiones oficiales, con su `minTransferSeconds`. Nunca mientras están cerradas (`walkStatus`). Los días de cierre probable sin anunciar, el itinerario lo avisa (`unconfirmed`).
    - Una espera entre dos trenes de más de `MAX_TRANSFER_WAIT` (60 min) no se ofrece; la búsqueda pasa a una salida posterior.
  - **Alternativas:**
    - El frente de Pareto (llegada × trenes) a la hora pedida; una opción con menos trenes entra si no llega más de 10 min (o un 30 %) después.
    - Después, las dos salidas siguientes.
    - Cada opción sale lo más tarde posible para la misma llegada (`tighten`).
    - La recomendada va primero: la llegada más temprana, contando cada transbordo como 5 min. El resto va por hora de salida.
    - Las penalizaciones solo ordenan: la duración que se muestra es siempre salida → llegada del horario.
    - Sin duplicados (`distinct`): se descarta una opción con las mismas líneas que salga y llegue a menos de 2 min de otra.
    - Etiquetas (`tags`) solo si la diferencia es real: «Recomendada» (la primera), «Más rápida» (la de menor duración, si hay una sola) y «Menos transbordos» (la de menos trenes, si hay una sola).
  - **Incidencias** (`data/manual/incidents.json`, [incidencias.md](data/incidencias.md)): las confirmadas impiden subir, bajar o cambiar en una estación cerrada (o donde una línea no para) y cortan los tramos suspendidos. Las preventivas solo se avisan. `schedule.notices` lista las vigentes al paso del itinerario.
  - **Marcas:** `last` cuando ninguna salida posterior del mismo día de servicio llega al destino. `nextDay` cuando el primer tren ya es del día siguiente.
  - **Casos límite:** `out-of-range` (fuera de la vigencia), `no-service`, `same`, `disconnected`. Un trayecto solo a pie devuelve una única respuesta.
- **Salida:** la misma estructura `Journey` que la v1. Así el mapa, el plano, los chevrones y la cámara no cambian.
  - Cada tramo a bordo es un único tren real (`options` de un elemento), con su variante. Su destino es el del tren: se marcan los servicios parciales.
  - `Journey.schedule` añade instantes de salida y llegada, la espera de cada tramo, la hora en cada parada, el día de servicio y las marcas.
- **Estado y UI:**
  - `stores/explore.ts`: `departure` («ahora» o día y hora), `instantAt` (hora de reloj de Valencia → instante) y una búsqueda asíncrona.
  - Si los horarios no cargan, vuelve al itinerario teórico de la v1 y lo dice.
  - El panel tiene un control segmentado y campos nativos de fecha y hora, limitados a la vigencia. Las opciones muestran salida → llegada, duración y las marcas «Último del día» y día siguiente.
  - El resumen dice cuándo sale el primer tren. El diagrama pone la hora en cada estación clave, la espera antes de cada tren y la hora en las paradas plegadas.
  - El aviso «Horario programado… no es información en tiempo real» va antes de cualquier hora. La barra móvil muestra salida → llegada.
- **Compartir** (`domain/plannerLink.ts`, `composables/usePlannerUrl.ts`): `/planificar?de=S54&a=S67&fecha=2026-12-25&hora=10:00&opcion=2`.
  - Con «Salir ahora» el enlace lleva solo las estaciones, y quien lo abre calcula desde su propio presente. Con día y hora lleva también la alternativa elegida.
  - La URL se reescribe con `replace` y conserva `panel` en el móvil. Un enlace con las dos estaciones busca al abrirse. Uno incompleto o manipulado no se aplica a medias.
  - «Compartir» usa `navigator.share` (WhatsApp y el resto en el móvil) y, si no existe, copia al portapapeles.
- **Vista previa del recorrido** (`domain/routePreview.ts`, estado en `stores/explore.ts`), voluntaria:
  - Una línea de tiempo por etapas: espera en la parada (se encuadra la etapa y se señala el transbordo) y avance por el tramo con ease-in-out.
  - Un único `requestAnimationFrame` a ≤ 30 fps, que se pausa al ocultar la página y se cierra al cambiar de itinerario o salir del planificador.
  - **Mapa:** un `Marker` de MapLibre (anillo y rótulo «L2 → Torrent Avinguda», «Transbordo · Àngel Guimerà»…); los demás tramos al 30 % con el estado global `mvlcPreviewLeg`, sin reconstruir capas. **Plano:** el mismo marcador en SVG con `getPointAtLength`, de tamaño constante en pantalla.
  - Controles: iniciar, pausar o continuar, reiniciar y cerrar. Al lado, siempre: «Simulación del recorrido: no indica dónde están los trenes». No usa las horas del tren para moverse.
  - Con `prefers-reduced-motion` no hay movimiento: avanza etapa a etapa (anterior/siguiente) y la cámara salta sin animar. En el móvil, la hoja se pliega y los controles van sobre la barra de selección.
- **Pruebas:**
  - `tests/unit/domain/plannerValidation.spec.ts`: directos, varios transbordos, duración sin penalizaciones, etiquetas y duplicados, cambio de hora (28/03 y 31/10/2027), independencia de la zona horaria del dispositivo, fuera de vigencia, Fira València, incidencias sintéticas, vista previa y enlaces.
  - `tests/e2e/share.spec.ts` y `mobile.spec.ts`: enlace compartido, «Salir ahora», copiar, vista previa en el mapa y el plano, y movimiento reducido. También en iPhone (WebKit).
  - `tests/unit/domain/schedulePlanner.spec.ts`: rutas reales. Cada hora se contrasta con los horarios por estación, que a su vez se comparan con el GTFS original.
  - `checkTrips` (validación de datos).
  - e2e de escritorio y móvil, con el reloj fijado (`fixClock`) para que «Salir ahora» no dependa del momento de la prueba.

### Diseño completo (horarios, Fase 3.5)

**Principio:** los itinerarios se calculan sobre el **servicio** (GTFS: viajes, variantes, horarios, calendarios y correspondencias), nunca sobre la infraestructura. La geometría OSM solo dibuja el resultado. Así, una ruta no puede seguir una vía que ningún tren recorre ni proponer un cambio que no existe.

**Entradas de origen y destino:** pulsar una estación en el mapa, el buscador global, el diagrama de línea, la ficha de estación («Ir hasta aquí», el destino; el origen se elige en el planificador) y el panel del planificador. Las 143 estaciones son válidas. Intercambio de origen y destino. El estado vive en la URL (`/planificar?de=…&a=…&fecha=…&hora=…`).

**Motor:**

1. Índices precalculados en la importación: rutas RAPTOR (secuencias de paradas idénticas por variante), viajes ordenados por salida, servicio activo por fecha.
2. Consulta: rondas ≤ 4; frente de Pareto (llegada × transbordos). Alternativas: más rápida, menos transbordos y otras razonables sin dominancia estricta.
3. Transbordos: solo dentro de la misma estación (o con `transfers.txt`). A pie entre estaciones distintas, con `minTransferSeconds` del registro propio y sus cierres conocidos.
4. Casos límite: sin servicio en la fecha, origen igual a destino, servicios después de las 24:00, trenes que terminan antes del destino (destino parcial), fuera de la vigencia del GTFS.

**Geometría del itinerario:** para cada tramo a bordo, la subcadena de la variante entre la parada de subida y la de bajada (las variantes ya tienen geometría continua con su posición de parada). Se calcula una vez por resultado, no por fotograma.

**Dibujo:**

- Una fuente GeoJSON `route` con los tramos, el color de cada línea, el contorno y los nodos recorridos. Origen y destino diferenciados; transbordos con su estación destacada y el número de la línea siguiente.
- El resto de la red se atenúa con `*-layer-opacity` (sin reconstruir capas).
- **Chevrones direccionales** sobre la geometría real, en el sentido del viaje (al intercambiar, la geometría se invierte y las flechas cambian de sentido). Candidatas, a medir antes de elegir:
  1. Capa `symbol` con `symbol-placement: line` y una imagen de chevrón, desplazada animando `icon-offset` o el patrón (pocas actualizaciones de pintura por fotograma).
  2. `line-pattern` con la imagen del chevrón y un desfase animado.
  3. Capa WebGL personalizada (`CustomLayerInterface`) que dibuja los chevrones en un shader con el tiempo como uniforme: cero trabajo en la CPU por fotograma. Es la opción preferente si las dos anteriores cuestan más de ~1 ms por fotograma con la CPU ralentizada.
- **Reglas de la animación:** sin flechas en el DOM; sin recalcular geometría por fotograma; `requestAnimationFrame` solo mientras haya ruta visible, pestaña visible y mapa en vista; se detiene al cerrar el resultado, al ocultar la página o en modo ligero; con `prefers-reduced-motion`, chevrones estáticos.

**Cámara:** al calcular, un único encuadre suave del itinerario descontando los paneles; después la cámara no se mueve sola. Vista previa opcional, a petición del usuario, que recorre el trayecto (no es el seguimiento de un tren real).

**Panel de resultados:** resumen (salida, llegada, duración, transbordos, paradas, líneas, esperas, destino de cada tren) y diagrama vertical del itinerario con la gramática de los diagramas de línea (Fase 2.4); estaciones intermedias plegables; pulsar una estación la encuadra. Todos los horarios llevan la etiqueta «Programado». En móvil, pantalla propia; «Ver recorrido en el mapa» la cierra y deja el resumen en la barra de selección (§8 sexies).

## 8 ter. Dibujo de la red y dirección de viaje (17/12/2026)

### Por qué capas propias

MapLibre aplica a cada pieza de línea un `line-offset` constante. Para cambiar de carril había que partir la línea en piezas con desplazamientos escalonados; cada junta era un posible corte, y se veía como una grieta al acercarse (Empalme). Otras causas sumaban: ancho distinto en túnel, contorno solo en algunas líneas, extremos redondos superpuestos al atenuar y coordenadas cuantizadas por tesela. Ensanchar el trazo solo las tapaba.

Ahora el canal de datos publica cada línea como un recorrido único con funciones de la distancia (carril, vecinos, túneles), y el cliente lo dibuja como una cinta:

1. `rail/geometry.ts` remuestrea la vía, suaviza posición, carril y distancia a las vías vecinas, y descarta los vértices que una recta no necesita. Nueve niveles de detalle (z8–z16), calculados la primera vez que se usan.
2. `rail/LanesLayer.ts` sube una malla por nivel. El desplazamiento se calcula en el sombreador, así que el ancho y la separación son exactos a cualquier zoom.
3. `rail/marks.ts` coloca los símbolos sobre los carriles reales; `rail/MarksLayer.ts` los dibuja como campos de distancia (bordes nítidos, sin imágenes).
4. `rail/scene.ts` guarda el estado común (foco, resalte, selección) y responde qué estación o línea hay bajo un punto con la misma geometría que se dibuja.

La geometría del grafo (`segments.geojson`, `variant-paths.json`) no cambia. La desviación del dibujo se limita a 8 m a escala de calle (`MAX_DEVIATION_METERS`), comprobada sobre la red real en `tests/unit/rail.spec.ts`.

### Dirección de un trayecto

`domain/signage.ts` es el único lugar que decide cómo se nombra una dirección. `rideDirection(ride, network)` separa lo que antes era un solo texto:

| Campo                              | Qué es                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `line`                             | Identificador de la línea                                                                       |
| `destination`                      | Destino de la mayoría de los servicios que hacen el trayecto y llegan a la estación del usuario |
| `destination.partial` / `terminal` | Si ese servicio termina antes, y cuál es el terminal comercial de la línea en ese sentido       |
| `destination.formerName`           | Nombre anterior, si ayuda a reconocer un cartel (SOURCES.md §7 bis)                             |
| `alternatives`                     | Otros destinos que también sirven (≥ 5 % de los servicios), por separado                        |
| `nextStop`, `alight`               | Siguiente parada en el sentido de la marcha y estación donde bajar                              |

El texto anterior («hacia Marítim, Tarongers - Ernest Lluch») salía de unir los dos destinos más frecuentes de la variante. Los trenes a Tarongers son un servicio parcial de L6.

## 8 quater. Vías y andenes (modelo preparado, sin datos)

Registro independiente `data/manual/platforms.json`, validado al construir. Está vacío y no se publica. Modelo, criterio de prueba y uso previsto: [data/vias-y-andenes.md](data/vias-y-andenes.md). Es un dato del **servicio en la estación**, no de la geometría: no se enlaza con las vías de OSM ni se deduce de `direction`.

## 8 quinquies. Plano esquemático interactivo

Requisito del autor (17/12/2026): dos vistas de la misma red, **mapa geográfico** y **plano esquemático**.

**Tecnología:** SVG con Vue 3, sin dependencias nuevas. Son 10 líneas y 143 estaciones, pocos cientos de elementos. SVG da texto nítido a cualquier zoom, foco de teclado y nombres accesibles por estación, y los estilos salen de los mismos tokens. MapLibre no aporta nada sin cartografía, y Canvas obligaría a rehacer la accesibilidad.

**Datos.** Un archivo propio, `data/manual/schematic.json`, solo con la **disposición**: posición de cada estación en una rejilla, quiebros de cada tramo a 45°/90° y lado de la etiqueta. Todo lo demás (líneas, colores, nombres, orden de paradas, ramales, conexiones a pie) se lee de `service/*`. La validación comprobará que:

- están las 143 estaciones, sin repetidas;
- cada par de paradas consecutivas de las variantes completas tiene su tramo;
- no hay nombres, estaciones ni líneas que no estén en los datos actuales.

Estado: lo comprueba `tests/unit/domain/schematic.spec.ts`. `src/domain/schematic.ts` convierte la disposición en trazos (carriles paralelos, esquinas redondeadas) y símbolos. La composición de la etapa 1 se aprobó como punto de partida el 18/12/2026. El mismo día se rehízo entera a petición del autor (pendiente de aprobación): composición vertical con la organización del plano zonal de FGV (L1 en vertical hasta Castelló, Riba-roja y Aeroport al oeste, los tranvías de la costa al este), unas 1 950 × 2 300 unidades. Mismos tramos y carriles; todas las coordenadas son nuevas.

Así el plano no puede heredar información antigua de la imagen de referencia. La foto del plano solo orienta la composición: no es fondo, ni se calca, ni se copia su identidad gráfica.

**Estaciones con servicio especial (18/12/2026).** Fira València no está en el GTFS. `data/manual/special-stations.json` la registra aparte, con sus fuentes, y `src/data/specialStations.ts` la añade a `network.stations` en `loadNetwork` con un campo `special` (ramal de OSM, estación de donde sale, fuentes y `schedule: null`). No tiene variantes, así que el motor de planificación no la ve. `explore.searchBlocker` vale `special` cuando es origen o destino, y el planificador muestra un aviso. En el plano, `schematic.json` → `specials` dibuja su ramal aparte de los `corridors`, que siguen siendo solo servicio del GTFS: las pruebas de corredores no cambian. En el mapa, la fuente `network-specials` dibuja el ramal y la parada; la capa de la parada responde al toque. `lineStations` la incluye en el foco de su línea.

**Vista de la aplicación (etapa 2, 18/12/2026).** `preferences.view` (`map` | `plan`, persistida) elige la vista con el selector `ViewSwitch`, que ocupa el sitio del antiguo 2D/3D. El 3D sigue funcionando por dentro: `SHOW_DIMENSION_SWITCH` en `map/camera.ts` devuelve el selector. Cabecera, buscador, paneles, fichas y planificador son los mismos en las dos vistas.

| Pieza | Papel |
| --- | --- |
| `components/schematic/PlanStage.vue` | Superficie interactiva: un único `transform` sobre el dibujo (arrastre, rueda en el cursor, pellizco, doble clic, teclado), encuadres y peticiones de cámara. Chunk diferido; se monta la primera vez y ya no se destruye. |
| `components/schematic/viewport.ts` | Matemática pura de la cámara: `fitView` (equivalente a `fitBounds`), `zoomAt`, límites de zoom, `clampView` (siempre quedan 96 px del plano a la vista) e interpolación. |
| `components/schematic/SchematicPlan.vue` | Dibujo, roles y nombres accesibles. La selección solo cambia clases (atenuado, seleccionado): nada se reconstruye. |
| `components/schematic/PlanRouteLayer.vue` | Itinerario y chevrones. |
| `domain/schematicRoute.ts` | Traduce un `Journey` de `planJourneys` a trazos del plano. No calcula rutas. |
| `composables/usePick.ts` | Un único significado para un clic en la red, en el mapa y en el plano. |

**Estado compartido.** Las dos vistas leen y escriben los mismos stores (`network`, `explore`, `ui`): línea, estación, origen, destino, resultado, alternativa elegida y, desde la Entrega F, fecha y hora. Un solo motor de rutas, un solo buscador, unas fichas.

- Cambiar de vista no toca `explore`: ni borra ni recalcula el itinerario. Lo comprueba `tests/e2e/plan.spec.ts`.
- La cámara es de cada vista. Una petición de cámara (`explore.camera`) hecha mientras la otra vista está activa espera y se aplica al volver. La primera apertura del plano muestra la red entera, o el itinerario si lo hay.
- El mapa no se destruye al pasar al plano: queda oculto (`visibility: hidden`, `inert`) y `MapEngine.setActive(false)` detiene sus bucles de animación. El plano hace lo mismo al ocultarse.
- Los límites que encuadra el plano salen de `getBBox()` de lo dibujado (trazos, símbolos y **nombres**), no de la geometría de las líneas. El último encuadre se guarda como intención y se repite cuando se abre o cierra un panel, aparece la barra de selección del móvil o cambia la ventana.

**Itinerario.** Cada viaje se dibuja con la ruta de su línea por las paradas del servicio elegido. Los trenes `cross-track` (L5 y L7 hasta Machado, L1 hasta Torrent Avinguda, L8 por Dr. Lluch) se dibujan, en el tramo que no es suyo, sobre la vía de la línea que lo recorre (`Schematic.route`, que elige la vía que lleva el tren más lejos), con el color de la línea que hace el viaje. La prueba unitaria dibuja las 108 variantes publicadas, todas sus paradas incluidas, y todos los itinerarios entre siete extremos de la red. Los transbordos entre andenes separados llevan la cápsula de paso; las conexiones a pie, sus guiones.

**Animación.** Los chevrones se muestrean una vez por itinerario a lo largo de los trazos dibujados (`getPointAtLength`); por fotograma solo cambian sus `transform`, a 30 fps como máximo. Solo animan con el plano visible, la página visible y sin `prefers-reduced-motion`; si no, quedan quietos (siguen indicando el sentido). Los guiones a pie avanzan con una animación CSS más lenta.

**Interacción.** Un toque se distingue de un arrastre por un umbral de 5 px (ratón) o 10 px (dedo). Responde primero el símbolo o el nombre; si no, la estación más cercana a 20 px de pantalla, a cualquier zoom; luego la línea; si no, se cierra lo seleccionado. Teclado: el plano recibe el foco (flechas desplazan, + y − zoom, 0 red completa); Tab entra en las estaciones con `tabindex` itinerante, las flechas saltan a la estación vecina en esa dirección y Enter abre la ficha. Lejos, los nombres corrientes se ocultan y quedan cabeceras, correspondencias e itinerario.

**Preparado para más adelante.** Zonas tarifarias, vías y andenes verificados, fotografías y ampliaciones 2030–2050 serán capas nuevas de `SchematicPlan.vue` alimentadas por datos con fuente, sobre `stationAt` y `route`. No se dibuja ninguna sin fuente fiable, ni se copia la foto de referencia.

## 8 sexies. Interfaz móvil (18/12/2026)

Requisito del autor: una experiencia propia del móvil, sin panel inferior permanente. La hoja inferior (`BottomSheet`) se ha retirado.

**Cuándo es móvil.** `useLayout`: ancho < 768 px, o un teléfono en horizontal (alto ≤ 520 px y ancho < 1024 px). Los mixins SCSS `phone` y `touch` (`styles/_tokens.scss`) dicen lo mismo en CSS; `touch` añade cualquier puntero grueso para los objetivos de 44 px y los campos de 16 px.

| Pieza | Papel |
| --- | --- |
| `composables/useScreens.ts` | Qué pantalla está abierta: `?panel=red|ruta|ficha|futuro|info` en la URL. Abrir es `router.push`; cerrar es `router.back()` si la entrada anterior es el mismo mapa sin pantalla, y si no `router.replace`. Así el botón atrás del sistema cierra pantallas sin dejar entradas muertas. |
| `components/mobile/MobileScreen.vue` | Pantalla completa: barra con volver y título, cuerpo con desplazamiento propio, acción al pie. Diálogo modal; cabecera y escenario quedan `inert`. |
| `components/mobile/MobileToolbar.vue` | «Líneas», «Planificar» y Mapa / Plano, flotando sobre el mapa. |
| `components/mobile/MobilePeek.vue` | Barra de selección: estación, itinerario, línea o red del futuro. Su alto entra en el `padding` de la cámara. |
| `composables/useJourneySummary.ts` | Las palabras y placas que resumen un itinerario, compartidas con `PlannerPanel`. |

**Reglas de estado.** Las pantallas solo muestran; el estado sigue en `explore` y `ui`. Elegir una estación en cualquier sitio (`ui.contextPanel = 'station'`) abre su pantalla; al cerrarla la estación sigue seleccionada. `explore.goToPlanner` abre el planificador como pantalla (`ui.compact`) y, si venía de una ficha, la sustituye en el historial; al llegar al planificador la ficha se cierra. «Ver recorrido en el mapa» cierra la pantalla en la ruta `/planificar`, así que el itinerario se sigue dibujando con sus chevrones. Un enlace a `/planificar` o `/futuro` abre esa pantalla. Mapa y plano no se desmontan nunca: su cámara se conserva al volver.

**Teclado virtual.** `interactive-widget=resizes-content` en la etiqueta `viewport`: en Chrome para Android el teclado encoge el viewport y `100dvh` con él, y los campos quedan visibles. Safari no lo admite: allí el teclado se superpone y el campo enfocado se desplaza dentro de la pantalla (que es lo único que tiene scroll).

**Limitaciones conocidas.** Las pruebas son con emulación (Chromium, Pixel 7 y tamaños de 320 a 956 px). Quedan por comprobar en un iPhone y un Android reales: el teclado de Safari, las barras dinámicas del navegador, las áreas seguras con muesca, el gesto de volver de iOS (desliza desde el borde, que Safari interpreta como atrás del historial) y el rendimiento de WebGL.

## 8 septies. Navegación en iOS, cámara del plano, zonas y fichas (18/12/2026)

**iOS Safari.** El desplegable del buscador se cerraba antes del `click` porque Safari dispara `focusout` al tocar la opción. `StationCombobox` marca la pulsación en `pointerdown` del desplegable e ignora ese `focusout`; la opción se elige en `click`, el campo se desenfoca (el teclado se cierra) y `:value` + `@input` sustituye a `v-model` para no perder letras durante la composición. Proyecto Playwright `iphone` (WebKit, iPhone 15) para `mobile.spec.ts`. `.shell { overflow: clip }` evita el desbordamiento horizontal de WebKit durante el deslizamiento de pantallas.

**Buscar trayecto.** El planificador ya no calcula solo: `explore.search()` llama a `planJourneys` (sin cambios) y, si hay resultado, encuadra el trayecto. `searchBlocker` dice por qué el botón está desactivado (faltan estaciones, son la misma o se está calculando).

**Cámara del plano.** Tres estados: inicial (`homeView`: estaciones a menos de 3,5 km de Xàtiva, a una escala con nombres legibles), red completa (`fitView`, tecla 0) y selección (estación, línea o trayecto, también al pasar del mapa al plano). Inicio vuelve a la vista inicial.

**Zonas tarifarias.** `domain/fareZones.ts`: `zone_id` del GTFS → `'A' | 'B' | 'AB' | 'plus'`. Las áreas son tres polígonos de `schematic.json` (`zones.A`, `zones.B`, `zones.plus`) en unidades del plano, más la posición de las letras (`zoneMarks`); `zoneLayer` los convierte en trazados con todas las esquinas redondeadas (`roundedPolygon`). El solape A·B no es un área: es donde B (con `mix-blend-mode: multiply`) cae sobre A. Capas SVG en orden: áreas, filos, letras, y encima líneas, conexiones a pie, estaciones, nombres, itinerario y chevrones; todas dentro del mismo grupo de cámara, así que no se desalinean al ampliar ni al desplazar. `tests/unit/domain/fareZones.spec.ts` comprueba con `areasAt` que cada punto de cada estación cae exactamente en las áreas de su zona (y a más de 12 unidades de un borde), que Aeroport es la única dentro de + y que las letras están en su área y lejos de las estaciones; `tests/e2e/plan.spec.ts` lo repite sobre el dibujo con `isPointInFill`. `preferences.fareZones` guarda el interruptor (activado por defecto).

**Fichas.** `public/stations/info.json` (`scripts/stations/build-info.ts`): municipio, distrito y barrio (OSM, contrastado con Wikidata), dirección con fuente, subterránea o no (túneles OSM), foto y, cuando haya fuente, vías y andenes (`VerifiedPlatform`). `data/stationInfo.ts` lo descarga la primera vez que se abre una ficha. `domain/stationProfile.ts` reúne los hechos y `domain/stationDescription.ts` los redacta en es, ca y en (2 o 3 frases; lo que no tiene fuente no se dice). Fotos: `scripts/stations/photos.ts` (WebP 400/800 px) y `scripts/stations/validate.ts` (dentro de `npm run data:validate`). Los originales descargados quedan en `data/raw/photos/`, fuera de git.

**Aeroport.** `domain/landmarks.ts` lo identifica por id (S182). `StationName.vue` añade el avión de Lucide en la interfaz; en el mapa es una imagen de MapLibre dentro de una expresión `format` (`map/landmarkImage.ts`); en el plano, un trazado SVG tras el nombre.

## 9. Riesgos y limitaciones

| Riesgo                                                                   | Impacto                    | Mitigación                                                                                                 |
| ------------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GTFS solo con sesión en el NAP                                           | Bloquea Fase 2             | El autor lo aporta; documentar el procedimiento de actualización manual                                    |
| `shapes.txt` ausente o de baja calidad                                   | Sin trazado real           | Si falta, alternativa OSM (ODbL) documentada; **nunca** rectas entre estaciones presentadas como recorrido |
| 153 rutas GTFS ≠ líneas comerciales                                      | Agrupación errónea         | Agrupar por `route_short_name`/color; revisión manual registrada en `lines.overrides.json`                 |
| Festivos y servicios especiales                                          | Salidas erróneas           | Pruebas con fechas concretas del periodo de vigencia                                                       |
| Caducidad del GTFS (30/06/2027)                                          | Horarios obsoletos         | Aviso de vigencia en la interfaz; proceso de actualización en un comando                                   |
| Sin tiempo real autorizado                                               | Solo programado            | Etiquetado explícito; interfaz de proveedor lista                                                          |
| OpenFreeMap sin SLA                                                      | Mapa caído                 | Plan de contingencia PMTiles autoalojado                                                                   |
| Edificios de OpenFreeMap solo desde z 14                                 | Sin vista amplia en 3D     | Pose 3D en z 14,6; alternativa de teselas propias documentada en docs/revision-2-2R §4                     |
| Color de cubierta y oclusión ambiental no implementados en MapLibre 6.22 | Maqueta menos rica         | Luz y degradado vertical; adoptarlos cuando el motor los implemente (prueba que impide usarlos antes)      |
| Alturas de edificios OSM incompletas en Valencia                         | 3D irregular               | Altura mínima por defecto discreta; el 3D es contexto, no dato                                             |
| Subterráneo vs superficie sin dato oficial                               | Distinción imposible       | Solo con datos OSM verificados; si no, sin distinguir                                                      |
| Proyectos futuros sin geometría                                          | Mapa vacío para ellos      | Ficha sin geometría; trazados aproximados solo a partir de cartografía oficial y etiquetados               |
| Accesos solo en València ciudad                                          | Fichas incompletas         | Mostrar «sin datos de accesos» en vez de omitir en silencio                                                |
| Peso de MapLibre (~ cientos de KB)                                       | Primera carga              | Chunk diferido; la cabecera y el buscador se pintan antes                                                  |
| GPU débil en móviles                                                     | Fps bajos                  | Modo bajo rendimiento y 2D por defecto en móvil                                                            |
| Licencias de fotos CC BY-SA                                              | Obligaciones de atribución | Manifiesto por foto y créditos visibles junto a la imagen                                                  |
| Marca y logotipos de FGV                                                 | Riesgo legal               | No se usan; aviso «no oficial» permanente                                                                  |
