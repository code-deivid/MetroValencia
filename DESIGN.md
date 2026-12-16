---
name: MetroVLC Explorer
description: Cartografía 3D de Valencia y su red de Metrovalencia; la ciudad es papel y marfil, el color pertenece a las vías.
colors:
  paper: '#fbfaf7'
  paper-raised: '#ffffff'
  paper-sunk: '#f3f0e8'
  ink: '#1a1c1f'
  ink-2: '#57544e'
  ink-3: '#6c6861'
  rule: '#e3dfd6'
  rule-strong: '#cfc9bd'
  warn: '#8a5b0b'
  warn-wash: '#f6ecd7'
  danger: '#a3271c'
  paper-night: '#1b1e22'
  paper-raised-night: '#23272c'
  paper-sunk-night: '#15181b'
  ink-night: '#edeae3'
  ink-2-night: '#b3b0a9'
  ink-3-night: '#8f8c86'
  rule-night: '#2f343a'
  rule-strong-night: '#40464d'
  warn-night: '#e2b45e'
  warn-wash-night: '#33291a'
  danger-night: '#ef8a7d'
  map-ground: '#eeebe3'
  map-water: '#b8cbd5'
  map-park: '#d6e3c7'
  map-road-major: '#ffffff'
  map-road-major-casing: '#ddd7ca'
  map-building-low: '#efece6'
  map-building-high: '#fcfbf8'
  map-label-place: '#3c3a36'
  map-label-road: '#77726a'
  map-label-halo: '#f6f4ee'
  map-light: '#fffbf5'
  map-ground-night: '#1b1e22'
  map-water-night: '#0d1720'
  map-park-night: '#1c2b22'
  map-road-major-night: '#363b42'
  map-building-low-night: '#2c2b29'
  map-building-high-night: '#4f4a43'
  map-label-place-night: '#e2ded5'
  map-label-road-night: '#959aa1'
  map-light-night: '#fff1de'
  network-lane-halo: '#fdfcf9'
  network-station-fill: '#ffffff'
  network-station-stroke: '#1a1c1f'
  network-lane-halo-night: '#111316'
  network-station-fill-night: '#1b1e22'
  network-station-stroke-night: '#edeae3'
typography:
  title:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '1.375rem'
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: '-0.01em'
  headline:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: 1.45
  body-strong:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 600
    lineHeight: 1.3
  label:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '0.8125rem'
    fontWeight: 500
    lineHeight: 1.45
  caption:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.45
  micro:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '0.6875rem'
    fontWeight: 400
    lineHeight: 1.5
  brand:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '1.0625rem'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.005em'
  map-label:
    fontFamily: 'Noto Sans Regular'
    fontSize: '11px'
    fontWeight: 400
  plate:
    fontFamily: 'Barlow Condensed, Barlow, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '0.01em'
  station-label:
    fontFamily: 'Noto Sans Regular / Noto Sans Bold'
    fontSize: '11px → 14px'
rounded:
  plate: '3px'
  inner: '4px'
  control: '6px'
  panel: '10px'
  pill: '999px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '20px'
  '6': '24px'
  '8': '32px'
  '10': '40px'
