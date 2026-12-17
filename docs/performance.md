# Rendimiento — mediciones reales

Solo se publican cifras medidas. Cada tabla indica el equipo, el navegador y las condiciones.

## Fase 1 · 16/12/2026

### Condiciones

| Campo                | Valor                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equipo               | Sobremesa Windows 11, 16 hilos, 32 GB, NVIDIA GeForce RTX 3070 Ti (ANGLE / Direct3D 11)                                                            |
| Navegador            | Chromium de Playwright MCP, ventana 1440×900, `devicePixelRatio` 1                                                                                 |
| Build                | Servidor de desarrollo de Vite (sin minificar) salvo donde se indica «producción»                                                                  |
| Red                  | Conexión real, sin limitar; teselas de OpenFreeMap con caché HTTP del navegador caliente                                                           |
| Vista                | Pose inicial de escritorio: 3D, inclinación 56° (medido antes de ajustarla a 54° tras la revisión de diseño), zoom 14,05, edificios en 3D visibles |
| Método de fotogramas | Evento `render` de MapLibre (cada fotograma realmente pintado), no `requestAnimationFrame`                                                         |

Un equipo de gama alta no representa a un móvil medio: por eso se repite la medición con la CPU ralentizada 6× (CDP `Emulation.setCPUThrottlingRate`). La GPU no se puede limitar así; las cifras con ralentización son una aproximación al coste de JavaScript y de los workers, no a una GPU móvil.

### Resultados

| Prueba                                                                            | Resultado                                                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Mapa en reposo (3 s)                                                              | **0 fotogramas pintados**: no hay bucle de render ocioso                                                |
| Rotación 3D de 90° en 2,8 s                                                       | 240 fotogramas/s (limitado por el monitor), p95 5 ms                                                    |
| Desplazamiento 3D de 600×200 px en 3 s                                            | 240 fotogramas/s, p95 4 ms                                                                              |
| Rotación 3D con CPU 6× más lenta                                                  | 42 fotogramas/s, fotograma medio 24 ms, p95 33 ms                                                       |
| Zoom 14 → 11 con inclinación, CPU 6× más lenta                                    | 68 fotogramas/s, fotograma medio 14 ms, p95 33 ms                                                       |
| Reposo tras las pruebas                                                           | 0 fotogramas pintados                                                                                   |
| Montón JS tras cargar y mover la cámara                                           | 118–120 MB (`performance.memory`, servidor de desarrollo)                                               |
| Cambio de tema claro → oscuro                                                     | **0 teselas descargadas** (contado con el listener de red de Playwright); mapa en reposo 517 ms después |
| Control: desplazamiento a otra zona                                               | 15 teselas descargadas (el listener sí ve las teselas)                                                  |
| Carga inicial hasta «listo», Chromium sin GPU (SwiftShader), 1440×900, producción | 2,5 s                                                                                                   |

### Tamaño del build de producción (`npm run build`)

| Fragmento                              | Tamaño       | gzip         | Carga                       |
| -------------------------------------- | ------------ | ------------ | --------------------------- |
| `index` (Vue, router, Pinia, interfaz) | 148,7 kB     | 56,2 kB      | inicial                     |
| `MapEngine` (MapLibre + estilo)        | 1.092 kB     | 301 kB       | diferida, al montar el mapa |
| `maplibre-gl-worker`                   | 523 kB       | —            | worker, en paralelo         |
| Idiomas `ca-ES-valencia` / `en`        | 4,0 / 3,7 kB | 1,9 / 1,7 kB | solo si se eligen           |
| Paneles (red, planificar, futuro)      | 1–3 kB c/u   | < 1,3 kB     | por ruta                    |

Fuentes: Barlow en 4 pesos (400, 500, 600, 700), solo subconjunto latino por `unicode-range`; ~22 kB cada una en woff2.

### Liberación de recursos

- `MapEngine.destroy()` elimina todos los listeners de MapLibre que registró, cancela el `requestAnimationFrame` y los temporizadores pendientes, y llama a `map.remove()`, que libera el contexto WebGL. Comprobado por prueba unitaria (`tests/unit/MapEngine.spec.ts`).
- La sonda de capacidades crea un contexto WebGL temporal y lo pierde explícitamente (`WEBGL_lose_context`).
- El cambio de tema o idioma usa `setStyle(..., { diff: true })`: MapLibre aplica solo las propiedades que cambian y conserva fuentes, teselas y edificios.

