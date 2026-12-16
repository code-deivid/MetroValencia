# 0001 · Motor de mapa fuera de Vue y worker de MapLibre

**Estado:** aceptada (Fase 1) · **Fecha:** 16/12/2026

## Contexto

MapLibre GL mantiene miles de objetos internos y un contexto WebGL. Si Vue los envuelve en proxies reactivos, cada acceso pasa por la reactividad y el coste se dispara; además, el ciclo de vida del mapa (crear, cambiar estilo, destruir) debe estar en un único sitio para no dejar contextos WebGL vivos.

MapLibre 6 se publica como ESM y resuelve su worker relativo a `import.meta.url`. Con el pre-empaquetado de dependencias de Vite esa ruta no existe en desarrollo y el mapa falla con «Worker failed to load».

## Decisión

- `src/map/MapEngine.ts` es una clase TypeScript sin dependencias de Vue. La interfaz la guarda con `markRaw` en un `shallowRef` (`useMapEngine`).
- El motor expone métodos (`setTheme`, `setLocale`, `setDimension`, `setPadding`, `resetCamera`, `retry`, `destroy`…) y eventos tipados (`ready`, `error`, `recovered`, `dimension`). La cámara se notifica como mucho una vez por fotograma.
- Todos los listeners de MapLibre pasan por `listen()`, que guarda su desregistro; `destroy()` los quita todos, cancela fotogramas y temporizadores y llama a `map.remove()`.
- El worker se importa con `?worker&url` y se registra con `setWorkerUrl`; Vite lo emite como módulo (`worker.format: 'es'`).
- Tema e idioma se cambian con `setStyle(estilo, { diff: true })`: el estilo se genera entero desde `buildStyle()` (una sola fuente de verdad) y MapLibre aplica solo la diferencia, sin volver a descargar teselas (medido: 0 teselas en un cambio de tema).
- El estado de error solo se muestra si no ha llegado ninguna tesela del mapa base; un `load` posterior a un fallo no lo oculta, y tras «Reintentar» la primera tesela marca la recuperación.

## Consecuencias

- La lógica del mapa se prueba sin navegador con un doble de MapLibre (`tests/unit/MapEngine.spec.ts`).
- Fase 2 añadirá las capas de red como módulos del motor, no como componentes Vue.
- Modo de desarrollo: `globalThis.__mvlcMap` expone el mapa para diagnóstico; no existe en producción.