components:
  button-primary:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.paper}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '38px'
  button-quiet:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '38px'
  icon-button:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    size: '40px'
  icon-button-sm:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    size: '32px'
  segmented:
    backgroundColor: '{colors.paper-sunk}'
    rounded: '{rounded.control}'
    padding: '2px'
  segmented-option:
    backgroundColor: 'transparent'
    textColor: '{colors.ink-2}'
    typography: '{typography.label}'
    rounded: '{rounded.inner}'
    padding: '0 12px'
    height: '32px'
  segmented-option-selected:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.inner}'
    height: '32px'
  search-input:
    backgroundColor: '{colors.paper-sunk}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '0 36px'
    height: '38px'
  search-input-focus:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
  nav-tab:
    backgroundColor: 'transparent'
    textColor: '{colors.ink-2}'
    typography: '{typography.body}'
    padding: '0 12px'
  nav-tab-active:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    typography: '{typography.body-strong}'
  header:
    backgroundColor: '{colors.paper}'
    height: '52px'
  side-panel-left:
    backgroundColor: '{colors.paper}'
    width: '320px'
  side-panel-right:
    backgroundColor: '{colors.paper}'
    width: '380px'
  map-control-group:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    width: '40px'
  bottom-sheet:
    backgroundColor: '{colors.paper}'
    rounded: '{rounded.panel}'
  menu-list:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    padding: '4px'
  empty-state-tile:
    backgroundColor: '{colors.paper-sunk}'
    textColor: '{colors.ink-2}'
    rounded: '{rounded.control}'
    size: '32px'
  map-card:
    backgroundColor: '{colors.paper-raised}'
    rounded: '{rounded.panel}'
    padding: '24px'
---

# Design System: MetroVLC Explorer

> Registrado a partir del producto construido al cerrar la Fase 1 (16/12/2026). Los tokens del frontmatter son normativos y salen de `src/styles/themes.scss` y `src/map/style/palettes.ts`; los valores del tema oscuro de la interfaz y de la cartografía llevan el sufijo `-night`. Las extensiones (sombras, movimiento, puntos de corte, poses de cámara) viven en `.impeccable/design.json`.

## Overview

**Creative North Star: "La maqueta y la señalética"**

Valencia es una maqueta silenciosa de papel cálido y volúmenes marfil, y la interfaz es señalética ferroviaria colocada a lo largo de sus bordes. El mapa ocupa la pantalla: los paneles se apoyan en los cantos (izquierdo 320 px, derecho 380 px) como paneles sólidos de papel con un filete de 1 px, y la cámara reserva su espacio con `padding` en lugar de quedar tapada. La superficie es de modo Operate: la ambición está en la precisión y el oficio, no en el espectáculo.

La interfaz es solo tinta. Ningún control, estado ni acento usa color saturado; el color queda libre para las líneas ferroviarias, que llegarán en la Fase 2 con sus colores oficiales del GTFS. El tema oscuro no invierte los paneles: es una cartografía nocturna propia, con suelo grafito, agua casi negra azulada y edificios de piedra cálida iluminados por una luz de farola.

El gesto firma es la transición 2D⇄3D: un único movimiento de cámara con salida exponencial de 700 ms en el que la inclinación y los edificios suben juntos; con movimiento reducido, es instantáneo. Rechazos confirmados: rejillas de tarjetas, mosaicos de cifras, cristal esmerilado flotando sobre el mapa, gradientes decorativos.

**Key Characteristics:**

- Mapa a sangre; paneles sólidos anclados al canto con filete de 1 px.
- Interfaz monocroma de tinta sobre papel; color reservado a las vías.
- Barlow como única familia de interfaz, autoalojada; etiquetas del mapa en Noto Sans.
- Ciudad 3D marfil que crece desde el suelo entre z13,3 y z14.
- Noche propia: grafito, agua casi negra, piedra cálida, luz #fff1de.
- Movimiento de salida exponencial; hoja móvil que sigue el dedo 1:1.

## Colors

Papel cálido y tinta casi negra en claro; grafito y marfil en oscuro. Sin color de marca: el único acento de interacción es la propia tinta.

### Primary

