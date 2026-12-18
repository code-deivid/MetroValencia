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

## Fase 1 — Fundamentos y mapa ✅ (aprobada)

**Objetivo:** el mapa de Valencia, propio, rápido y bonito en claro y oscuro, dentro del layout definitivo, todavía sin red ferroviaria.

- [x] Proyecto Vite + Vue 3 + TS estricto; ESLint, Prettier, Vitest, Playwright; `vercel.json` (SPA, cabeceras de caché).
- [x] Tokens SCSS + custom properties; temas claro/oscuro _(el oscuro se retiró el 17/12/2026)_; Barlow autoalojada.
- [x] i18n propio tipado (es por defecto, ca-ES-valencia, en) con preferencia guardada (docs/decisions/0002-i18n.md).
- [x] Layout: cabecera, panel izquierdo plegable, panel derecho contextual; en móvil, pantallas completas y barra de selección (la hoja inferior se retiró el 18/12/2026).
- [x] `MapEngine` + estilo cartográfico propio sobre OpenFreeMap, con cartografía oscura propia (docs/decisions/0001-motor-de-mapa.md).
- [x] Edificios `fill-extrusion` progresivos (z 13,3 → 14); conmutador 2D/3D; zoom, rotación, inclinación, brújula, restablecer, geolocalización voluntaria, pantalla completa.
- [x] Detección de bajo rendimiento y modo ligero (automático / sí / no).
- [x] Mediciones reales (docs/performance.md).
- [x] Estados vacíos honestos (sin datos ferroviarios) y estado de error de cartografía con reintento.
- [x] Revisión con Playwright a 320, 390, 768, 1024, 1440 y 1920 px; claro y oscuro; 2D y 3D.
- [x] Cierre Impeccable: detector, revisión final y DESIGN.md derivado del producto construido.
- [x] **Aprobación visual del autor**.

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
- [x] Horarios por estación → Entrega E

### Fase 2.2 — Representación cartográfica de líneas y estaciones ✅ (entregada; revisada en 2.2-R)

Detalle: [docs/data/red-ferroviaria.md](docs/data/red-ferroviaria.md) §10 bis y [DESIGN.md](DESIGN.md) («Railway Network»).

- [x] Líneas con sus colores aprobados sobre la geometría OSM, carriles paralelos en tramos compartidos (orden por divergencia, 0 conflictos) y túneles diferenciados
- [x] Nodos circulares, cápsulas de correspondencia, enlaces entre andenes separados y ramificaciones
- [x] Etiquetas por rango y zoom; contorno con contraste ≥ 3:1
- [x] Lista de las 10 líneas en el panel de red (número, color, destinos principales)
- [x] Atribución «Powered by MITRAMS» y aviso ODbL de la geometría derivada ([docs/data/licencias.md](docs/data/licencias.md) §4)
- [x] Archivos de la red en el despliegue (`npm run data:publish` → `public/data/<versión>/`)

### Fase 2.2-R — Revisión artística 🟡 (entregada, pendiente de aprobación visual)

Referencia artística principal: [docs/references/metrovlc-referencia-visual.webp](docs/references/metrovlc-referencia-visual.webp). Auditoría, estrategia, alternativas de motor y capturas antes/después: [docs/revision-2-2R/](docs/revision-2-2R/README.md).

- [x] Auditoría visual frente a la referencia, separando causas de estilo, de datos y del motor
- [x] Estilo cartográfico 3D: ciudad blanca, luz, verdes naturales, Mediterráneo luminoso, costa y puerto con borde, rótulos de barrio y de ciudad
- [x] Red por encima de la ciudad y de los nombres de calle, sin copia translúcida; carriles más gruesos con casco blanco; estaciones con anillo del color de la línea; nombres en placas
- [x] Corrección de Alameda (cápsula de vista general + andenes de detalle) y de las ondulaciones L5/L7; revisión del resto de la red
- [x] Interfaz: tokens blancos, cabecera en el orden de la referencia, secciones con icono, conmutador 2D/3D flotante, panel con título y subtítulo, leyenda plegable; controles sin función ocultos
- [x] Pose inicial 3D nueva; 2D como alternativa
- [x] Rendimiento medido ([docs/performance.md](docs/performance.md)); `@vue/test-utils` retirado (0 vulnerabilidades)
- [ ] **Aprobación visual del autor** (requisito para empezar la Fase 2.3)
- [ ] _Opcional, a decidir:_ teselas propias (Planetiler/PMTiles) con edificios desde z13 y árboles de OSM

