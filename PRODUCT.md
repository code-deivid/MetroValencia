# Product

<!-- impeccable:product-schema 1 -->

> Proyecto independiente y **no oficial**. No está afiliado a FGV ni a Metrovalencia.
> Estado: Fase 2.2-R (revisión artística). Hechos confirmados por el autor el 16/12/2026 y el 17/12/2026; lo no confirmado se marca como _[abierto]_.

## Platform

web

## Stack

Fijado por el autor (no delegado): Vue 3 (Composition API, `<script setup lang="ts">`), TypeScript estricto, Vite, Vue Router, Pinia (solo donde esté justificado), SCSS + CSS custom properties, MapLibre GL JS, OpenFreeMap como proveedor cartográfico inicial, GeoJSON, GTFS, Lucide Icons, Vitest, ESLint + Prettier, Playwright. Despliegue en Vercel. Sin framework CSS ni biblioteca de componentes. Sin motores 3D adicionales (Three.js, CesiumJS).

Detalle técnico y justificación de dependencias: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Users

1. **Usuario habitual del metro y el tranvía** (Valencia y área metropolitana). Situación típica: en la calle o camino de una estación, con el móvil en una mano y prisa. Trabajo: saber cuándo sale el próximo tren desde _su_ estación, en _su_ sentido, y cómo llegar a otra estación con transbordos.
2. **Visitante o usuario ocasional**. No conoce la red. Trabajo: entender qué línea le lleva a dónde, encontrar la estación más cercana y orientarse geográficamente.
3. **Aficionado al ferrocarril y persona interesada en la ciudad**. En escritorio, con tiempo. Trabajo: explorar trazados reales, ramales, tramos compartidos, y comparar la red actual con los proyectos de expansión 2030–2050.
4. **Revisor de portfolio** (técnico o de diseño). Evalúa la calidad cartográfica, la arquitectura y el rigor con los datos.

Prioridad cuando la utilidad y la exhibición entran en conflicto: **equilibrado por contexto** (decisión del autor). En escritorio la vista inicial es 3D suave; en móvil es 2D con el foco en la consulta (buscador y próximas salidas).

## Product Purpose

MetroVLC Explorer es una aplicación cartográfica interactiva de la red de Metrovalencia (metro y tranvía) construida sobre datos oficiales abiertos. Permite explorar las líneas sobre su trazado geográfico real, consultar fichas de estación con horarios programados y próximas salidas, planificar trayectos con transbordos y visualizar los proyectos de expansión publicados oficialmente.

Éxito significa:

- Un usuario encuentra su estación y la próxima salida en su sentido en menos de 10 segundos desde que abre la aplicación.
- Ningún dato se presenta con más certeza de la que tiene: lo programado se etiqueta como programado, lo simulado como simulado, lo aproximado como aproximado.
- La aplicación funciona en un móvil modesto (modo 2D, bajo rendimiento) sin perder funciones de consulta.

## Positioning

No es una copia de la web oficial ni un mapa esquemático estático. Su mecanismo diferencial es la **unión entre geografía real y lógica de diagrama**: cada línea se dibuja sobre su trazado GTFS real, con los tramos compartidos resueltos lado a lado, y al mismo tiempo se lee como un diagrama de ramas y nodos (inspirado en Git Graph) en el panel lateral. A esto se suma la comparación temporal entre la red actual y los horizontes de planificación 2030 y 2050, con el grado de certeza de cada proyecto siempre visible.

## Operating Context

- Uso móvil en movimiento (consulta rápida, una mano, sol directo, conexión irregular).
- Uso de escritorio para exploración, comparación de escenarios y planificación.
- Los datos de horarios caducan: el GTFS vigente es válido del 13/12/2026 al 30/06/2027 y FGV lo actualiza con frecuencia de hasta mensual. La aplicación debe mostrar la vigencia de los datos.
- Zona horaria de referencia: Europe/Madrid, con cambios de horario de verano e invierno.

## Capabilities and Constraints

**Confirmado (alcance total, por fases; ver [ROADMAP.md](ROADMAP.md)):**

