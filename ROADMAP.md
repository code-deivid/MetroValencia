# ROADMAP — MetroVLC Explorer

> Cada fase termina con: `vue-tsc` sin errores, ESLint limpio, Vitest en verde, `vite build` correcto, revisión visual con Playwright a 320, 390, 768, 1024, 1440 y 1920 px, y aprobación del autor. Sin commits ni despliegues sin autorización.

## Fase 0 — Investigación y planificación ✅ (aprobada)

- [x] Investigar y verificar fuentes oficiales (SOURCES.md)
- [x] Evaluar la cartografía (OpenFreeMap: condiciones, esquema, alturas de edificios)
- [x] Investigar tiempo real (no hay API pública documentada)
- [x] Investigar proyectos de expansión (sin geometrías publicadas)
- [x] Arquitectura, carpetas, dependencias, modelos de datos, riesgos (docs/ARCHITECTURE.md)
- [x] PRODUCT.md, DESIGN.md (dirección), ROADMAP.md
- [x] Analizar el GTFS real — hecho sobre la copia verificada de Mobility Database (SOURCES.md §1.1–1.2); falta el original del NAP
- [x] Aprobación del autor

## Fase 1 — Fundamentos y mapa 🟡 (terminada, pendiente de revisión visual del autor)

**Objetivo:** el mapa de Valencia, propio, rápido y bonito en claro y oscuro, dentro del layout definitivo, todavía sin red ferroviaria.

- [x] Proyecto Vite + Vue 3 + TS estricto; ESLint, Prettier, Vitest, Playwright; `vercel.json` (SPA, cabeceras de caché).
- [x] Tokens SCSS + custom properties; temas claro/oscuro con `prefers-color-scheme` y preferencia guardada; Barlow autoalojada.
- [x] i18n propio tipado (es por defecto, ca-ES-valencia, en) con preferencia guardada (docs/decisions/0002-i18n.md).
- [x] Layout: cabecera, panel izquierdo plegable, panel derecho contextual, hoja inferior móvil con tres posiciones.
- [x] `MapEngine` + estilo cartográfico propio sobre OpenFreeMap, con cartografía oscura propia (docs/decisions/0001-motor-de-mapa.md).
- [x] Edificios `fill-extrusion` progresivos (z 13,3 → 14); conmutador 2D/3D; zoom, rotación, inclinación, brújula, restablecer, geolocalización voluntaria, pantalla completa.
- [x] Detección de bajo rendimiento y modo ligero (automático / sí / no).
- [x] Mediciones reales (docs/performance.md).
- [x] Estados vacíos honestos (sin datos ferroviarios) y estado de error de cartografía con reintento.
- [x] Revisión con Playwright a 320, 390, 768, 1024, 1440 y 1920 px; claro y oscuro; 2D y 3D.
- [x] Cierre Impeccable: detector, revisión final y DESIGN.md derivado del producto construido.
- [ ] **Aprobación visual del autor** (requisito para empezar la Fase 2).

**Entregable:** mapa navegable en todas las resoluciones; sin datos ferroviarios.

## Fase 2 — Red ferroviaria

**Estrategia detallada:** [docs/fase-2-estrategia.md](docs/fase-2-estrategia.md). **Datos:** GTFS oficial aportado por el autor (analizado, [docs/data/gtfs-analisis.md](docs/data/gtfs-analisis.md)) + geometría de OpenStreetMap ([docs/data/osm-geometria.md](docs/data/osm-geometria.md)).
**No empieza hasta la aprobación visual de la Fase 1.**

### Fase 2.1 — Análisis, importación y normalización de datos ✅ (aprobada)

Detalle y resultados: [docs/data/red-ferroviaria.md](docs/data/red-ferroviaria.md). Licencias: [docs/data/licencias.md](docs/data/licencias.md).

- [x] Análisis del GTFS: integridad, vigencia, líneas, rutas, patrones, sentidos, calendario, colores, shapes e inconsistencias (`npm run data:gtfs:analyze`)
- [x] Investigación de OSM: relaciones, cobertura, tramos compartidos y correspondencia con las estaciones (`npm run data:osm:analyze`)
- [x] Decisiones del autor (16/12/2026): paleta del GTFS contrastada, Geofabrik + Osmium, conector aproximado identificado, recorridos por vía ajena solo al seleccionar la línea, sin transbordos a pie por proximidad, «Powered by MITRAMS»
- [x] Procedencia registrada: extracto de Geofabrik (MD5 verificado), GTFS (SHA-256 en `data/manual/sources.json`)
- [x] Extracción OSM con pyosmium (sin Docker), conservando la topología
- [x] Modelo canónico de líneas con colores (`data/manual/lines.json`)
- [x] Asociación de las 143 estaciones (8 revisadas a mano con pruebas, `data/manual/stations.json`)
- [x] Grafo de infraestructura y resolución de las 108 variantes con continuidad de marcha
- [x] Tramos reutilizables con ids estables, corredores y tramos compartidos
- [x] Estaciones compartidas, intercambiadores y bifurcaciones según el GTFS
- [x] Archivos versionados en `data/build/web/<versión>/` con licencias separadas por origen del dato (MITRAMS / ODbL)
- [x] Validación con línea base para detectar regresiones (`npm run data:validate`) y pruebas automatizadas
- [ ] Horarios por estación (se traslada a la Fase 3, que los muestra)