### Pendiente de medir

- Móvil real (Android de gama media e iPhone) con GPU real. La emulación de Playwright no sustituye a un dispositivo.
- Con la simulación (Fase 4).

## Fase 2.2 · 16/12/2026 — red ferroviaria dibujada

Mismas condiciones que en la Fase 1: mismo equipo y navegador, servidor de desarrollo, 1440×900, pose inicial 3D (zoom 14,05, inclinación 54°) con edificios y la red completa (10 líneas, 451 piezas de carril, 148 nodos de estación).

### Resultados

| Prueba                                               | Resultado                                              |
| ---------------------------------------------------- | ------------------------------------------------------ |
| Mapa en reposo (3 s), antes y después de las pruebas | **0 fotogramas pintados**                              |
| Rotación 3D de 90° en 2,8 s                          | 240 fotogramas/s (limitado por el monitor), p95 4,9 ms |
| Desplazamiento 3D de 600×200 px en 3 s               | 240 fotogramas/s, p95 4,8 ms                           |
| Rotación 3D con CPU 6× más lenta                     | 35 fotogramas/s, fotograma medio 29 ms, p95 37 ms      |
| Cambio de tema claro → oscuro                        | **0 teselas descargadas**                              |
| Montón JS tras cargar y mover la cámara              | 91–102 MB                                              |

**Coste de la red, aislado.** Zoom 14,05 → 11 con inclinación en 3 s y CPU 6× más lenta, recargando la página en cada pasada y ocultando capas con `visibility: none`. Dos pasadas por caso:

| Capas visibles            | Fotogramas/s | Fotograma medio |      p95 |
| ------------------------- | -----------: | --------------: | -------: |
| Sin red                   |        62–66 |    14,8–15,2 ms | 27–28 ms |
| Solo carriles             |           51 |         19,6 ms |    42 ms |
| Solo estaciones y nombres |           53 |         18,9 ms |    40 ms |
| Red completa              |        42–45 |    22,4–23,6 ms | 58–62 ms |

La red añade unos 8 ms por fotograma con la CPU 6× más lenta (≈ 1,3 ms a velocidad real) durante un zoom amplio. Carriles y estaciones cuestan parecido; la copia de carriles sobre los edificios 3D no influye de forma apreciable (ocultarla deja 22,6 ms). Agrupar las tres capas de carril en un mismo cubo de MapLibre (mismo `layout`) no cambió la cifra. Con el mapa quieto no hay coste: 0 fotogramas.

### Datos de la red

Lo que descarga el cliente al arrancar (además de la cartografía base), en paralelo tras `latest.json`:

| Archivo                            |      Tamaño |       gzip |
| ---------------------------------- | ----------: | ---------: |
| `manifest.json`                    |     3,0 KiB |    1,3 KiB |
| `service/lines.json`               |     4,9 KiB |    1,6 KiB |
| `service/stations.json`            |    24,3 KiB |    4,5 KiB |
| `geometry/render-lanes.geojson`    |   137,1 KiB |   19,0 KiB |
| `geometry/render-stations.geojson` |    29,2 KiB |    2,8 KiB |
| **Total**                          | **199 KiB** | **29 KiB** |

Las carpetas versionadas (`/data/<versión>/`) se sirven con `Cache-Control: immutable` de un año; `latest.json`, sin caché (`vercel.json`). Una versión nueva de datos cambia el nombre de la carpeta.

Las imágenes de estación (círculos y cápsulas) se dibujan en un lienzo bajo demanda, una vez por forma y tema, mediante `setMissingStyleImageResolver`: 15–25 imágenes pequeñas por tema (15 tras recorrer z10–z17 en el centro), sin hoja de sprites.

### Tamaño del build de producción

| Fragmento                              |   Fase 1 | Fase 2.2 | gzip (2.2) |
| -------------------------------------- | -------: | -------: | ---------: |
| `index` (Vue, router, Pinia, interfaz) | 148,7 kB | 152,8 kB |    57,5 kB |
| `MapEngine` (MapLibre + estilo)        | 1.092 kB | 1.099 kB |     303 kB |
| `NetworkPanel`                         |    ~3 kB |   5,1 kB |     1,8 kB |

Nueva fuente: Barlow Condensed 700 para las placas (22 kB en woff2, subconjunto latino).

## Fase 2.2-R · 17/12/2026 — revisión artística