- Mapa geográfico 2D/3D de Valencia y su área metropolitana (MapLibre, edificios `fill-extrusion` progresivos).
- Líneas sobre trazado real, estaciones como nodos, intercambiadores diferenciados, tramos compartidos sin solapamiento.
- Panel de líneas con filtros, selección y diagrama vertical tipo Git Graph.
- Ficha de estación, en este orden: fotografía real con autoría y licencia, nombre oficial, municipio y modo, líneas, zona tarifaria, descripción breve redactada a partir de datos con fuente, dirección (si una fuente abierta la publica), «Ir hasta aquí», salidas programadas y conexiones. Lo que no tiene fuente no aparece; la falta de foto se dice.
- Sección «Valencia del futuro» con selector Red actual / 2030 / 2050.
- Planificador de trayectos dependiente de horarios (RAPTOR sobre el servicio GTFS; la geometría OSM solo dibuja el resultado), entre cualquiera de las 143 estaciones del GTFS. Fira València (L4), con servicio solo en algunos eventos y fuera del GTFS, aparece en el buscador, la ficha, el plano y el mapa, pero no entra en los itinerarios ordinarios: el planificador avisa en su lugar. Origen y destino desde el mapa, el buscador, el diagrama de línea, la ficha de estación («Ir hasta aquí») y el panel del planificador, donde se elige o cambia el origen, con intercambio. Resultado en el mapa (solo el tramo recorrido, chevrones animados en el sentido del viaje, transbordos destacados, resto atenuado) y en un panel con resumen, alternativas y diagrama vertical del itinerario; en móvil, una pantalla propia y, al ver el recorrido, una barra de resumen sobre el mapa. Diseño técnico: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8 bis.
- Simulación opcional de trenes interpolados desde horarios, siempre etiquetada como estimación.
- Idiomas: castellano (por defecto), valenciano, inglés.

**Restricciones firmes:**

- No se inventan datos oficiales, coordenadas, geometrías, retrasos, posiciones ni incidencias.
- No hay tiempo real verificable a día de hoy: solo horarios programados. La arquitectura admite un proveedor en directo futuro.
- El servicio `geoportal.valencia.es/geoportal-services/api/v1/salidas-metro` existe pero no está documentado ni tiene condiciones de uso explícitas. Decisión del autor: **investigar más** antes de decidir; mientras tanto no se consume. Ver [SOURCES.md](SOURCES.md).
- Fotografías: **solo Wikimedia Commons** con licencia compatible, registro de autor, licencia y origen. Sin imágenes generadas por IA presentadas como reales.
- El GTFS se descarga manualmente (el NAP exige sesión). El autor lo proporcionará.
- Sin commits ni despliegues sin autorización explícita del autor.

**Dirección artística (17/12/2026):** la referencia principal es [docs/references/metrovlc-referencia-visual.webp](docs/references/metrovlc-referencia-visual.webp): maqueta urbana blanca y luminosa, verdes naturales, Mediterráneo claro, líneas gruesas con casco blanco por encima de la ciudad, estaciones con anillo del color de la línea y nombres en placas, interfaz blanca con paneles flotantes. Es una referencia de estilo, no de datos: su trazado, sus horarios, su logotipo y su fotografía no se copian. Auditoría y límites del motor: [docs/revision-2-2R/](docs/revision-2-2R/README.md).

**Navegación (17/12/2026):** cabecera con identidad propia, secciones Mapa / Planificador / Valencia del futuro, buscador global de estaciones, idioma e información. Panel izquierdo para la red (las 10 líneas con visibilidad y selección; diagrama vertical de la línea elegida). Panel derecho para la estación o el trayecto. Controles flotantes discretos (2D/3D, horizonte, zoom, brújula, ubicación, encuadre inicial, pantalla completa). Lo que aún no funciona se oculta o se marca como pendiente; nunca se muestran fotos, horarios ni datos ficticios como reales.

**Prioridad funcional (17/12/2026):** antes que más estética, el mapa 2D, la búsqueda, la selección y los itinerarios. El 3D se mantiene, reversible, pero desactivado por defecto. El planificador v1 calculaba itinerarios teóricos sobre las secuencias de paradas del GTFS. Desde la Entrega F (18/12/2026) calcula sobre los viajes programados, a una fecha y hora: espera, salida, llegada, transbordos, destino real de cada tren, último servicio y calendario (festivos y excepciones incluidos). Todo se presenta como horario programado, nunca como tiempo real. El itinerario teórico solo queda como respaldo si los horarios no cargan, y entonces se dice. La L10 no comparte estación con el resto de la red: se une a ella por tres conexiones a pie reconocidas por FGV o la Generalitat ([docs/data/conexiones-peatonales.md](docs/data/conexiones-peatonales.md)). No se añade ninguna por cercanía, y un tiempo estimado se presenta como estimado. Vista esquemática alternativa: documentada como futuro (ROADMAP, Fase 2.4).

**Orientación en el andén (17/12/2026):** el itinerario tiene que responder sin dudas a qué línea tomar, si es metro o tranvía, en qué dirección, cuál es la siguiente parada, dónde bajar y dónde hacer transbordo. La dirección es el destino del servicio concreto que llega a la estación del usuario; si varios destinos sirven, se muestran por separado. No se indican andenes, vías, lados ni accesos mientras no haya una fuente verificada. El modo oscuro se retiró por decisión del autor.