### Fase 2.2 — Representación cartográfica de líneas y estaciones 🟡 (entregada, pendiente de aprobación visual)

Detalle: [docs/data/red-ferroviaria.md](docs/data/red-ferroviaria.md) §10 bis y [DESIGN.md](DESIGN.md) («Railway Network»).

- [x] Líneas con sus colores aprobados sobre la geometría OSM, carriles paralelos en tramos compartidos (orden por divergencia, 0 conflictos) y túneles diferenciados
- [x] Nodos circulares, cápsulas de correspondencia, enlaces entre andenes separados y ramificaciones
- [x] Etiquetas por rango y zoom; carriles legibles sobre la ciudad 3D en ambos temas; contorno con contraste ≥ 3:1
- [x] Lista de las 10 líneas en el panel de red (número, color, destinos principales)
- [x] Atribución «Powered by MITRAMS» y aviso ODbL de la geometría derivada ([docs/data/licencias.md](docs/data/licencias.md) §4)
- [x] Archivos de la red en el despliegue (`npm run data:publish` → `public/data/<versión>/`)
- [x] Pruebas, revisión con Playwright (zooms, 2D/3D, temas, 390 / 834 / 1440 px) y mediciones ([docs/performance.md](docs/performance.md))
- [ ] **Aprobación visual del autor** (requisito para empezar la Fase 2.3)

### Fase 2.3 — Interacción, selección, filtros y cámara

- [ ] Selección de línea y estación, atenuación del resto y encuadre con los paneles
- [ ] Filtros metro/tranvía, buscador con datos reales, estado en la URL
- [ ] Teclado y lector de pantalla

### Fase 2.4 — Diagramas inspirados en Git Graph

- [ ] Diagrama por línea: estaciones como nodos, ramales como ramas, tramos compartidos y viajes parciales

### Fase 2.5 — Auditoría

- [ ] Diseño (Impeccable, Taste), rendimiento, accesibilidad, calidad de datos y licencias

## Fase 3 — Estaciones y horarios

1. Calendario (calendar + calendar_dates), día de servicio, horas > 24:00, Europe/Madrid, cambios de hora — con pruebas unitarias exhaustivas.
2. Horarios por estación particionados; primer y último servicio.
3. `ScheduledDepartureProvider`; tablero de próximas salidas filtrable por línea y sentido; etiqueta «Programado».
4. Ficha de estación completa: municipio, coordenadas, líneas, correspondencias, accesibilidad, accesos (cuando existan), anterior/siguiente por línea y sentido, enlace oficial.
5. Fotos de Wikimedia Commons: selección, manifiesto de licencias, WebP, estado sin foto.
6. Resolución sobre el servicio «salidas-metro» según la investigación pendiente.
7. Validación de destinos intermedios y variantes contra los horarios oficiales.

## Fase 4 — Valencia del futuro

1. `projects.json` con todos los proyectos publicados, con fuente por proyecto y estado sin exagerar.
2. Selector de horizonte Red actual / 2030 / 2050 (escenarios, no fechas garantizadas).
3. Capas con estilos por estado (continua / discontinua / punteada) y precisión.
4. Fichas de proyecto, incluidas las de proyectos sin geometría.
5. Comparación entre escenarios (alternancia y, si aporta, vista dividida).

## Fase 5 — Planificador y funciones avanzadas

1. RAPTOR con frente de Pareto; formulario origen/destino/día/hora.
2. Itinerario en mapa y diagrama vertical; alternativas.
3. Favoritos (estaciones y líneas, `localStorage`).
4. Estación más cercana.
5. Simulación de trenes opcional, etiquetada como estimación.
6. Base de PWA.

## Fase 6 — Auditoría y producción

1. Auditorías Impeccable (visual), accesibilidad (WCAG 2.2 AA), rendimiento (mediciones reales documentadas).
2. Cobertura de pruebas unitarias del dominio y E2E de los flujos principales.
3. README profesional, capturas, créditos.
4. Preparación de Vercel (sin desplegar sin autorización).

## Después (arquitectura preparada, no comprometido)

Plano esquemático independiente · histórico de ampliaciones · incidencias oficiales (si hay fuente) · proveedor de tiempo real (si hay acceso autorizado).
