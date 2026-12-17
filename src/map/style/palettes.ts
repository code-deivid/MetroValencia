/**
 * Cartographic palettes (revision 2.2-R, after docs/references/metrovlc-referencia-visual.webp).
 * Light: a white architectural model under daylight, natural greens and a luminous Mediterranean;
 * the railway lines are the only saturated *man-made* colour. Dark is a night cartography of its
 * own, not an inversion.
 */

export type ThemeName = 'light' | 'dark'

export interface MapPalette {
  ground: string
  groundRural: string
  residential: string
  industrial: string
  park: string
  /** Lawns and grass inside parks and gardens: a step lighter than the park ground. */
  grass: string
  wood: string
  farmland: string
  wetland: string
  sand: string
  water: string
  /** Shore line along every water polygon: coast, port basins and the river mouth. */
  waterEdge: string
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
  /** Extrusions, by height: the light shades walls and keeps roofs bright. */
  buildingLow: string
  buildingHigh: string
  buildingOutline: string
  labelPlace: string
  /** Neighbourhood names: large, quiet, below station labels. */
  labelDistrict: string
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
  /** Station name plate: a white pill with a soft shadow (dark theme: raised graphite). */
  stationPlate: string
  stationPlateShadow: string
}

export const PALETTES: Record<ThemeName, MapPalette> = {
  light: {
    ground: '#f2f1ed',
    groundRural: '#eef0e6',
    residential: '#f0efea',
    industrial: '#ebeae6',
    park: '#b3d995',
    grass: '#c2e2a6',
    wood: '#9dcd80',
    farmland: '#e7ecd6',
    wetland: '#c6e2d3',
    sand: '#f3ead1',
    water: '#9fd3ef',
    waterEdge: '#7cbfe2',
    waterLine: '#8bcbea',
    waterLabel: '#2f7fa8',
    aeroway: '#e9e8e3',
    roadMajor: '#ffffff',
    roadMajorCasing: '#d9d6cf',
    roadMinor: '#ffffff',
    roadMinorCasing: '#e4e2dc',
    roadPath: '#dedbd3',
    rail: '#c9c6bf',
    boundary: '#b4afa5',
    building2d: '#e6e4df',
    buildingLow: '#f3f2ef',
    buildingHigh: '#ffffff',
    buildingOutline: '#d6d3cc',
    labelPlace: '#2f2f2d',
    labelDistrict: '#55534e',
    labelRoad: '#7a776f',
    labelPoi: '#4f4d48',
    labelHalo: '#f7f7f4',
    sky: '#cfe5f2',
    horizon: '#eef4f6',
    fog: '#eef2f2',
    lightColor: '#ffffff',
    lightIntensity: 0.62,
    userLocation: '#1a1c1f',
    userLocationHalo: 'rgba(26, 28, 31, 0.14)',
    laneHalo: '#ffffff',
    stationFill: '#ffffff',
    stationStroke: '#2e3034',
    stationLabel: '#1a1c1f',
    stationPlate: '#ffffff',
    stationPlateShadow: 'rgba(30, 32, 36, 0.28)',
  },
  dark: {
    ground: '#1b1e22',
    groundRural: '#191c1f',
    residential: '#1d2024',
    industrial: '#1e2125',
    park: '#203a26',
    grass: '#25412b',
    wood: '#1d3523',
    farmland: '#1d221e',
    wetland: '#183028',
    sand: '#2a2820',
    water: '#0f2433',
    waterEdge: '#1d3e55',
    waterLine: '#17364a',
    waterLabel: '#7fb3d1',
    aeroway: '#222529',
    roadMajor: '#3a4048',
    roadMajorCasing: '#24282d',
    roadMinor: '#2c3037',
    roadMinorCasing: '#202327',
    roadPath: '#2b2f34',
    rail: '#40454c',
    boundary: '#535a63',
    building2d: '#2a2e33',
    buildingLow: '#2d2f32',
    buildingHigh: '#47484b',
    buildingOutline: '#1f2226',
    labelPlace: '#ebe7de',
    labelDistrict: '#b9b5ad',
    labelRoad: '#959aa1',
    labelPoi: '#b3afa7',
    labelHalo: '#1b1e22',
    sky: '#0d1115',
    horizon: '#20262c',
    fog: '#1d2126',
    lightColor: '#fff1de',
    lightIntensity: 0.45,
    userLocation: '#edeae3',
    userLocationHalo: 'rgba(237, 234, 227, 0.16)',
    laneHalo: '#111316',
    stationFill: '#1b1e22',
    stationStroke: '#edeae3',
    stationLabel: '#f2efe8',
    stationPlate: '#23272c',
    stationPlateShadow: 'rgba(0, 0, 0, 0.5)',
  },
}
