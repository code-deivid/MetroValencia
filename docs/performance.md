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
