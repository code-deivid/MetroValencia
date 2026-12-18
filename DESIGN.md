---
name: MetroVLC Explorer
description: Cartografía 3D de Valencia y su red de Metrovalencia; la ciudad es una maqueta blanca y luminosa, el color pertenece a las vías.
colors:
  paper: '#ffffff'
  paper-raised: '#ffffff'
  paper-sunk: '#f4f4f1'
  ink: '#17181a'
  ink-2: '#55565a'
  ink-3: '#6b6c70'
  rule: '#e8e7e3'
  rule-strong: '#d5d4cf'
  warn: '#8a5b0b'
  warn-wash: '#f6ecd7'
  danger: '#a3271c'
  map-ground: '#f2f1ed'
  map-water: '#9fd3ef'
  map-park: '#b3d995'
  map-road-major: '#ffffff'
  map-road-major-casing: '#d9d6cf'
  map-building-low: '#f3f2ef'
  map-building-high: '#ffffff'
  map-label-place: '#2f2f2d'
  map-label-road: '#7a776f'
  map-label-halo: '#f7f7f4'
  map-light: '#ffffff'
  map-water-edge: '#7cbfe2'
  map-grass: '#c2e2a6'
  map-label-district: '#55534e'
  network-lane-halo: '#ffffff'
  network-station-fill: '#ffffff'
  network-station-stroke: '#2e3034'
  network-station-plate: '#ffffff'
typography:
  title:
    fontFamily: 'Barlow, system-ui, sans-serif'
    fontSize: '1.375rem'
    fontWeight: 700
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
    fontFamily: 'Noto Sans Bold'
    fontSize: '11px → 14px'
rounded:
  plate: '3px'
  inner: '4px'
  control: '8px'
  panel: '14px'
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
    backgroundColor: 'ink 7 %'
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
  mobile-screen:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
  mobile-toolbar-button:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    height: '44px'
  selection-bar:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.panel}'
    height: '60px'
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

> Registrado a partir del producto construido al cerrar la Fase 1 (16/12/2026) y revisado en la Fase 2.2-R y en la revisión de navegación (17/12/2026, [docs/revision-navegacion/](docs/revision-navegacion/README.md)), con la referencia artística [docs/references/metrovlc-referencia-visual.webp](docs/references/metrovlc-referencia-visual.webp). Los tokens del frontmatter son normativos y salen de `src/styles/theme.scss` y `src/map/style/palettes.ts`. Hay un solo tema, claro (decisión del autor, 17/12/2026). Las extensiones (sombras, movimiento, puntos de corte, poses de cámara) viven en `.impeccable/design.json`.

## Overview

**Creative North Star: "La maqueta blanca y la señalética"**

Valencia es una maqueta de arquitectura blanca y luminosa (verdes naturales, Mediterráneo claro, volúmenes blancos bajo luz alta) y la red de Metrovalencia se dibuja encima en sus colores, como un plano ferroviario. La interfaz es señalética blanca colocada a lo largo de los bordes. El mapa ocupa la pantalla: los paneles se apoyan en los cantos (izquierdo 320 px, derecho 380 px) separados del mapa por una sombra suave, y la cámara reserva su espacio con `padding` en lugar de quedar tapada. La superficie es de modo Operate: la ambición está en la precisión y el oficio, no en el espectáculo.

La navegación y los controles son tinta. El único color de la interfaz es el de la línea seleccionada (decisión del autor, 17/12/2026): cuando el usuario elige una línea, su selección se tiñe de ese color, nunca de un color de marca. Existe un único tema, claro: la preferencia de color del sistema no cambia nada (`color-scheme: only light`).

El gesto firma es la transición 2D⇄3D: un único movimiento de cámara con salida exponencial de 700 ms en el que la inclinación y los edificios suben juntos; con movimiento reducido, es instantáneo. Rechazos confirmados: rejillas de tarjetas, mosaicos de cifras, cristal esmerilado flotando sobre el mapa, gradientes decorativos.

**Key Characteristics:**

- Mapa a sangre; paneles blancos anclados al canto con sombra suave.
- Interfaz de tinta sobre blanco; color reservado a las vías y a la línea seleccionada.
- Barlow como única familia de interfaz, autoalojada; etiquetas del mapa en Noto Sans.
- Ciudad 3D blanca que crece desde el suelo entre z14 y z14,4; la red siempre por encima.
- Un solo tema, claro, sea cual sea la preferencia del sistema.
- Movimiento de salida exponencial; en el móvil, pantallas que entran de lado sobre un mapa quieto.

## Colors

Blanco y tinta casi negra. Sin color de marca: el acento de interacción es la tinta, y la selección toma el color de la línea seleccionada.

### Primary