- **Tinta de imprenta** (ink #1a1c1f / ink-night #edeae3): texto principal, iconos, botón primario relleno, subrayado de la pestaña activa, anillo de foco, aguja norte de la brújula, nodo de la marca. Es el acento de interacción: nunca se confunde con una línea porque no es un color.

### Neutral

- **Papel** (paper #fbfaf7 / paper-night #1b1e22): cabecera, paneles laterales, hoja inferior.
- **Papel elevado** (paper-raised #ffffff / paper-raised-night #23272c): lo que flota sobre el mapa (grupos de controles, menús, desplegable de búsqueda, tarjetas de error del mapa) y la opción seleccionada de un control segmentado.
- **Papel hundido** (paper-sunk #f3f0e8 / paper-sunk-night #15181b): pozos de controles segmentados, campo de búsqueda, aviso del panel Acerca de y la loseta del estado vacío.
- **Tinta segunda** (ink-2 #57544e / ink-2-night #b3b0a9): texto de apoyo, pestañas inactivas, opciones segmentadas en reposo, pie de datos y aro del estado pendiente.
- **Tinta tercera** (ink-3 #6c6861 / ink-3-night #8f8c86): marcadores de posición, pistas de teclado, controles deshabilitados, mitad sur de la aguja. En claro cumple AA (≈4,8:1) incluso sobre papel hundido.
- **Filete** (rule #e3dfd6 / rule-night #2f343a): todos los bordes de 1 px.
- **Filete marcado** (rule-strong #cfc9bd / rule-strong-night #40464d): hover del campo de búsqueda, botón discreto, asa de la hoja, barras de desplazamiento.
- **Lavados de tinta**: hover 5 %, pulsado 9 %, seleccionado 7 % de tinta en claro (6 / 11 / 9 % en oscuro); selección de texto al 14 % (20 % en oscuro). No son colores, son tinta diluida.

### Estado

- **Aviso** (warn #8a5b0b sobre warn-wash #f6ecd7; warn-night #e2b45e sobre warn-wash-night #33291a): solo para avisos reales (datos caducados, fuente caída). En la Fase 1 no lo usa ningún componente.
- **Error** (danger #a3271c / danger-night #ef8a7d): reservado a errores; sin uso actual.

### Cartografía

- **Suelo** (map-ground #eeebe3): papel cálido urbano, con residencial, industrial y rural a un paso de distancia (#eae6dd, #e7e4dc, #ebe9e0).
- **Agua** (map-water #b8cbd5): Mediterráneo desaturado; rótulos de agua en Noto Sans cursiva #5d7686.
- **Parques y Jardín del Turia** (map-park #d6e3c7): verde suave; bosque #cddcbd.
- **Viario**: principal blanco con casco #ddd7ca; secundario #fbf9f4 con casco #e6e1d6.
- **Edificios 3D** (map-building-low #efece6 → map-building-high #fcfbf8): interpolados por altura de 0 a 60 m; los altos atrapan más luz. Opacidad 0,94, gradiente vertical, luz anclada al mapa desde el suroeste (posición 1,4 / 210° / 38°, intensidad 0,34, color map-light #fffbf5).
- **Noche**: suelo grafito (map-ground-night #1b1e22, igual que el papel nocturno, para que panel y mapa sean una misma lámina), agua casi negra azulada (map-water-night #0d1720), parques #1c2b22, viario #363b42, edificios de piedra cálida (map-building-low-night #2c2b29 → map-building-high-night #4f4a43) bajo luz cálida (map-light-night #fff1de, intensidad 0,4).
- **Posición del usuario**: punto de tinta con halo de tinta al 14 % (16 % en oscuro). Tampoco es color.
- **Red ferroviaria** (Fase 2.2): cada línea en su color aprobado del GTFS. Bajo cada carril, un halo de papel (network-lane-halo #fdfcf9 / #111316) que separa carriles vecinos y los despega de la ciudad. Cuando el color no llega a 3:1 sobre el suelo, el contorno del carril usa un tono más oscuro (claro: L1, L6, L7, L8, L9, L10) o más claro (oscuro: L4) del mismo color, calculado (`contrastingShade`). El relleno conserva siempre el color aprobado. Estaciones en papel elevado (#ffffff / #1b1e22) con trazo de tinta.

### Named Rules

**The Vía Rule.** El color saturado pertenece solo a las líneas ferroviarias. La interfaz es solo tinta: brújula en ink e ink-3, estado pendiente como aro hueco de ink-2, loseta vacía en papel hundido con filete. Si un elemento de la interfaz pide color, la respuesta es peso, tamaño o un filete.

**The Aviso Real Rule.** `warn` existe para avisos reales y solo para ellos. «Pendiente», «cargando» o «sin datos todavía» no son avisos: se dicen con texto llano y tinta.

**The Color Aprobado Rule.** El relleno de un carril es exactamente el color aprobado de su línea; el contraste se gana con el contorno y el halo, nunca alterando el relleno.

**The Noche Propia Rule.** El tema oscuro es otra cartografía, no un filtro: cada valor nocturno se elige por sí mismo y el suelo nocturno coincide con el papel nocturno.

## Typography

**Display Font:** ninguna distinta (la jerarquía sale de peso y tamaño)
**Body Font:** Barlow 400/500/600/700 (con system-ui, sans-serif), autoalojada vía @fontsource
**Label/Mono Font:** Noto Sans Regular, Bold e Italic, solo en las etiquetas del mapa base (glifos de OpenFreeMap)

**Character:** Barlow viene de la señalética de carretera: grotesca de lectura rápida, algo estrecha y sin adorno, que se lee como un rótulo de andén. Noto Sans en el mapa base queda neutra y por debajo de la interfaz.

### Hierarchy

- **Title** (600, 1.375rem/22 px, 1,15, −0,01em): título de panel («Red», «Planificar»), con `text-wrap: balance`.
- **Headline** (600, 1.125rem/18 px): título de tarjeta sobre el mapa (error de teselas, contexto WebGL perdido).
- **Body** (400, 0.9375rem/15 px, 1,45): texto base de la aplicación y pestañas de navegación (500 en reposo, 600 activa).
- **Body strong** (600, 15 px, 1,3): título del estado vacío.
- **Label** (500, 0.8125rem/13 px): controles segmentados, menús, leyenda de la red, cuerpos secundarios (máx. 34ch en estados vacíos); 600 en botones y títulos de sección.
- **Caption** (400, 0.75rem/12 px): pie de estado de datos, pistas de teclado (600).
- **Micro** (400, 0.6875rem/11 px, 1,5): atribución del mapa.
- **Brand** (17 px, «MetroVLC» 700 en tinta + «Explorer» 400 en tinta segunda).
- **Placa de línea** (Barlow Condensed 700, 15 px, cifras tabulares): número de línea sobre su color con el color de texto del GTFS, esquina `plate` de 3 px y filete interior de tinta al 12 %.
- **Nombres de estación** (Noto Sans; Bold en intercambiadores y cabeceras): tinta del tema con halo de papel; aparecen por rango: correspondencias desde z10, cabeceras desde z11,5, estaciones compartidas o de bifurcación desde z12,5 y el resto desde z13,2.
- **Etiquetas de mapa** (Noto Sans): barrios y lugares en tinta de mapa #3c3a36 con halo 1,5; calles #77726a con halo 1,4; ciudad en Bold 14→19 px.

### Named Rules

**The Una Familia Rule.** La interfaz usa Barlow. Barlow Condensed (`--font-plate`) existe solo para las placas de línea; no se usa en ningún otro texto.

**The Cifra Tabular Rule.** Toda cifra que cambia o se compara (horas, minutos, coordenadas, fechas de datos) usa `font-variant-numeric: tabular-nums` (clase `.tabular`).

## Layout

Lienzo de mapa a sangre bajo una cabecera de 52 px; los paneles se superponen anclados a los cantos y la cámara recibe su ancho como `padding`, de modo que el encuadre nunca queda debajo de un panel. Ritmo en base 4 px (4, 8, 12, 16, 20, 24, 32, 40); el margen interior de los paneles es de 20 px.

- **Escritorio (≥ 1024 px):** cabecera en rejilla marca · búsqueda (12–26 rem) · pestañas · herramientas (idioma, tema, información). Panel izquierdo de 320 px, plegable con la tecla «[» o su botón; al plegarse aparece un botón flotante arriba a la izquierda. Panel derecho de contexto de 380 px, solo con selección; Escape lo cierra. Controles del mapa abajo a la derecha, 32 px sobre el borde inferior y desplazándose con el panel derecho. Vista inicial en 3D: inclinación 54°, rumbo 106°, zoom 14,05 sobre Ciutat Vella mirando al Turia, la Ciutat de les Arts y el puerto.
- **Tableta (768–1023 px):** misma estructura de paneles; la cabecera comprime la rejilla. Vista inicial en 2D.
- **Móvil (< 768 px):** cabecera compacta (marca, búsqueda, menú). Los dos paneles se convierten en la hoja inferior con tres posiciones: asomada de 100 px (asa, pestañas de sección y fila de estado de datos), media (50 % del alto disponible) y completa. Controles compactos arriba a la derecha, sin botones de zoom. Vista inicial 2D al norte, zoom 12,4, toda la ciudad.
- Puntos de corte: 768, 1024 y 1440 px.

### Named Rules

**The El Mapa Manda Rule.** Ningún panel tapa el mapa: todo lo que ocupa un canto se descuenta del encuadre de la cámara.

## Elevation & Depth

Híbrido sobrio. Lo que se apoya en un canto es plano: cabecera y paneles laterales solo llevan filete de 1 px. Lo que flota sobre el mapa se eleva con una sombra cálida y difusa (`shadow-raised`) más un filete de 1 px; la hoja inferior lleva su propia sombra hacia arriba. La profundidad real la pone la ciudad: extrusiones con gradiente vertical, luz direccional y niebla al horizonte.

### Shadow Vocabulary

- **Elevado** (`0 1px 2px rgb(40 34 22 / 0.08), 0 4px 14px rgb(40 34 22 / 0.08)`; en oscuro `0 1px 2px rgb(0 0 0 / 0.3), 0 6px 18px rgb(0 0 0 / 0.32)`): grupos de controles, menús, desplegable de búsqueda, tarjetas sobre el mapa, botón de reabrir panel.
- **Hoja** (`0 -2px 6px rgb(40 34 22 / 0.06), 0 -10px 30px rgb(40 34 22 / 0.1)`; en oscuro con negro al 25 / 35 %): solo la hoja inferior.
- **Segmento** (`0 1px 2px rgb(0 0 0 / 0.08)` sobre filete): la opción seleccionada de un segmentado y la pestaña activa compacta.

### Named Rules

**The Papel Apoyado Rule.** Lo anclado a un canto no lleva sombra; solo flota, y se sombrea, lo que está sobre el mapa.

## Shapes

Esquinas casi cuadradas, de rótulo: 6 px en controles, campos y menús; 4 px en elementos interiores (opciones de segmentado, elementos de menú, tecla de atajo); 10 px en la hoja inferior y en tarjetas sobre el mapa. `plate` (3 px) queda reservado a las placas de línea de la Fase 2. Los bordes son siempre filetes de 1 px dibujados como `box-shadow` interior o exterior, no como `border` que altere la caja, salvo en los cantos de panel y cabecera. Los nodos son círculos; la marca dibuja dos carriles que se bifurcan desde un nodo, en trazo de 2,4 con remate redondo.

## Components

Tranquilos y precisos: tinta sobre papel, estados por lavado de tinta, sin color.

### Buttons

- **Shape:** esquina de control (6 px), alto 38 px.
- **Primary:** relleno de tinta con texto de papel, Barlow 600 13 px, 16 px de margen lateral.
- **Quiet:** transparente con filete marcado interior de 1 px.
- **Icon button:** 40 × 40 px (32 px en la variante pequeña), icono Lucide de 18 px con trazo 1,75; hover lavado al 5 %, pulsado al 9 % y escala 0,96, `aria-pressed` al 7 %.
- **Hover / Focus:** el hover solo existe con puntero fino; el foco es un contorno de tinta de 2 px separado 2 px. Pulsación: escala 0,97 en 120 ms con salida exponencial.

### Chips

- **Segmented control:** pozo de papel hundido con filete y 2 px de margen; opción en reposo en tinta segunda 500, seleccionada en papel elevado, tinta 600, filete y sombra de segmento. Variante pequeña de 28 px de alto y 12 px de texto. Se usa para Todo/Metro/Tranvía, 2D/3D y las pestañas compactas.

### Cards / Containers

- **Paneles laterales:** papel, filete en el canto interior, se deslizan solo por `transform` en 280 ms con salida exponencial.
- **Tarjeta sobre el mapa:** papel elevado, esquina de 10 px, 24 px de margen, filete y sombra elevada; máximo 22 rem.
- **Estado vacío:** loseta de 32 px en papel hundido con filete de 1 px e icono en tinta segunda, título en Body strong y cuerpo en Label tinta segunda.

### Inputs / Fields

- **Search:** papel hundido con filete, 38 px, esquina de 6 px, icono de lupa a la izquierda y tecla «/» a la derecha en escritorio. Hover: filete marcado. En móvil el texto sube a 16 px para evitar el zoom de iOS.
- **Focus:** pasa a papel elevado, filete de tinta y halo de 3 px de lavado seleccionado.

### Navigation

- **Pestañas de cabecera:** Barlow 15 px, tinta segunda 500 en reposo, tinta 600 activa, con un subrayado de tinta de 2 px que crece desde el centro en 280 ms.
- **Móvil:** las mismas secciones como segmentado compacto dentro de la hoja asomada.
- **Menú:** lista en papel elevado con filete y sombra; el elemento marcado lleva un punto de tinta de 8 px y peso 600; aparece en 150 ms con escala 0,97.

### Map Controls

Pila abajo a la derecha en escritorio: segmentado 2D/3D, brújula, grupo de zoom (+/−) y grupo de restablecer, localizar y pantalla completa. Cada grupo es una columna de botones de 40 px en papel elevado con filetes entre botones, esquina de 6 px y sombra elevada. La aguja de la brújula es tinta al norte y tinta tercera al sur. En móvil la pila es compacta, arriba a la derecha y sin zoom.

### Bottom Sheet

Hoja no modal en papel, esquinas superiores de 10 px, asa de 36 × 5 px en filete marcado. Sigue el dedo 1:1 y al soltar proyecta la velocidad (180 ms) para elegir la posición más cercana; se asienta en 500 ms con la curva de cajón `cubic-bezier(0.32, 0.72, 0, 1)`. El asa también se acciona con un toque y con teclado.

### Data Status

Fila de pie con un punto de 8 px en tinta segunda y el estado en texto llano con la fecha de cada fuente («Horarios del 14/12/2026 · Vías del 15/12/2026»), más el enlace a fuentes y licencias en tinta 600 subrayada. Mientras carga o si falla, el punto es un aro hueco (trazo 1,5 px): sigue siendo tinta, no `warn`.

### Line List

Lista no interactiva de las 10 líneas en el panel de red (la selección llega en la Fase 2.3): placa, destinos principales en Label 500 («Bétera – Castelló»; los ramales se separan con « / ») y el modo (Metro / Tranvía) en Caption tinta segunda. Sustituye al estado vacío «Red pendiente de importar». Si los datos fallan, estado vacío con botón de reintento.

### Railway Network

La red se dibuja como en un plano de ferrocarril sobre la geometría real de OSM, con la gramática de Git Graph:

- **Carriles paralelos.** En los tramos compartidos cada línea ocupa su carril, desplazado `offset × separación(z)` a un lado de la vía. El orden se decide donde las líneas se separan: la que gira a la izquierda va a la izquierda, para que no se crucen. Al entrar o salir de un tramo compartido el carril cambia de posición en escalones a lo largo de 140 m, no de golpe. Dos haces de líneas distintas sobre vías paralelas a menos de 22 m se apartan entre sí.
- **Capas.** Halo de papel, contorno (color o su tono contrastado) y relleno del color aprobado, más estrecho que el contorno. Los números de línea bajos se pintan encima.
- **Túnel.** Mismo carril con el relleno mezclado al 45 % hacia el halo y más estrecho (deja un 30 % de contorno a cada lado, frente al 22 % en superficie): se lee como una línea hueca, sin rayas que ensucien la vista general.
- **Escala por zoom** (ancho / separación / halo, en px): z10 2,4 / 3,1 / 1,0 · z14 4,6 / 6,0 / 1,5 · z18 8,2 / 10,8 / 2,3.
- **Estaciones.** Círculo de papel elevado con trazo de tinta (radio 0,9 × separación). Donde paran varias líneas, una cápsula atraviesa sus carriles, perpendicular a la vía; los intercambiadores llevan trazo más grueso. Cuando los andenes de una estación están separados (Àngel Guimerà, Benimaclet…), un enlace de tinta une los nodos.
- **Ciudad 3D.** Los carriles van sobre los edificios planos y bajo los extruidos; una copia translúcida (60 %) por encima de los edificios mantiene legible el recorrido en 3D. Estaciones y nombres quedan siempre por encima de todo.

### Brand Mark

SVG propio de 28 px: tronco y rama en trazo de tinta con un nodo relleno y dos huecos, junto a «MetroVLC» 700 y «Explorer» 400 en tinta segunda. Nunca se usa el logotipo oficial de Metrovalencia/FGV.

### Camera Motion

Todo movimiento programado de cámara usa salida exponencial: 2D⇄3D 700 ms, encuadre de ciudad 1000 ms, norte 450 ms, zoom 220 ms. Los edificios 3D son sólidos y crecen desde el suelo con la altura interpolada por zoom entre z13,3 y z14; no hay reescrituras de pintura por fotograma. Con `prefers-reduced-motion` toda duración de cámara es 0 ms y las transiciones de la interfaz quedan en 1 ms.

## Do's and Don'ts

### Do:

- **Do** reservar el color saturado a las líneas ferroviarias y acompañar siempre ese color del número de línea.
- **Do** expresar estado e interacción con tinta: lavados de 5 / 9 / 7 %, peso 600, aro hueco de ink-2 para lo pendiente.
- **Do** anclar los paneles a los cantos (320 px izquierda, 380 px derecha) y descontarlos del encuadre de la cámara.
- **Do** dibujar los bordes como filetes de 1 px en `rule` y sombrear solo lo que flota sobre el mapa.
- **Do** mantener las esquinas en 4 / 6 / 10 px.
- **Do** usar salida exponencial en cámara y paneles, y 0 ms de cámara con movimiento reducido.
- **Do** usar cifras tabulares para horas, minutos, coordenadas y fechas.

### Don't:

- **Don't** usar ámbar ni `warn` para «pendiente», «cargando» o «sin datos todavía»; `warn` es solo para avisos reales.
- **Don't** colorear controles, brújula, iconos o estados vacíos.
- **Don't** usar Barlow Condensed fuera de las placas de línea.
- **Don't** alterar el color aprobado de una línea para ganar contraste: se gana con contorno y halo.
- **Don't** dibujar segmentos rectos entre estaciones como si fueran vía.
- **Don't** usar el logotipo ni la marca gráfica oficial de Metrovalencia/FGV.
- **Don't** poner cristal esmerilado, rejillas de tarjetas, mosaicos de cifras ni gradientes decorativos sobre el mapa.
- **Don't** invertir los paneles para el tema oscuro; la noche es su propia cartografía.
- **Don't** animar la pintura de los edificios por fotograma ni hacer saltar los edificios: crecen con el zoom.
