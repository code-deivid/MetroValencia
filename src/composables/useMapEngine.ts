import { inject, provide, ref, shallowRef, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import type { MapEngine, MapErrorKind } from '@/map/MapEngine'

export type MapStatus = 'idle' | 'loading' | 'ready' | 'error' | 'unsupported'

export interface MapHandle {
  /** markRaw'd engine instance; never made deeply reactive. */
  engine: ShallowRef<MapEngine | null>
  status: Ref<MapStatus>
  errorKind: Ref<MapErrorKind | null>
}

const MAP_KEY: InjectionKey<MapHandle> = Symbol('map-engine')

export function provideMapHandle(): MapHandle {
  const handle: MapHandle = {
    engine: shallowRef(null),
    status: ref('idle'),
    errorKind: ref(null),
  }
  provide(MAP_KEY, handle)
  return handle
}

export function useMapHandle(): MapHandle {
  const handle = inject(MAP_KEY)
  if (!handle) throw new Error('useMapHandle() must be used inside the app shell')
  return handle
}