Mismo equipo, navegador y servidor de desarrollo, 1440×900. Pose inicial nueva (zoom 14,6, inclinación 58°, rumbo 16°). Red: 409 piezas de carril, 150 nodos, 5 enlaces; carriles por encima de los edificios 3D, placas de nombre.

### Resultados

| Prueba                                               | Resultado                                            |
| ---------------------------------------------------- | ---------------------------------------------------- |
| Mapa en reposo (3 s), antes y después de las pruebas | **0 fotogramas pintados**                            |
| Rotación 3D de 90° en 2,8 s                          | 234 fotogramas/s, fotograma medio 4,2 ms, p95 5,0 ms |
| Desplazamiento 3D de 600×200 px en 3 s               | 240 fotogramas/s, p95 4,8 ms                         |
| Rotación 3D con CPU 6× más lenta                     | 26 fotogramas/s, fotograma medio 38 ms, p95 54 ms    |
| Montón JS tras las pruebas                           | 220 MB (varias recargas en la misma pestaña)         |

**Coste de la red, aislado.** Zoom hasta 11 en 3 s con la CPU 6× más lenta, recargando en cada pasada. Se mide desde la pose de la Fase 2.2 (z14,05, 54°, rumbo 106°) para comparar, y desde la pose nueva:

| Pose              | Red          | Fotogramas/s | Fotograma medio |        p95 |
| ----------------- | ------------ | -----------: | --------------: | ---------: |
| Fase 2.2 (z14,05) | sin red      |        31–35 |    28,8–31,8 ms |   50–57 ms |
| Fase 2.2 (z14,05) | red completa |        20–23 |    44,0–49,1 ms | 110–113 ms |
| 2.2-R (z14,6)     | sin red      |           23 |         43,6 ms |      85 ms |
| 2.2-R (z14,6)     | red completa |           14 |         71,7 ms |     177 ms |

Lectura honesta:

- **Hay una regresión con la CPU muy ralentizada**, no a velocidad real (rotación y desplazamiento siguen a 234–240 fps con p95 ≤ 5 ms). La red pasa de ~8 ms a ~15–28 ms por fotograma en un zoom amplio con CPU 6× más lenta, y el estilo base sin red pasa de ~15 a ~30 ms desde la misma pose.
- **Causas probables:** la red dibujada por encima de los edificios 3D sale de la pasada de extrusiones y se compone aparte; las placas de nombre (icono estirable + texto) y los carriles más anchos; en el estilo base, edificios opacos, el borde del agua y los rótulos de barrio y monumentos más grandes. La pose nueva está más cerca y más inclinada: más teselas con edificios en pantalla.
- Probado sin efecto apreciable: cortar las fuentes GeoJSON de la red en z14 (se conserva: no empeora y evita recortar en cada zoom), quitar la clave de orden del casco.
- Se repartió el coste ocultando grupos: ninguna capa de la red explica por sí sola la diferencia (nombres −4 ms, nodos −7 ms, carriles −13 ms).
- **Pendiente para la Fase 2.5:** perfilar con el panel de rendimiento de Chrome en un equipo modesto real y decidir con datos (opciones: menos rótulos base a zoom medio, carriles con una capa menos en 3D, `lowPower` sin placas).

### Datos de la red

| Archivo                            |    Tamaño |     gzip |
| ---------------------------------- | --------: | -------: |
| `geometry/render-lanes.geojson`    | 129,6 KiB | 18,7 KiB |
| `geometry/render-stations.geojson` |  29,7 KiB |  2,8 KiB |

Sin cambios apreciables en el resto. Imágenes de estación: además de círculos y cápsulas, una placa de nombre estirable por tema y círculos con anillo del color de cada línea (como máximo 10 colores más por tema), todas dibujadas bajo demanda.

## Entregas A–C · 17/12/2026 — interacción, planificador y chevrones

Chrome (Playwright, 1440×900, servidor de desarrollo), itinerario Mas del Rosari → Neptú (3 tramos), métricas de CDP durante 4 s con el mapa quieto:

| Estado                             | Repintados del mapa por s | CPU del hilo principal |
| ---------------------------------- | ------------------------: | ---------------------: |
| Sin itinerario                     |                       0,3 |                  0,2 % |
| Itinerario con chevrones animados  |                      19,3 |                  2,7 % |
| Itinerario con movimiento reducido |                         0 |                  0,1 % |