### Prioridad funcional (17/12/2026) — entregas A, B y C 🟡 (entregadas, pendientes de revisión)

Por decisión del autor se pausan las iteraciones estéticas: primero el mapa 2D, la usabilidad y la navegación. El 3D sigue disponible y es reversible, pero desactivado por defecto (`DEFAULT_3D_ON_DESKTOP` en `src/map/camera.ts`).

- [x] **A.** Buscador de las 143 estaciones y las 10 líneas (sin acentos ni mayúsculas, parcial, teclado, estado vacío; solo datos locales)
- [x] **A.** Selección de línea desde la lista y desde el mapa: resto atenuado, encuadre, destinos y estaciones en orden con sus ramales; «Toda la red» para volver
- [x] **A.** Selección de estación desde el mapa, el buscador y los diagramas; ficha con líneas, destinos por sentido, correspondencias y secciones de horarios y foto marcadas como pendientes
- [x] **A.** «Ir hasta aquí» desde la ficha (el 18/12/2026 se retira «Salir desde aquí»: el origen se elige en el planificador)
- [x] **B.** Motor de itinerarios v1 sobre las 108 variantes del GTFS: directos y con transbordo en la misma estación, alternativas, casos sin ruta y misma estación; etiquetado como itinerario teórico
- [x] **B.** Diagrama vertical del itinerario (Git Graph) e itinerario dibujado en el mapa con el resto atenuado
- [x] **C.** Chevrones animados en el sentido del viaje (capa WebGL), por tramo y en el color de su línea; parada sin ruta, con la página oculta y con movimiento reducido; medidos
- [ ] Revisión del autor
- [x] Transbordos a pie (L10) solo con una fuente oficial → Entrega D

### Fase 2.3 — Interacción (resto)

- [ ] Filtros metro/tranvía
- [ ] Estado en la URL (`/planificar?de=…&a=…`)
- [ ] Revisión con lector de pantalla

### Revisión visual y de navegación (17/12/2026) 🟡 (entregada, pendiente de revisión)

Capturas antes/después, soluciones y resultados: [docs/revision-navegacion/](docs/revision-navegacion/README.md).

- [x] Modo oscuro eliminado: selector, estado, persistencia, variables, paletas, traducciones y pruebas
- [x] Líneas agrupadas en Metro y Tranvía; en el mapa, dos grosores de trazo continuo
- [x] Vista de línea sin la sección «Destinos»
- [x] Estaciones seleccionables por símbolo, nombre, fila del panel y fila del itinerario, con prioridad sobre la línea
- [x] Modelo de dirección y señalización (`src/domain/signage.ts`) e instrucciones de andén
- [x] Líneas como cintas continuas (datos `r2` + capas WebGL propias); sin escalones ni grietas en toda la red
- [x] Cápsulas de correspondencia con un punto por línea
- [ ] **Aprobación del autor**
- [ ] Confirmar en el andén qué carteles conservan nombres antiguos (SOURCES.md §7 bis)
- [ ] Medir el coste de las capas nuevas en un móvil real

### Entrega D — Conexiones a pie ✅ (aprobada el 17/12/2026)

Datos, fuentes y criterio: [docs/data/conexiones-peatonales.md](docs/data/conexiones-peatonales.md). Capturas y resultados en `docs/entrega-d/` (carpeta local, no versionada).

- [x] Registro con fuentes, fechas y exclusiones (`data/manual/transfers.json`); datos `r3`, sin cambios en la geometría ferroviaria
- [x] Xàtiva – Alacant (tiempo oficial), Bailén – Alacant y Pl. Espanya – Alacant (tiempo estimado)
- [x] Planificador con tramos a pie: la L10 deja de estar aislada
- [x] Mapa, diagrama, ficha de estación, vista de línea y leyenda; animación distinta de la del tren
- [x] **Aprobación del autor**
- [x] Cierres, horario y condiciones tarifarias preparados como datos (Entrega E); se aplican en la Entrega F

### Fase 2.4 — Diagramas ferroviarios

- [x] Primera versión del diagrama vertical por línea (carril, nodos, ramales como grupos, correspondencias); pulsar una estación la encuadra
- [ ] Ramificaciones dibujadas como bifurcaciones del carril
- [x] Plano esquemático interactivo integrado en la aplicación (ver más abajo), pendiente de la aprobación del autor

### Fase 2.5 — Auditoría de la red

- [ ] Validación de datos, rendimiento (incluido el coste de la red a zoom amplio, ver performance.md), accesibilidad, diseño y pruebas

## Fase 3 — Información operativa