- **Tinta de imprenta** (ink #17181a): texto principal, iconos, botón primario relleno, opción activa del conmutador Mapa / Plano, botón «Ir hasta aquí» sin línea en juego, anillo de foco, aguja norte de la brújula, nodo de la marca. Es el acento de interacción: nunca se confunde con una línea porque no es un color.

### Neutral

- **Papel** (paper #ffffff): cabecera, paneles laterales, pantallas del móvil.
- **Papel elevado** (paper-raised #ffffff): lo que flota sobre el mapa (grupos de controles, menús, desplegable de búsqueda, tarjetas de error del mapa) y la opción seleccionada de un control segmentado.
- **Papel hundido** (paper-sunk #f4f4f1): pozos de controles segmentados, campo de búsqueda, aviso del panel Acerca de y la loseta del estado vacío.
- **Tinta segunda** (ink-2 #55565a): texto de apoyo, pestañas inactivas, opciones segmentadas en reposo, pie de datos y aro del estado pendiente.
- **Tinta tercera** (ink-3 #6b6c70): marcadores de posición, pistas de teclado, controles deshabilitados, mitad sur de la aguja. Cumple AA (≈4,8:1) incluso sobre papel hundido.
- **Filete** (rule #e8e7e3): todos los bordes de 1 px.
- **Filete marcado** (rule-strong #d5d4cf): hover del campo de búsqueda, botón discreto, barras de desplazamiento.
- **Lavados de tinta**: hover 5 %, pulsado 9 %, seleccionado 7 % de tinta; selección de texto al 14 %. No son colores, son tinta diluida.

### Estado

- **Aviso** (warn #8a5b0b sobre warn-wash #f6ecd7): solo para avisos reales (datos caducados, fuente caída). En la Fase 1 no lo usa ningún componente.
- **Error** (danger #a3271c): reservado a errores; sin uso actual.

### Cartografía

- **Suelo** (map-ground #f2f1ed): casi blanco, con residencial, industrial y rural a un paso (#f0efea, #ebeae6, #eef0e6).
- **Agua** (map-water #9fd3ef): Mediterráneo claro y luminoso, con línea de costa map-water-edge #7cbfe2 que da borde a la costa, el puerto y el cauce; rótulos en Noto Sans cursiva #2f7fa8.
- **Verdes**: parques y Jardín del Turia map-park #b3d995, césped map-grass #c2e2a6, bosque #9dcd80, cultivos #e7ecd6. Verdes naturales y saturados: solo donde OSM tiene vegetación; no se añaden árboles.
- **Viario**: principal y secundario blancos con casco #d9d6cf / #e4e2dc; el viario menor aparece desde z14.
- **Edificios 3D** (map-building-low #f3f2ef → map-building-high #ffffff): interpolados por altura; opacidad 1, gradiente vertical, luz alta anclada al mapa (posición 1,5 / 215° / 52°, intensidad 0,62, blanca). Desde z14 (OpenFreeMap no trae edificios antes) y con altura completa en z14,4. Sin color de cubierta ni oclusión ambiental: MapLibre 6.22 no los implementa.
- **Rótulos**: lugares #2f2f2d, barrios map-label-district #55534e (12→16 px, sin versales), calles #7a776f; la ciudad en versales espaciadas; monumentos y museos destacados en cursiva desde z14,8.
- **Posición del usuario**: punto de tinta con halo de tinta al 14 %. Tampoco es color.
- **Red ferroviaria**: cada línea en su color aprobado del GTFS, con un borde fino de un tono más oscuro del mismo color, calculado para llegar a 3:1 sobre el suelo (`contrastingShade`), y un casco blanco (network-lane-halo #ffffff) que la despega de la ciudad. El relleno conserva siempre el color aprobado. Estaciones blancas: las de una línea, con anillo de su color; las de varias, con trazo de tinta #2e3034 y un punto por línea. Nombres en placas network-station-plate (#ffffff) con sombra suave.

### Named Rules

**The Vía Rule.** El color saturado pertenece solo a las líneas ferroviarias. La interfaz es tinta: brújula en ink e ink-3, estado pendiente como aro hueco de ink-2, loseta vacía en papel hundido. La única excepción es la selección de una línea, que se tiñe del color de esa línea (desde la Fase 2.3). Si otro elemento de la interfaz pide color, la respuesta es peso, tamaño o un filete.

**The Aviso Real Rule.** `warn` existe para avisos reales y solo para ellos. «Pendiente», «cargando» o «sin datos todavía» no son avisos: se dicen con texto llano y tinta.

**The Color Aprobado Rule.** El relleno de un carril es exactamente el color aprobado de su línea; el contraste se gana con el contorno y el halo, nunca alterando el relleno.

**The Un Solo Tema Rule.** No hay modo oscuro, ni selector, ni variables, ni paletas preparadas para él. Las preferencias que sí se respetan son las de accesibilidad: movimiento reducido y modo ligero.

## Typography

**Display Font:** ninguna distinta (la jerarquía sale de peso y tamaño)
**Body Font:** Barlow 400/500/600/700 (con system-ui, sans-serif), autoalojada vía @fontsource
**Label/Mono Font:** Noto Sans Regular, Bold e Italic, solo en las etiquetas del mapa base (glifos de OpenFreeMap)

**Character:** Barlow viene de la señalética de carretera: grotesca de lectura rápida, algo estrecha y sin adorno, que se lee como un rótulo de andén. Noto Sans en el mapa base queda neutra y por debajo de la interfaz.

### Hierarchy

- **Title** (700, 1.375rem/22 px, 1,15, −0,01em): título de panel («Red de Metrovalencia»), con icono a la izquierda y subtítulo opcional en Label tinta segunda; `text-wrap: balance`.
- **Headline** (600, 1.125rem/18 px): título de tarjeta sobre el mapa (error de teselas, contexto WebGL perdido).
- **Body** (400, 0.9375rem/15 px, 1,45): texto base de la aplicación y pestañas de navegación (500 en reposo, 600 activa).
- **Body strong** (600, 15 px, 1,3): título del estado vacío.
- **Label** (500, 0.8125rem/13 px): controles segmentados, menús, leyenda de la red, cuerpos secundarios (máx. 34ch en estados vacíos); 600 en botones y títulos de sección.
- **Caption** (400, 0.75rem/12 px): pie de estado de datos, pistas de teclado (600).
- **Micro** (400, 0.6875rem/11 px, 1,5): atribución del mapa.
- **Brand** (17 px, «MetroVLC» 700 en tinta + «Explorer» 400 en tinta segunda).
- **Placa de línea** (Barlow Condensed 700, 15 px, cifras tabulares): número **siempre en blanco** (#ffffff) sobre el color de su línea, o sobre su variante accesible cuando el blanco no alcanza 4,5:1, salvo la excepción documentada de la L1 (ver «Placas de línea»). Esquina `plate` de 3 px, sin filete.
- **Nombres de estación** (Noto Sans Bold): tinta sobre una placa redondeada blanca con sombra suave, que se estira con el texto; aparecen por rango: correspondencias desde z10, cabeceras desde z12,2, estaciones compartidas o de bifurcación desde z13,4 y el resto desde z14,3. La placa y el texto aparecen juntos: nunca hay placas vacías.
- **Etiquetas de mapa** (Noto Sans): lugares #2f2f2d, barrios #55534e (12→16 px), calles #7a776f, con halo; ciudad en Bold versal espaciada 14→21 px.

### Named Rules

**The Una Familia Rule.** La interfaz usa Barlow. Barlow Condensed (`--font-plate`) existe solo para las placas de línea; no se usa en ningún otro texto.

**The Cifra Tabular Rule.** Toda cifra que cambia o se compara (horas, minutos, coordenadas, fechas de datos) usa `font-variant-numeric: tabular-nums` (clase `.tabular`).

## Layout

Lienzo de mapa a sangre bajo una cabecera de 52 px; los paneles se superponen anclados a los cantos y la cámara recibe su ancho como `padding`, de modo que el encuadre nunca queda debajo de un panel. Ritmo en base 4 px (4, 8, 12, 16, 20, 24, 32, 40); el margen interior de los paneles es de 20 px.

- **Escritorio (≥ 1024 px):** cabecera en rejilla marca │ secciones (con icono; solo icono por debajo de 1200 px) · búsqueda (14–26 rem, a la derecha) · herramientas (idioma, información). Panel izquierdo de 320 px, plegable con la tecla «[» o su botón; al plegarse aparece un botón flotante arriba a la izquierda. Panel derecho de contexto de 380 px, solo con selección; Escape lo cierra. Conmutador Mapa / Plano flotando arriba a la izquierda del mapa (el 2D/3D queda interno), junto al canto del panel (o junto al botón de reabrir panel). Controles del mapa abajo a la derecha, 32 px sobre el borde inferior y desplazándose con el panel derecho. Vista inicial en 3D: inclinación 58°, rumbo 16°, zoom 14,6 sobre Ciutat Vella, con el Turia cruzando el encuadre.
- **Tableta (768–1023 px):** misma estructura de paneles; la cabecera comprime la rejilla. Vista inicial en 2D.
- **Móvil (< 768 px, y también un teléfono en horizontal: alto ≤ 520 px y ancho < 1024 px):** sin panel inferior permanente. El mapa (o el plano) ocupa toda la pantalla bajo una cabecera compacta (marca, búsqueda, menú «⋯»). Encima del mapa flota una barra de 44 px: «Líneas» y «Planificar» a la izquierda, Mapa / Plano a la derecha (por debajo de 360 px los dos botones quedan solo con icono). Los controles, de 44 px, van en columna a la derecha bajo esa barra, sin zoom en el mapa (se pellizca). Las líneas, el planificador, la ficha de estación, «Valencia del futuro» y «Acerca de» se abren como **pantallas completas** (ver «Pantallas del móvil»). Lo seleccionado se resume en una **barra de selección** al pie. Vista inicial 2D al norte, zoom 12,4, toda la ciudad.
- Puntos de corte: 768, 1024 y 1440 px.

### Named Rules

**The El Mapa Manda Rule.** Ningún panel tapa el mapa: todo lo que ocupa un canto se descuenta del encuadre de la cámara.

## Elevation & Depth

Híbrido sobrio. La cabecera lleva filete de 1 px; los paneles laterales se separan del mapa con una sombra suave de panel (`shadow-panel`). Lo que flota sobre el mapa se eleva con una sombra difusa (`shadow-raised`); las pantallas del móvil no llevan sombra: tapan el mapa entero. La profundidad real la pone la ciudad: extrusiones con gradiente vertical, luz direccional y niebla al horizonte.

### Shadow Vocabulary

- **Panel** (`0 0 1px rgb(20 24 30 / 0.12), 0 8px 28px rgb(20 24 30 / 0.08)`): paneles laterales.
- **Elevado** (`0 1px 2px rgb(20 24 30 / 0.06), 0 6px 20px rgb(20 24 30 / 0.1)`): grupos de controles, menús, desplegable de búsqueda, tarjetas sobre el mapa, botón de reabrir panel.
- **Segmento** (`0 1px 2px rgb(0 0 0 / 0.08)` sobre filete): la opción seleccionada de un segmentado y la pestaña activa compacta.

### Named Rules

**The Papel Apoyado Rule.** La sombra dice qué está sobre el mapa: suave y ancha en los paneles anclados, más marcada en lo que flota. Nunca cristal esmerilado.

## Shapes

Esquinas suaves: 8 px en controles, campos y menús; 4 px en elementos interiores (opciones de segmentado, elementos de menú, tecla de atajo); 14 px en la barra de selección del móvil, los grupos de controles y las tarjetas sobre el mapa; píldora en las placas de nombre de estación. `plate` (3 px) queda reservado a las placas de línea. Los bordes son siempre filetes de 1 px dibujados como `box-shadow` interior o exterior, no como `border` que altere la caja, salvo en los cantos de panel y cabecera. Los nodos son círculos; la marca dibuja dos carriles que se bifurcan desde un nodo, en trazo de 2,4 con remate redondo.

## Components

Tranquilos y precisos: tinta sobre blanco, estados por lavado de tinta; el único color es el de la línea seleccionada.

### Buttons

- **Shape:** esquina de control (8 px), alto 38 px.
- **Primary:** relleno de tinta con texto de papel, Barlow 600 13 px, 16 px de margen lateral.
- **Quiet:** transparente con filete marcado interior de 1 px.
- **Icon button:** 40 × 40 px (32 px en la variante pequeña), icono Lucide de 18 px con trazo 1,75; hover lavado al 5 %, pulsado al 9 % y escala 0,96, `aria-pressed` al 7 %.
- **Hover / Focus:** el hover solo existe con puntero fino; el foco es un contorno de tinta de 2 px separado 2 px. Pulsación: escala 0,97 en 120 ms con salida exponencial.

### Chips

- **Segmented control:** pozo de papel hundido con filete y 2 px de margen; opción en reposo en tinta segunda 500, seleccionada en papel elevado, tinta 600, filete y sombra de segmento. Variante pequeña de 28 px de alto y 12 px de texto. Variante de contraste (conmutador Mapa / Plano flotante en escritorio; en el móvil, la variante normal de 44 px dentro de la barra flotante): pozo en papel elevado con sombra, opción seleccionada rellena de tinta con texto de papel. Se usa para Mapa / Plano, Próximas / Por día (44 px al tacto) y las preferencias; los filtros Todo/Metro/Tranvía vuelven en la Fase 2.3, cuando funcionen.

### Cards / Containers

- **Paneles laterales:** papel blanco con sombra de panel, se deslizan solo por `transform` en 280 ms con salida exponencial.
- **Tarjeta sobre el mapa:** papel elevado, esquina de 14 px, 24 px de margen, filete y sombra elevada; máximo 22 rem.
- **Estado vacío:** loseta de 32 px en papel hundido con filete de 1 px e icono en tinta segunda, título en Body strong y cuerpo en Label tinta segunda.

### Inputs / Fields

- **Search:** papel hundido con filete, 38 px, esquina de 8 px, icono de lupa a la izquierda y tecla «/» a la derecha en escritorio. Hover: filete marcado. En móvil el texto sube a 16 px para evitar el zoom de iOS.
- **Focus:** pasa a papel elevado, filete de tinta y halo de 3 px de lavado seleccionado.

### Navigation

- **Pestañas de cabecera:** píldoras con icono Lucide (Mapa, Planificador, Valencia del futuro) en Barlow 15 px, tinta segunda 500 en reposo, tinta 600 sobre lavado de tinta al 7 % la activa. Por debajo de 1200 px solo el icono (el nombre queda como nombre accesible y como `title`).
- **Móvil:** «Líneas» y «Planificar» en la barra flotante sobre el mapa; «Valencia del futuro» desde el menú «⋯», al principio de la pantalla «Acerca de». Cada pantalla vuelve al mapa con su flecha, con el botón atrás del sistema o con Escape.
- **Menú:** lista en papel elevado con filete y sombra; el elemento marcado lleva un punto de tinta de 8 px y peso 600; aparece en 150 ms con escala 0,97.

### Map Controls

En escritorio, el conmutador Mapa / Plano flota arriba a la izquierda del mapa (variante de contraste) y la pila abajo a la derecha lleva brújula, grupo de zoom (+/−) y grupo de restablecer, localizar y pantalla completa. Cada grupo es una columna de botones de 40 px en papel elevado con filetes entre botones, esquina de 14 px y sombra elevada. La aguja de la brújula es tinta al norte y tinta tercera al sur. En móvil la pila es compacta, de 44 px, a la derecha bajo la barra flotante y sin zoom en el mapa.

### Pantallas del móvil

Cada sección es una pantalla completa en papel elevado sobre el mapa, que sigue ahí detrás con su cámara, su selección y su itinerario. Barra superior de 52 px en papel con flecha de volver (44 × 44 px) y título en Title; cuerpo con desplazamiento propio (`overscroll-behavior: contain`), que nunca arrastra el mapa ni la página; si hay una acción para volver al mapa con algo a la vista («Ver recorrido en el mapa», «Ver en el mapa»), va fija al pie en un botón primario de 44 px a todo el ancho. En horizontal, el contenido se queda en 40 rem centrados. Áreas seguras de iOS por arriba y por abajo.

- **Historial:** la pantalla abierta vive en la URL (`?panel=red|ruta|ficha|futuro|info`), así que el botón atrás del sistema la cierra y volver devuelve el mismo mapa. «Ir hasta aquí» sustituye la ficha por el planificador en el historial: atrás vuelve al mapa, no a una ficha ya resuelta.
- **Foco:** al abrirse, el foco va al título (diálogo modal: cabecera y mapa quedan `inert`). Con «Ir hasta aquí» y sin origen, el cursor espera en el campo Origen cuando la pantalla ha terminado de entrar.
- **Movimiento:** entran desde la derecha y salen por donde entraron, solo con `transform`, en 280 ms con la curva de cajón. Con movimiento reducido, un fundido de 180 ms.

### Selection Bar

Al pie del mapa en el móvil, solo cuando hay algo seleccionado y su pantalla está cerrada: estación (placas y nombre), itinerario (placas de cada tramo o peatón, «Paterna → Colón», «≈ 21 min en tren · 1 transbordo»), línea (placa y terminales) o «Valencia del futuro». Papel elevado, esquina de 14 px, sombra elevada, 60 px de alto; toda la barra reabre su pantalla y la cruz de 48 px la guarda (la estación o la línea se deseleccionan; el itinerario se guarda y se vuelve a explorar). La cámara recibe su alto como `padding`. Sube desde el pie en 280 ms con salida exponencial; con movimiento reducido, solo fundido.

### Data Status

Fila de pie con un punto de 8 px en tinta segunda y el estado en texto llano con la fecha de cada fuente («Horarios del 14/12/2026 · Vías del 15/12/2026»), más el enlace a fuentes y licencias en tinta 600 subrayada. Mientras carga o si falla, el punto es un aro hueco (trazo 1,5 px): sigue siendo tinta, no `warn`.

### Search

Combobox ARIA en la cabecera (atajo `/`) y en los campos del planificador. Resultados al escribir: nombre de la estación con las placas pequeñas de sus líneas; las líneas se encuentran por número («5», «L5», «línea 5»). Flechas, Intro y Escape; botón de borrar; mensaje cuando no hay coincidencias.

### Selection & Focus

Seleccionar una línea atenúa el resto de la red (carriles al 16 %, nodos al 28 %, en 200 ms) y encuadra la línea; el panel muestra su detalle sobre un carril de su color: volver, número y nombre, terminales como texto secundario, modo con su icono, número de estaciones y el diagrama. No hay lista de destinos aparte: los terminales y los ramales ya lo dicen.

Una estación se selecciona igual desde su símbolo, su nombre en el mapa, la fila entera del panel o la fila entera del itinerario (nodo incluido). Lleva un halo de tinta y abre su ficha en el panel derecho (pantalla completa en móvil, que al cerrarse deja la estación en la barra de selección). En el mapa:

- La estación tiene prioridad sobre la línea que pasa por debajo. Orden: parada del itinerario, símbolo bajo el puntero, nombre, símbolo cercano (11 px), línea (8 px). El dibujo no crece: solo el área que responde.
- Al pasar por encima, el cursor es una mano y el símbolo lleva un halo tenue. Los nombres forman parte del área.
- Pulsar el mapa vacío o Escape cierra la ficha.

### Itinerary

En el mapa solo se dibujan los tramos recorridos, cada uno en el color de su línea y 1,55 veces más ancho que un carril. El resto de la red se queda en tono de fondo. El origen es un aro de tinta con un punto; el destino, un disco de tinta con un punto blanco; los transbordos, un aro de tinta. Si los dos andenes del transbordo están en vías separadas, los une una cápsula blanca. Sobre la línea, chevrones «›» en el color del texto de la placa avanzan a 24 px/s en el sentido del viaje: indican dirección, no trenes.

En el panel, cada trayecto dice lo que hace falta en el andén, en el orden en que hace falta:

1. **Qué tomar:** «Sube al tranvía de la Línea 6» (metro o tranvía, nunca «vehículo»).
2. **Dirección**, como un rótulo de andén: banda del color de la línea con el número y el icono del modo en un cuarterón, flecha y el destino en 19 px / 700. Es el elemento de más peso del trayecto. La palabra «Dirección» va fuera de la banda: en L2 y L5 el texto pequeño sobre el color no llega a 4,5:1 (el destino, grande y en negrita, supera 3:1 en las diez líneas).
3. **Siguiente parada**, para confirmar el sentido.
4. **También te sirve:** otros destinos u otras líneas que hacen el mismo trayecto, cada uno en su fila. Nunca unidos por comas en la dirección.
5. **Baja en / Baja y haz transbordo en.** El carril cambia de color en el transbordo; nunca continúa como si el mismo tren cambiara de línea.

**A pie entre dos estaciones.** Es un paso propio, sin color de línea: «Camina por el pasillo subterráneo hasta Alacant», el tiempo y los metros, sobre un carril discontinuo fino de tinta segunda con un peatón. Cada estación conserva su nodo y su nombre («Baja en Xàtiva», «Llegas a pie a Alacant»). Se avisa solo si el tiempo es estimado, si hay que volver a validar o si la recta del mapa no es el recorrido exacto. En el mapa los guiones avanzan a 10 px/s, menos de la mitad que los chevrones; con movimiento reducido quedan quietos. En las opciones, el peatón ocupa el lugar de una placa.

Avisos en tinta segunda solo cuando aportan: nombre antiguo que puede seguir en los carteles, servicio parcial que termina antes del final de la línea, servicio ocasional. Nunca se indican andén, vía, lado ni acceso: no hay fuente verificada.

**Con horarios (Entrega F, 18/12/2026).**

- **Cuándo salir:** bajo los campos de estación, un control segmentado pequeño, «Salir ahora» / «Elegir día y hora». La segunda opción abre dos campos nativos (fecha y hora) en papel hundido de 40 px, con texto de 16 px para que iOS no amplíe la página. La fecha queda limitada a la vigencia publicada.
- **Antes de cualquier hora:** el aviso «Horario programado. … No es información en tiempo real». Si los horarios no cargan, «Itinerario teórico» y el motivo. Debajo, en tinta segunda de 12 px, el momento pedido («Saliendo el viernes, 25 de diciembre desde las 10:00»).
- **Opciones:**
  - Primero «10:08 → 11:28», con la salida en tinta 700 y la llegada en tinta segunda, en cifras tabulares. Debajo, placas, duración y transbordos.
  - Dos etiquetas en píldora: «Último del día» en tinta sólida y el día abreviado («sáb 19») cuando el tren ya es del día siguiente.
- **Resumen:** «salida → llegada» en 18 px / 700, duración total, transbordos y paradas. Debajo, una frase en tinta: cuándo sale el primer tren, «No hay trenes hasta las 05:47» o «Ese día ya no quedan trenes…». Si el paso a pie puede cerrar sin aviso esos días, un recuadro con el icono de advertencia.
- **Diagrama:**
  - Cada estación clave lleva su hora a la derecha, en 15 px / 700 tabular: la salida en el origen y la llegada en los transbordos y en el destino.
  - Cada tren después del primero empieza con su hora de salida y «Espera N min». El primer transbordo en la misma estación explica una vez que los 2 min son una estimación nuestra, sin tiempos de transbordo verificados.
  - Las paradas plegadas llevan la hora del tren en tinta segunda. El tramo a pie dice «De 10:30 a 10:33» y los minutos que se cuentan hasta el siguiente tren.
  - El destino del rótulo es el del tren concreto, así que un servicio parcial se ve como tal.
- Sin animaciones nuevas: los cambios de opción reutilizan el redibujo y los chevrones existentes.

**Revisión de la Entrega F (18/12/2026).**

- **Alternativas:** a la derecha de las horas, píldoras de 12 px / 600 solo cuando la diferencia es real. «Recomendada» lleva el aro de tinta y fondo de papel elevado; «Más rápida» y «Menos transbordos», filete y tinta segunda. Nunca color de línea.
- **Compartir:** botón silencioso «Compartir» (icono y texto) junto a una frase de 12 px que explica qué hará el enlace: con «Salir ahora», calcularlo al abrirlo; con día y hora, el mismo itinerario. «Enlace copiado» sustituye a la frase durante 4 s.
- **Vista previa:** botón silencioso «Ver vista previa» a todo el ancho. En marcha, una tarjeta en papel hundido con «ETAPA 1 DE 2» (12 px / 700), botones de icono de 36 px (pausa o continuar, reiniciar, cerrar; anterior y siguiente con movimiento reducido), la frase de la etapa en 14 px / 600 y siempre «Simulación del recorrido: no indica dónde están los trenes».
  - **Marcador:** un anillo de papel con aro del color de la línea (o tinta a pie y en los extremos) y punto de tinta. A la derecha, un rótulo en píldora de tinta con texto de papel en el mapa y texto con halo en el plano. Es un anillo, nunca un vehículo. En el plano mantiene su tamaño en pantalla al alejarse.
  - **Movimiento:** espera en cada parada y avance por el tramo con ease-in-out. Los demás tramos bajan al 30 % en 200 ms ease-out. Un transbordo se señala con un único pulso del aro (1 s, sin bucle). Con movimiento reducido no hay avance, pulso ni vuelo de cámara.
  - **Móvil:** la hoja se pliega y la tarjeta va sobre la barra de selección.
- **Avisos:** filas con filete y una píldora que dice el tipo: «Aviso confirmado» (tinta sólida) o «Aviso preventivo» (filete). El tipo se dice con palabras, no solo con el color. Debajo, título en 14 px / 600, si el itinerario lo aplica, la fuente con fecha y «Comprobado el…» en 12 px.

### Departure Board

Las próximas salidas de una estación son una **lista clara** dentro de la ficha: papel elevado, filete interior de 1 px y separadores de filete entre filas. Toma la estructura de los teleindicadores de andén (línea, destino, espera), no su aspecto: sin fondo oscuro ni bloques de color a toda altura. El color de la línea vive solo en su placa.

- **Cabecera:** «Hora programada» y la hora de València. Si hoy no circula el horario habitual, una línea lo dice.
- **Fila (56 px):** placa de línea compacta (número blanco) e icono de metro o tranvía en tinta segunda; destino en 15 px / 600 en tinta y hora programada debajo en tinta segunda; a la derecha, los minutos en Barlow Condensed 700 de 28 px con cifras tabulares, el elemento de más peso. Más de una hora: «1 h 07 min» en 20 px. El último de cada línea y sentido se marca.
- **Final del día:** menos filas y la primera salida del siguiente día con servicio.
- **Filtros:** placas de línea con aro de tinta en la elegida y un selector nativo de dirección. Las direcciones se nombran por sus destinos, nunca por una vía.
- **Por día:** fecha con selector nativo, tipo de horario, primero y último por dirección y una fila plegable por hora. Las horas pasada la medianoche llevan su rótulo.
- **Pie:** fecha de publicación y «No es información en directo».
- **Movimiento:** una vez por minuto como mucho. El tren que sale se desvanece en 180 ms y el resto sube en 280 ms, solo con `transform` y `opacity`. Los minutos cambian sin animación y los filtros también: son datos que se están leyendo. Con movimiento reducido, nada se desplaza.

**The Sin Superficies Oscuras Rule.** Ninguna superficie de la aplicación es oscura: la tinta rellena botones, no paneles. Si algo pide peso, se resuelve con tamaño o posición.

### Placas de línea

El número va siempre en blanco. Las vías y los trazados conservan el color oficial del GTFS; la placa usa ese mismo color si el blanco alcanza 4,5:1 (WCAG AA para texto) y, si no, su tono accesible: el mismo matiz en OKLCH, oscurecido solo lo necesario (y con la croma justa para caber en sRGB). Un solo cálculo, `plateFill` en `src/domain/plate.ts`, sirve a `LinePlate`, la señal de dirección del itinerario y las placas del plano; el botón «Ir hasta aquí» toma el mismo tono. Pruebas: `tests/unit/domain/plate.spec.ts`.

| Línea | Color oficial (vías) | Blanco sobre él | Placa     | Blanco sobre la placa |
| ----- | -------------------- | --------------- | --------- | --------------------- |
| 1     | #FEC601              | 1,58:1          | #EAB801\* | 1,85:1\*              |
| 2     | #E60096              | 4,37:1          | #E10393   | 4,53:1                |
| 3     | #DD052C              | 5,08:1          | = oficial | 5,08:1                |
| 4     | #014A99              | 8,60:1          | = oficial | 8,60:1                |
| 5     | #008F71              | 4,06:1          | #09866A   | 4,54:1                |
| 6     | #8884BF              | 3,44:1          | #746FA9   | 4,58:1                |
| 7     | #F28D01              | 2,45:1          | #AE6402   | 4,54:1                |
| 8     | #82CEE6              | 1,76:1          | #328096   | 4,50:1                |
| 9     | #B8804F              | 3,37:1          | #A06A39   | 4,55:1                |
| 10    | #B7DD79              | 1,54:1          | #608115   | 4,52:1                |

\* **Excepción de accesibilidad: línea 1.** Por decisión estética expresa del autor (18/12/2026), la placa de la L1 usa #EAB801 con el número blanco, aunque el contraste (1,85:1) no alcanza WCAG AA (4,5:1) ni el mínimo para texto grande (3:1). Es la única excepción: está en `PLATE_EXCEPTIONS` (`src/domain/plate.ts`) y la prueba `plate.spec.ts` la fija tal cual, mientras sigue exigiendo 4,5:1 a las otras nueve líneas. Afecta a todo lo que toma el tono de placa: `LinePlate`, las placas del plano, la señal de dirección del itinerario y el botón «Ir hasta aquí» en estaciones de la L1. No se cambia sin decisión del autor.

Los naranjas y verdes claros (7, 10) se notan más oscuros en la placa que en la vía: es el precio de leer un número blanco. El chevrón del itinerario sigue usando el color de texto del GTFS sobre el trazo oficial.

### Station Card Action

Una sola acción, **«Ir hasta aquí»**, a todo el ancho, 44 px, Barlow 600 15 px con bandera, texto blanco. Toma el tono de placa de la línea en juego (la línea seleccionada si para aquí, o la única de la estación); con varias líneas y ninguna elegida, tinta. Abre el planificador con la estación como destino, conserva el origen y, si falta, deja el cursor en el campo Origen. Nunca pide la ubicación. El origen se elige siempre en el planificador.

### Station Card

Orden fijo, de lo que se reconoce a lo que se consulta: **foto** (3:2, esquina de 8 px, aparece con un fundido de opacidad de 280 ms; debajo, «Foto: autoría · licencia» en 11 px tinta tercera con enlaces), **nombre oficial** (Display), **municipio · modo** (13 px tinta segunda; sustituye al antiguo antetítulo de tipo de estación), **placas**, **zona** (cápsula del color de su zona en el plano, con su filete; A·B mitad amarillo, mitad azul; al lado «Zona tarifaria» en 12 px), **descripción** (15 px, interlineado 1,5, ≤ 65 caracteres por línea), **dirección** (icono de chincheta, 13 px, con la fuente enlazada en 12 px), **«Ir hasta aquí»**, salidas, destinos y conexiones; al final, una línea de 12 px que dice de dónde sale el texto. Sin foto autorizada: una franja de 56 px en papel hundido con los colores de las líneas en un filo de 6 px y «Aún sin fotografía con licencia libre». El botón de cerrar flota sobre la esquina de la foto, en papel con sombra elevada. Mientras carga la información se reserva el hueco de la foto y del texto para que nada salte.

### Station Name

`StationName.vue` es el único sitio que escribe un nombre de estación en la interfaz: el nombre oficial tal cual y, si es Aeroport (por id, S182), el avión de Lucide a 0,9 em, decorativo (`aria-hidden`). Nunca un emoji. En el mapa y en el plano, el mismo avión dibujado como imagen o trazado tras el nombre.

### Line List

Las 10 líneas en dos grupos con encabezado e icono Lucide: **Metro** (TrainFrontTunnel; 1, 2, 3, 5, 7, 9) y **Tranvía** (TramFront; 4, 6, 8, 10). El modo se dice una vez, en el encabezado, y no se repite en cada fila (sí en su nombre accesible). Cada fila es un botón que selecciona la línea (`aria-pressed`): placa y terminales en Label 600 («Bétera – Castelló»; los ramales se separan con « / »). Filas de 36 px con puntero fino y 44 px con el dedo, sin filetes. Debajo, la leyenda «Cómo se lee la red», plegable y cerrada por defecto. Si los datos fallan, estado vacío con botón de reintento.

### Railway Network

La red se dibuja como un plano ferroviario sobre la geometría real de OSM. La geometría del grafo no se toca: el dibujo es una geometría aparte, derivada de ella.

- **Cintas continuas.** Cada línea es un solo trazo de terminal a terminal, con ancho uniforme. El carril es una función suave de la distancia recorrida, así que cambiar de carril es una curva, no una escalera. El trazado se suaviza 6 m a escala de calle (desviación máxima admitida, 8 m) y unos 3,5 px en la vista general.
- **Metro y tranvía.** Ambos en trazo continuo; el metro a 1,1 y el tranvía a 0,72 veces el ancho de carril. La diferencia se mantiene a todos los zooms.
- **Carriles paralelos.** En los tramos compartidos cada línea ocupa su carril. El orden se decide donde las líneas se separan: la que gira a la izquierda va a la izquierda. Las vías de otras líneas a menos de 60 m (o la propia línea, en el bucle de Pont de Fusta) se apartan lo justo mientras no caben y vuelven a su sitio al acercarse.
- **Capas.** Casco blanco, borde del mismo color más oscuro (0,45–1 px) y relleno del color aprobado.
- **Túnel.** Hilo claro muy tenue en el centro de la línea desde z13, que entra y sale gradualmente. No cambia el ancho.
- **Escala por zoom** (ancho / separación / casco, en px): z10 2,8 / 3,6 / 1,1 · z14 5,8 / 7,4 / 1,8 · z18 9,6 / 12,2 / 2,6.
- **Estaciones.** De una línea: nodo blanco con anillo de su color. De varias líneas sobre la misma vía: cápsula blanca estrecha de trazo fino. **Correspondencia**: la misma cápsula, mayor y con trazo de tinta grueso. Dentro, un punto del color de cada línea, sobre su carril y con la separación de los carriles. Que sea correspondencia lo dicen los datos, no el número de líneas.
- **Conexiones a pie.** Guiones finos de tinta segunda (#55565a, un 45 % del ancho de un carril) sobre un casco blanco, por debajo de las líneas y desde z13. A mitad de camino, desde z14,5, una placa blanca con un peatón y «≈ 3 min». Nunca llevan color de línea ni unen los símbolos de las dos estaciones en una cápsula. Al elegir una línea quedan solo las suyas; en un itinerario, solo la que se usa.
- **Andenes separados** (Àngel Guimerà, Empalme, Benimaclet, Alameda, Marítim). De cerca la cápsula se estira entre los andenes reales; de lejos, cuando los puntos se tocarían, se agrupan en una fila regular. El paso es continuo con el zoom.
- **Nombres.** Las correspondencias reservan su hueco: ningún nombre tapa una cápsula. En una estación con andenes separados el nombre va junto a su extremo este.
- **Ciudad 3D.** Los carriles se dibujan una sola vez, por encima de los edificios 3D y de los nombres de calle. Estaciones y nombres quedan siempre por encima de todo.

### Brand Mark

SVG propio de 28 px: tronco y rama en trazo de tinta con un nodo relleno y dos huecos, junto a «MetroVLC» 700 y «Explorer» 400 en tinta segunda. Nunca se usa el logotipo oficial de Metrovalencia/FGV.

### Camera Motion

Todo movimiento programado de cámara usa salida exponencial: 2D⇄3D 700 ms, encuadre de ciudad 1000 ms, norte 450 ms, zoom 220 ms. Los edificios 3D son sólidos y crecen desde el suelo con la altura interpolada por zoom entre z14 y z14,4; no hay reescrituras de pintura por fotograma. Con `prefers-reduced-motion` toda duración de cámara es 0 ms y las transiciones de la interfaz quedan en 1 ms.

## Do's and Don'ts

### Do:

- **Do** reservar el color saturado a las líneas ferroviarias (y a la selección de una línea, en su color) y acompañar siempre ese color del número de línea.
- **Do** expresar estado e interacción con tinta: lavados de 5 / 9 / 7 %, peso 600, aro hueco de ink-2 para lo pendiente.
- **Do** anclar los paneles a los cantos (320 px izquierda, 380 px derecha) y descontarlos del encuadre de la cámara.
- **Do** dibujar los bordes como filetes de 1 px en `rule`, separar los paneles con la sombra de panel y elevar lo que flota con la sombra elevada.
- **Do** mantener las esquinas en 4 / 8 / 14 px y píldora solo en las placas de nombre.
- **Do** usar salida exponencial en cámara y paneles, y 0 ms de cámara con movimiento reducido.
- **Do** usar cifras tabulares para horas, minutos, coordenadas y fechas.

### Don't:

- **Don't** usar ámbar ni `warn` para «pendiente», «cargando» o «sin datos todavía»; `warn` es solo para avisos reales.
- **Don't** colorear controles, brújula, iconos o estados vacíos.
- **Don't** mostrar controles que aún no funcionan ni fotos, horarios o datos ilustrativos como si fueran reales.
- **Don't** añadir árboles, edificios o monumentos que no estén en los datos.
- **Don't** usar Barlow Condensed fuera de las placas de línea, los minutos del panel de salidas y las horas del horario por día.
- **Don't** presentar un horario programado como si fuera información en directo, ni usar puntos parpadeantes, «en vivo» o segundos.
- **Don't** mostrar una vía o un andén sin fuente verificada.
- **Don't** alterar el color aprobado de una línea para ganar contraste: se gana con contorno y halo.
- **Don't** dibujar segmentos rectos entre estaciones como si fueran vía.
- **Don't** usar el logotipo ni la marca gráfica oficial de Metrovalencia/FGV.
- **Don't** poner cristal esmerilado, rejillas de tarjetas, mosaicos de cifras ni gradientes decorativos sobre el mapa.
- **Don't** usar líneas discontinuas para distinguir metro y tranvía: en la red actual el trazo discontinuo significa «a pie» y va siempre en tinta neutra. La infraestructura futura, cuando llegue, necesitará un discontinuo con el color de su línea.
- **Don't** dibujar una conexión a pie sin una fuente oficial, ni presentar como oficial un tiempo estimado.
- **Don't** presentar como correspondencia una estación que solo comparten varias líneas, ni escribir una dirección que no sea el destino de un servicio concreto.
- **Don't** añadir estilos condicionados a `prefers-color-scheme`.
- **Don't** animar la pintura de los edificios por fotograma ni hacer saltar los edificios: crecen con el zoom.

## Plano esquemático

Implementado (18/12/2026, pendiente de aprobación). Segunda vista de la red con esta misma gramática, no otra identidad: trazos continuos con el color aprobado, a 45° y 90°, nodos circulares, cápsulas con un punto por línea, guiones neutros para ir a pie y nombres siempre en horizontal. Fondo de papel, sin cartografía. El plano oficial orienta la composición; no se copian su tipografía, sus pictogramas ni su marca.

Interacción: el selector Mapa / Plano ocupa la esquina del antiguo 2D/3D. Lo seleccionado atenúa el resto a un 16 % de opacidad; la estación elegida lleva un anillo de tinta y su nombre en negrita subrayada; el foco de teclado, un anillo del color de foco. El itinerario va por encima, con casco de papel, el grosor de metro o tranvía ×1,5, chevrones del color del texto de la placa de la línea y los mismos marcadores de origen, transbordo y destino que el mapa. Cámara con `easeOutExpo` en 750 ms como el mapa; botones de zoom en 250 ms; teclado instantáneo; todo instantáneo con movimiento reducido. Tres estados de cámara: vista inicial cercana al centro (nombres legibles), red completa y selección. Diseño técnico: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §8 quinquies y §8 septies.

**Composición (rediseño del 18/12/2026, pendiente de aprobación).** Vertical, con la organización del plano zonal de FGV como referencia y dibujo propio: Llíria arriba a la izquierda, los ramales de la L4 al oeste del norte, Bétera en el centro superior y Rafelbunyol a la derecha; Empalme une los ramales del norte; Benimaclet, Alameda, Colón y Xàtiva forman el núcleo; los tranvías de la costa salen hacia la derecha, la L10 hacia el sureste, Riba-roja y Aeroport quedan en el extremo izquierdo y la L1 baja en vertical de Torrent a Castelló. Unas 1 950 × 2 300 unidades.

**Servicio especial (Fira València, 18/12/2026, pendiente de aprobación).** Una vía que solo tiene servicio en algunos eventos se dibuja como **doble trazo**: el color oficial de la línea en dos filetes finos con papel entre ellos. Es el mismo signo en el plano, el mapa, la leyenda («Servicio especial durante eventos») y la lista de estaciones de la línea. No es un discontinuo: los discontinuos siguen reservados a las conexiones a pie y a lo aproximado o futuro. La parada es un círculo normal de la línea, con placa y nombre sin halo. En la ficha, el aviso va en el lavado cálido de advertencia (`--warn-wash`, icono en `--warn`) justo debajo de la zona. Sin salidas ni horarios.

**Zonas tarifarias.** Grandes superficies redondeadas que ocupan el plano, huecos incluidos, bajo todo lo demás, en tres capas: áreas, filos y letras. A: amarillo muy suave `#fdf4d4` con filo ocre `#c49a3a`. B: azul claro `#deebf8` con filo azul `#5f93cc`, que se **multiplica** sobre A: donde coinciden aparece un tercer tono (`#dce1ce`) sin rayas ni área propia, porque el solape no es una zona. +: recinto vertical aparte para Aeroport, rosa `#f6e1f0` con filo magenta `#c23f8e`, con sus placas 3 y 5, el nombre, el avión y un «+» grande. Letras A, B y + en Barlow 700 de 150 unidades, en el color de su zona, en los espacios libres. Con una selección, la capa baja al 45 %. Leyenda «Zonas tarifarias» abajo a la izquierda con interruptor (activado por defecto; recuerda la elección); en el móvil, una sola fila. Sin precios.