- El bucle de los chevrones está limitado a 30 fps (temporizador más `triggerRepaint`) y se detiene solo: sin itinerario no hay repintados; con la pestaña oculta MapLibre no pinta y el bucle no se reprograma.
- La geometría de los chevrones se construye una vez por itinerario; por fotograma solo cambian dos uniformes. No hay elementos en el DOM por flecha.
- Planificador sobre datos reales: de 1 a 6 ms por consulta en los trayectos habituales y 21 ms en el peor caso probado (Mas del Rosari → Neptú, 3 transbordos explorados).
- Atenuación de la red con `setGlobalStateProperty`: transición de pintura, sin recargar fuentes ni capas.
- Pendiente: repetir la medida con la CPU ralentizada ×6 y en un móvil real.

## Revisión de navegación · 17/12/2026 — capas propias de la red

| Archivo                            |   Tamaño |     gzip |
| ---------------------------------- | -------: | -------: |
| `geometry/render-lanes.geojson`    | 66,1 KiB | 17,1 KiB |
| `geometry/render-stations.geojson` | 26,5 KiB |  3,1 KiB |

Playwright con Chrome a 1440×900 sobre el mismo equipo (RTX 3070 Ti), servidor de desarrollo, mapa 2D:

| Prueba                                             | Resultado                                                |
| -------------------------------------------------- | -------------------------------------------------------- |
| Red completa en reposo (2 s)                       | **0 fotogramas pintados**                                |
| Acercar hasta z16 en 3 s                           | 223 fotogramas/s, p95 4,3 ms                             |
| Alejar hasta z10,5 en 3 s                          | 240 fotogramas/s, p95 4,3 ms                             |
| Itinerario en reposo con movimiento reducido (2 s) | **0 fotogramas pintados**                                |
| Avance de los chevrones, medido en píxeles         | 24 px/s en el sentido del viaje, también al intercambiar |

- La malla de cada nivel de detalle se calcula y se sube la primera vez que se usa; al hacer zoom solo cambian uniformes.
- Ya no se generan imágenes de estación: quedan una placa de nombre estirable y una imagen transparente que reserva el hueco de las correspondencias.
- Sin medir: CPU ralentizada y móvil real. Las cifras no son comparables con las de la pose 3D de la Fase 2.2-R.

## Entrega D · 17/12/2026 — conexiones a pie

Mismo equipo y método que el apartado anterior, con el itinerario Colón → Natzaret:

| Prueba                                             | Resultado                                        |
| -------------------------------------------------- | ------------------------------------------------ |
| Red completa en reposo (2 s)                       | **0 fotogramas pintados**                        |
| Itinerario con paseo, animado (4 s)                | 89 fotogramas (22 por segundo, límite de 30)     |
| Itinerario con paseo y movimiento reducido (2 s)   | **0 fotogramas pintados**                        |
| Zoom a 11 y a 16, 3 s cada uno, con itinerario     | 239 y 240 fotogramas/s, p95 4,7 y 4,5 ms         |
| Avance de los guiones a pie, medido en píxeles     | 10 px/s en el sentido de la marcha               |

Planificador en Node sobre las mismas 273 parejas de estaciones:

| Versión                                   |  Media | p95  | Máximo |
| ----------------------------------------- | -----: | ---: | -----: |
| Antes, sin conexiones a pie               | 2,9 ms | 8 ms |  89 ms |
| Con conexiones a pie, sin poda            | 7,7 ms | 19 ms | 259 ms |
| Con conexiones a pie y poda (la actual)   | 2,2 ms | 5 ms |  26 ms |

## Entrega E · 17/12/2026 — horarios por estación

Mismo equipo, con el servidor de desarrollo y el navegador de Playwright. Son tiempos de CPU.

| Prueba                                                            | Resultado                          |
| ----------------------------------------------------------------- | ---------------------------------- |
| Peticiones de horarios al abrir la aplicación                     | **0**                              |
| Peticiones al abrir la primera ficha                              | 2: calendario y esa estación       |
| Descarga por estación (gzip): mediana y máximo                    | 0,5 y 2,0 KiB; calendario, 0,7 KiB |
| Descodificar Àngel Guimerà, la más grande (mediana y máximo)      | 0,3 y 0,6 ms                       |
| Calcular sus próximas salidas (mediana y máximo)                  | 0,15 y 0,25 ms                     |
| Trabajo con la ficha abierta                                      | Un cálculo por minuto              |

Sin medir: móvil real y CPU ralentizada.