### Entrega E — Horarios y próximas salidas (17/12/2026) ✅ (aprobada)

Datos, reglas y comprobaciones: [docs/data/horarios.md](docs/data/horarios.md). Capturas y resultados en `docs/entrega-e/` (carpeta local, no versionada).

- [x] Importación de `trips`, `stop_times` y `calendar_dates`: un archivo por estación (datos `r4`), descargado al abrir su ficha
- [x] Día de servicio, horas > 24:00, Europe/Madrid y cambio de hora
- [x] Próximas salidas en las 143 estaciones: línea, modo, destino real del viaje, hora y minutos restantes, que se actualizan con la ficha abierta
- [x] Filtros por línea y dirección; horario de otra fecha; primer y último servicio
- [x] Estados: sin más salidas, sin servicio, fuera de vigencia, carga y error con reintento
- [x] Contraste con el GTFS original, salida a salida, en 10 estaciones y 13 fechas
- [x] Disponibilidad y condiciones tarifarias de las conexiones a pie, listas para la Entrega F
- [x] Modelo de vías y andenes, sin datos ([docs/data/vias-y-andenes.md](docs/data/vias-y-andenes.md))
- [ ] **Aprobación del autor**

### Resto de la fase

- [ ] Fotografías reales de Wikimedia Commons con licencia compatible y registro de autoría
- [ ] Resolución sobre el servicio «salidas-metro» según la investigación pendiente
- [ ] Avisos de estación cerrada (Fallas: Xàtiva y Colón), que el GTFS no recoge
- [ ] **Vías y andenes.** Empezar por Alboraia Palmaret con las fotos del autor. Solo asignaciones verificadas

## Fase 3.5 — Planificador y navegación animada (Entrega F, hecha el 18/12/2026, pendiente de aprobación)

Diseño técnico: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) («Planificador y navegación animada», «Implementado (v2)»).

**Estado (18/12/2026):**

- Hecho: puntos 1, 3, 5, 6, 9 y 10. Del 2, 4 y 8 ya estaba hecho todo lo necesario: las entradas, el dibujo, los chevrones y su rendimiento no cambian.
- Revisión (18/12/2026):
  - Itinerarios compartidos por enlace.
  - Vista previa voluntaria del recorrido (punto 7) en el mapa y el plano.
  - Etiquetas de las alternativas, sin duplicados.
  - Registro de incidencias, vacío mientras no haya ninguna oficial ([docs/data/incidencias.md](docs/data/incidencias.md)).
  - Validación ampliada.
- Pendiente de datos externos:
  - Tiempos de transbordo verificados: los 2 min son una estimación.
  - Horarios de servicios especiales (Fira València).

1. Motor de rutas RAPTOR sobre el GTFS (servicios, variantes, calendarios y correspondencias del GTFS); la infraestructura OSM solo dibuja el trayecto.
2. Origen y destino entre las 143 estaciones desde el mapa, el buscador, el diagrama de línea, la ficha de estación y el panel del planificador; intercambio.
3. Itinerarios dependientes de fecha y hora; alternativas (más rápido, menos transbordos, otras razonables); casos sin servicio, misma estación, servicios nocturnos y destinos parciales.
4. Mapa del trayecto: solo el tramo recorrido, con el color de cada línea, contorno, chevrones animados que avanzan sobre la geometría real en el sentido del viaje (se invierten al intercambiar), nodos de las estaciones recorridas, origen y destino diferenciados, resto atenuado.
5. Transbordos: estación destacada, número de la siguiente línea y su destino; diferencia entre ir a bordo y cambiar de servicio. Transbordos a pie: hechos en la Entrega D; falta aplicar el mínimo de transbordo, los 20 min de revalidación y los cierres (`walkStatus`) a los horarios.
6. Panel de resultados: resumen (salida, llegada, duración, transbordos, paradas, líneas, esperas, destino de cada tren) y diagrama vertical del itinerario; estaciones intermedias plegables; pulsar una estación la encuadra. Horarios siempre «programados».
7. Cámara: encuadre suave del itinerario, sin mover la cámara después; vista previa voluntaria que recorre el trayecto (no es seguimiento de un tren).
8. Rendimiento de la animación medido antes de elegir implementación; reposo sin animación; parada al cerrar, al ocultar la página, sin capa visible o en modo ligero; flechas estáticas con `prefers-reduced-motion`.
9. Móvil: buscador accesible, selección sencilla de origen y destino, pantalla del planificador con resultados y diagrama, y el recorrido en el mapa con la barra de selección.
10. Pruebas con rutas reales.

