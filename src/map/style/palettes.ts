/**
 * Cartographic palettes. The city is neutral and warm; saturated colour is reserved for
 * railway lines (added in Phase 2). Dark is a night cartography of its own, not an inversion.
 */

export type ThemeName = 'light' | 'dark'

export interface MapPalette {
  ground: string
  groundRural: string
  residential: string
  industrial: string
  park: string
  wood: string
  farmland: string
  wetland: string
  sand: string
  water: string
  waterLine: string
  waterLabel: string
  aeroway: string
  roadMajor: string
  roadMajorCasing: string
  roadMinor: string
  roadMinorCasing: string
  roadPath: string
  rail: string
  boundary: string
  building2d: string
  buildingLow: string
  buildingHigh: string
  buildingOutline: string
  labelPlace: string
  labelRoad: string
  labelPoi: string
  labelHalo: string
  sky: string
  horizon: string
  fog: string
  lightColor: string
  lightIntensity: number
  userLocation: string
  userLocationHalo: string
  /** Halo around railway lanes: separates parallel lanes and lifts them off the city. */
  laneHalo: string
  stationFill: string
  stationStroke: string
  stationLabel: string
}

export const PALETTES: Record<ThemeName, MapPalette> = {
  light: {
    ground: '#eeebe3',
    groundRural: '#ebe9e0',
    residential: '#eae6dd',
    industrial: '#e7e4dc',
    park: '#d6e3c7',
    wood: '#cddcbd',
    farmland: '#e9eadb',
    wetland: '#d4e0d0',
    sand: '#f1e9d4',
    water: '#b8cbd5',
    waterLine: '#a9bfcb',
    waterLabel: '#5d7686',
    aeroway: '#e6e2d8',
    roadMajor: '#ffffff',
    roadMajorCasing: '#ddd7ca',
    roadMinor: '#fbf9f4',
    roadMinorCasing: '#e6e1d6',
    roadPath: '#e2ddd1',
    rail: '#cbc5b8',
    boundary: '#b3ab9c',
    building2d: '#e7e2d7',
    buildingLow: '#efece6',
    buildingHigh: '#fcfbf8',
    buildingOutline: '#ddd7cb',
    labelPlace: '#3c3a36',
    labelRoad: '#77726a',
    labelPoi: '#5e5a53',
    labelHalo: '#f6f4ee',
    sky: '#dde6ea',
    horizon: '#f1eee7',
    fog: '#f1eee7',
    lightColor: '#fffbf5',
    lightIntensity: 0.34,
    userLocation: '#1a1c1f',
    userLocationHalo: 'rgba(26, 28, 31, 0.14)',
    laneHalo: '#fdfcf9',
    stationFill: '#ffffff',
    stationStroke: '#1a1c1f',
    stationLabel: '#1a1c1f',
  },
  dark: {
    ground: '#1b1e22',
    groundRural: '#191c1f',
    residential: '#1d2024',
    industrial: '#1e2125',
    park: '#1c2b22',
    wood: '#1b2c22',
    farmland: '#1c201e',
    wetland: '#182724',
    sand: '#27261f',
    water: '#0d1720',
    waterLine: '#14222d',
    waterLabel: '#7d97a8',
    aeroway: '#222529',
    roadMajor: '#363b42',
    roadMajorCasing: '#24282d',
    roadMinor: '#2a2e34',
    roadMinorCasing: '#202327',
    roadPath: '#2b2f34',
    rail: '#40454c',
    boundary: '#535a63',
    building2d: '#282c31',
    buildingLow: '#2c2b29',
    buildingHigh: '#4f4a43',
    buildingOutline: '#1f2226',
    labelPlace: '#e2ded5',
    labelRoad: '#959aa1',
    labelPoi: '#aaa69e',
    labelHalo: '#1b1e22',
    sky: '#0d1115',
    horizon: '#20262c',
    fog: '#1d2126',
    lightColor: '#fff1de',
    lightIntensity: 0.4,
    userLocation: '#edeae3',
    userLocationHalo: 'rgba(237, 234, 227, 0.16)',
    laneHalo: '#111316',
    stationFill: '#1b1e22',
    stationStroke: '#edeae3',
    stationLabel: '#edeae3',
  },
}