**Horarios (17/12/2026):** cada ficha muestra las próximas salidas programadas, el horario de cualquier fecha publicada y el primer y último servicio. Es horario oficial del GTFS, nunca información en directo, y la ficha lo dice siempre. Cada hora es la de un viaje concreto. Si no hay servicio o la fecha no está publicada, se dice. Detalle: [docs/data/horarios.md](docs/data/horarios.md).

**Vías y andenes (futuro):** se mostrarán solo con una fuente verificada (señalización fotografiada o publicación de FGV). No se deducen del sentido ni de OpenStreetMap. Sin prueba, se omiten. Modelo: [docs/data/vias-y-andenes.md](docs/data/vias-y-andenes.md).

**Zonas tarifarias (18/12/2026):** el plano muestra las zonas A y B como grandes áreas que se solapan por transparencia, y la zona + de Aeroport en un recinto propio, como capa aparte, con leyenda y un control para ocultarla; la ficha dice la zona de cada estación. No se muestran precios ni se recomiendan billetes.

**Móvil propio (18/12/2026, pendiente de aprobación):** el móvil no es el escritorio encogido. El mapa ocupa la pantalla; líneas, planificador y fichas se abren como pantallas completas que vuelven al mapa con su flecha o con el botón atrás del sistema, y lo seleccionado queda resumido al pie. Las placas de línea llevan siempre el número en blanco y las próximas salidas son una lista clara, sin superficies oscuras. Diseño: DESIGN.md («Pantallas del móvil», «Placas de línea») y [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8 sexies.

**Plano esquemático (integrado el 18/12/2026, pendiente de aprobación):** la red se ve como mapa geográfico o como plano interactivo, con la misma selección y el mismo itinerario en las dos vistas. Tendrá identidad propia y se construirá con los datos actuales: el plano oficial es solo una referencia de composición. Diseño: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8 quinquies.

**Abierto:**

- _[abierto]_ Dominio y nombre definitivo en Vercel.
- _[abierto]_ Si se solicita a FGV o al Ayuntamiento acceso autorizado a datos en tiempo real.

## Brand Commitments

- Nombre: **MetroVLC Explorer**, con logotipo propio.
- Identificación visible como proyecto independiente y no oficial. No se usa el logotipo ni la marca gráfica de Metrovalencia/FGV.
- Los colores de línea son los oficiales (dato funcional, no marca); siempre acompañados del número de línea.
- Denominaciones oficiales de estaciones, sin traducirlas.

## Evidence on Hand

- GTFS oficial «Metro de Valencia» (FGV) en el NAP: 143 paradas, 153 rutas, 11.904 viajes, con geometrías, accesibilidad y tarifas según los metadatos. _Pendiente de recibir; su contenido real no se ha analizado todavía._
- Capa «FGV Estaciones» (Ajuntament de València, CC BY 4.0): 143 estaciones de toda la red con código, nombre, tipo y línea. Verificado por consulta directa el 16/12/2026.
- Capa «FGV Bocas» (CC BY 4.0): accesos desde la calle, **solo término municipal de València**.
- Wikimedia Commons: unas 108 categorías de estaciones de Metrovalencia (recuento del 16/12/2026; la cobertura fotográfica real por estación está por verificar).
- Plan de Expansión 2030–2050 (14/12/2026) y Plan de Actuaciones FGV 2026–2030: descripciones textuales, **sin geometrías publicadas**.

Ausencias que no deben rellenarse con invenciones: geometrías de proyectos futuros, fechas de apertura, presupuestos por proyecto, accesos fuera de València ciudad, datos en tiempo real.

## Product Principles

1. **El mapa es el producto.** Toda la interfaz está al servicio de leerlo y manipularlo; nada decorativo compite con él.
2. **La certeza siempre visible.** Cada dato lleva su naturaleza: oficial, programado, estimado, aproximado o en estudio.
3. **Consulta primero en movimiento, exploración en profundidad en reposo.** El móvil prioriza la respuesta rápida; el escritorio, la comparación y el detalle.
4. **Datos actualizables sin tocar la interfaz.** El canal de importación es el único lugar donde entra información oficial.
5. **Accesible por diseño.** Ninguna información depende solo del color ni solo del mapa.

## Accessibility & Inclusion

Objetivo WCAG 2.2 AA. Navegación completa por teclado, foco visible, `prefers-reduced-motion`, alternativa textual al mapa (listas y buscador accesibles para todas las líneas y estaciones), identificación de líneas por número además de color, contraste suficiente. Un solo tema, claro, que no depende de la preferencia del sistema.