## Revisión de interfaz y rediseño móvil (18/12/2026, pendiente de aprobación)

Pedida por el autor antes de aprobar el plano y empezar la Entrega F. Sin cambios en el motor de planificación ni en la lógica de horarios.

- [x] Números de línea siempre en blanco; placas con el color oficial o su variante accesible (≥ 4,5:1), un solo cálculo (`domain/plate.ts`), tabla en DESIGN.md
- [x] Panel de próximas salidas claro: lista en papel con filetes, placa compacta, icono de modo, minutos tabulares a la derecha
- [x] Ficha de estación con una sola acción, «Ir hasta aquí», a todo el ancho y con acento de línea cuando procede; sin origen, el cursor espera en el campo Origen
- [x] Móvil sin panel inferior: mapa a pantalla completa, barra flotante (Líneas, Planificar, Mapa / Plano), pantallas completas para líneas, planificador, ficha, futuro y «Acerca de», barra de selección al pie, historial del sistema
- [x] Teléfono en horizontal con la interfaz móvil; objetivos de 44 px; `interactive-widget=resizes-content`
- [x] Pruebas: placas (unitarias) y 8 escenarios móviles (Playwright); capturas antes/después en `docs/movil/`
- [ ] Revisión del autor en escritorio y móvil
- [ ] Comprobación en un iPhone y un Android reales (ver ARCHITECTURE §8 sexies, limitaciones)

## Plano esquemático interactivo (integrado, pendiente de aprobación)

Segunda vista de la red junto al mapa geográfico. Diseño técnico: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8 quinquies. **Prioridad del autor (17/12/2026):** va antes que la Entrega F. Entrega E aprobada el 17/12/2026. Etapa 1 (composición estática) aprobada como punto de partida el 18/12/2026. **Etapa 2 hecha, pendiente de su aprobación:** el plano es una vista de la aplicación (selector Mapa / Plano, en el lugar del antiguo 2D/3D) y la página provisional `plano.html` se ha retirado. Puntos 1 a 6 hechos.

1. Disposición propia de las 143 estaciones (`data/manual/schematic.json`), validada contra los datos actuales.
2. Plano vectorial en SVG + Vue 3: 10 líneas, ramales, correspondencias y conexiones a pie.
3. Zoom (rueda, botones, pellizco, teclado), desplazamiento con límites, encuadre de la red completa, selección por símbolo, nombre y área táctil.
4. Estado compartido con el mapa: cambiar de vista no borra ni recalcula el itinerario, la estación ni la línea.
5. Itinerario destacado con flechas de dirección animadas, transbordos, tramos a pie y trenes que circulan por vía de otra línea (`cross-track`).
6. Móvil, teclado y lector de pantalla.
7. Zonas tarifarias: hecho (18/12/2026). _Preparado, sin datos todavía:_ vías y andenes verificados y ampliaciones 2030–2050 irán como capas propias del plano, cada una con su fuente.

## Navegación, fichas de estación y plano tarifario (18/12/2026, pendiente de aprobación)

Pedida tras la prueba del autor en un iPhone. Sin cambios en el motor de planificación ni en la lógica de horarios.

- [x] **Navegación.** Selector de estaciones del planificador corregido en iOS Safari; botón «Buscar trayecto» (desactivado hasta tener dos estaciones válidas y distintas; en el móvil cierra el teclado y la pantalla y encuadra el trayecto); avión junto a Aeroport, por identificador, en mapa, plano, buscador, ficha, listas, diagramas e instrucciones; una línea elegida en el móvil va directa al mapa o al plano; «Siguiente parada» retirado de la interfaz (sigue en el modelo).
- [x] **Plano.** Tres estados de cámara (inicial cercano a València, red completa y selección), botón «Volver a la vista inicial», capa propia de zonas tarifarias A, B, A·B y + con leyenda y control «Zonas tarifarias».
- [x] **Fichas.** Foto real con autoría y licencia (108 de 143), municipio y modo, zona, descripción propia en tres idiomas, dirección con fuente (9 de 143), «Ir hasta aquí», salidas y conexiones; estructura preparada para vías y andenes verificados.
- [x] Pruebas: 261 unitarias, 60 de Playwright (escritorio, Android emulado y WebKit iPhone 15). Capturas en `docs/revision-fichas/`.
- [ ] Revisión del autor en escritorio y en un iPhone real.
- [ ] Fotos pendientes (35) y direcciones: completar solo con fuentes abiertas.

## Rediseño del plano esquemático y tarifario (18/12/2026, pendiente de aprobación)

