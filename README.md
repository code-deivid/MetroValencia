# MetroVLC Explorer

Mapa interactivo de la red de metro y tranvía de Valencia y su área metropolitana.

> **Proyecto independiente y no oficial.** No está afiliado a Ferrocarrils de la Generalitat Valenciana (FGV) ni a Metrovalencia. Para información oficial: [metrovalencia.es](https://www.metrovalencia.es).

**Estado:** Fase 1 (fundamentos y mapa) terminada, pendiente de revisión. Fase 2.1 (importación y normalización de la red) entregada, pendiente de aprobación: los datos ya se generan, pero la red todavía no se muestra en el mapa (Fase 2.2). Ver [ROADMAP.md](ROADMAP.md).

## Requisitos

- Node.js 24 o posterior y npm.

## Puesta en marcha

```sh
npm install
npm run dev            # http://localhost:5173 (usa --port 5188 si 5173 está ocupado)
```

## Scripts

| Script                 | Qué hace                                                      |
| ---------------------- | ------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo de Vite                                |
| `npm run build`        | Comprobación de tipos y build de producción en `dist/`        |
| `npm run preview`      | Sirve `dist/`                                                 |
| `npm run type-check`   | `vue-tsc --build`                                             |
| `npm run lint`         | ESLint                                                        |
| `npm run format:check` | Prettier en modo comprobación (`npm run format` para aplicar) |
| `npm test`             | Pruebas unitarias (Vitest)                                    |
| `npm run test:e2e`     | Pruebas E2E (Playwright; construye y sirve en el puerto 4188) |

La primera vez que se ejecuten las pruebas E2E: `npx playwright install chromium`.

### Datos (Fase 2.1 y 2.2)

El procesamiento de datos se hace fuera del navegador y no es necesario para ejecutar la aplicación. Necesita Python 3.10 o posterior (para pyosmium); no necesita Docker.

| Script                  | Qué hace                                                           |
| ----------------------- | ------------------------------------------------------------------ |
| `npm run data:setup`    | Crea `.venv-data` e instala pyosmium (una vez)                     |
| `npm run data:update`   | Descarga el extracto OSM, lo procesa, construye la red y la valida |
| `npm run data:build`    | GTFS + OSM + registros manuales → `data/build/web/<versión>/`      |
| `npm run data:validate` | Comprobaciones e informe de regresiones frente a `data/baseline/`  |
| `npm run data:publish`  | Valida la última red y la copia a `public/data/<versión>/`         |

La aplicación lee la red ya publicada en `public/data/`; no necesita ejecutar estos scripts. El GTFS se descarga a mano del NAP (requiere sesión) en `data/raw/gtfs/metrovalencia.zip`. Procedimiento completo en [docs/data/red-ferroviaria.md](docs/data/red-ferroviaria.md).

## Documentación

- [PRODUCT.md](PRODUCT.md): propósito, usuarios y principios.
- [DESIGN.md](DESIGN.md): sistema visual.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitectura, dependencias y modelos de datos.
- [docs/decisions/](docs/decisions/): decisiones técnicas.
- [docs/revision-navegacion/](docs/revision-navegacion/README.md): última revisión visual y de navegación, con capturas antes/después.
- [docs/performance.md](docs/performance.md): mediciones reales.
- [SOURCES.md](SOURCES.md): fuentes de datos, licencias y atribuciones.
- [docs/data/](docs/data/): análisis del GTFS y de OSM, red ferroviaria normalizada y licencias de los datos.

## Datos y atribuciones

- Cartografía: [OpenFreeMap](https://openfreemap.org) · © [OpenMapTiles](https://www.openmaptiles.org) · datos © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright).
- Red, estaciones y horarios (a partir de la Fase 2): GTFS de FGV publicado en el Punto de Acceso Nacional de Transporte Multimodal.

No se usa el logotipo oficial de Metrovalencia.
