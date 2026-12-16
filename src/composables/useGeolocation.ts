import { ref } from 'vue'
import { MAX_BOUNDS, isInside } from '@/map/camera'
import type { UserLocation } from '@/map/MapEngine'

export type GeoStatus =
  'idle' | 'locating' | 'located' | 'denied' | 'unavailable' | 'unsupported' | 'outside'

/** Voluntary, one-shot geolocation: only runs after the user presses the locate control. */
export function useGeolocation() {
  const status = ref<GeoStatus>('idle')
  const location = ref<UserLocation | null>(null)

  function locate(): Promise<UserLocation | null> {
    if (!('geolocation' in navigator)) {
      status.value = 'unsupported'
      return Promise.resolve(null)
    }
    status.value = 'locating'
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = {
            lng: pos.coords.longitude,
            lat: pos.coords.latitude,
            accuracy: pos.coords.accuracy,
          }
          location.value = loc
          status.value = isInside([loc.lng, loc.lat], MAX_BOUNDS) ? 'located' : 'outside'
          resolve(status.value === 'located' ? loc : null)
        },
        (error) => {
          status.value = error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'
          resolve(null)
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
      )
    })
  }

  return { status, location, locate }
}