Pedido tras revisar el plano: composición y zonas con el plano zonal de FGV (FGV-01/2026) como referencia visual, sin usarlo como fondo. Solo la representación esquemática: ni el motor de planificación ni el mapa geográfico cambian.

- [x] **Composición vertical nueva.** Todas las coordenadas de `schematic.json` rehechas: Llíria arriba a la izquierda, L4 al noroeste, Bétera arriba en el centro, Rafelbunyol a la derecha, Empalme uniendo los ramales del norte, núcleo Benimaclet–Alameda–Colón–Xàtiva, costa a la derecha, L10 al sureste, Riba-roja y Aeroport a la izquierda y la L1 en vertical hasta Castelló. El ramal de Fira València se añadió después como servicio especial (sección siguiente).
- [x] **Zonas como grandes áreas.** A (amarillo, filo ocre) y B (azul, filo azul) ocupan el plano y se solapan por transparencia, sin rayas; + es un recinto vertical para Aeroport con placas 3 y 5, nombre, avión y un «+» grande. Letras grandes en los espacios libres. Capas separadas: áreas, filos, letras, líneas, conexiones a pie, estaciones, nombres, itinerario, chevrones.
- [x] **Comprobado.** Prueba unitaria: cada punto de cada estación cae exactamente en las áreas de su zona del GTFS y lejos de los bordes; Playwright lo repite sobre el dibujo. 266 pruebas unitarias y 60 de Playwright. Capturas en `docs/revision-plano/`.
- [ ] Aprobación del autor.

## Fira València, estación con servicio especial (18/12/2026, pendiente de aprobación)

Parada de la L4 que no está en el GTFS y solo tiene servicio en algunos eventos de Feria Valencia. Se añade aparte, sin tocar el GTFS ni el motor de planificación.

- [x] **Datos verificados.** Registro propio `data/manual/special-stations.json`, ampliable a otras estaciones especiales: servicio (nota de la Generalitat, 25/10/2026), zona A y B (plano zonal FGV-01/2026), posición y ramal (OSM, contrastado con Wikidata), foto de Commons con licencia. Sin horarios, frecuencias ni fechas: `schedule: null`.
- [x] **Plano.** Ramal desde la L4 entre À Punt y Vicent Andrés Estellés (lado del empalme real), doble trazo azul de la L4 con el interior blanco, esquina redondeada, círculo, placa 4 y nombre sin halo. Leyenda «Servicio especial durante eventos». En el área A y B.
- [x] **Mapa.** Ramal sobre la vía de OSM con el mismo doble trazo, parada y nombre; se atenúa con el resto fuera de foco.
- [x] **Interacción.** Buscador, ficha con foto, descripción y el aviso «Servicio especial…», selección por círculo o nombre, sincronía mapa–plano, visible al elegir la L4 y en su lista de estaciones.
- [x] **Planificador.** Fuera de los itinerarios ordinarios; si se elige como origen o destino, aviso y búsqueda desactivada.
- [x] **Comprobado.** 143 estaciones del GTFS intactas + 1 especial; pruebas unitarias nuevas, prueba de Playwright nueva, `data:validate` sin errores. Capturas en `docs/revision-fira/`.
- [ ] Aprobación del autor.

## Fase 4 — Valencia del futuro

1. `projects.json` con todos los proyectos publicados, con fuente por proyecto y estado sin exagerar.
2. Selector de horizonte Red actual / 2030 / 2050 (escenarios, no fechas garantizadas).
3. Capas con estilos por estado (continua / discontinua / punteada) y precisión.
4. Fichas de proyecto, incluidas las de proyectos sin geometría.
5. Comparación entre escenarios (alternancia y, si aporta, vista dividida).

## Fase 5 — Funcionalidades avanzadas

1. Simulación ferroviaria opcional, etiquetada como estimación.
2. Favoritos (estaciones y líneas, `localStorage`).
3. Histórico de la red.
4. Estación más cercana; base de PWA; otras mejoras justificadas.

## Fase 6 — Auditoría y publicación

1. Optimización final; auditorías Impeccable (visual), accesibilidad (WCAG 2.2 AA), rendimiento (mediciones reales documentadas).
2. Cobertura de pruebas unitarias del dominio y E2E de los flujos principales.
3. README profesional, capturas, créditos.
4. Preparación de producción en Vercel (sin desplegar sin autorización).

## Después (arquitectura preparada, no comprometido)

Histórico de ampliaciones · incidencias oficiales (si hay fuente) · proveedor de tiempo real (si hay acceso autorizado).
