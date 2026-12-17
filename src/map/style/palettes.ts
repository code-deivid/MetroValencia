/**
 * The cartographic palette (revision 2.2-R, after docs/references/metrovlc-referencia-visual.webp):
 * a white architectural model under daylight, natural greens and a luminous Mediterranean. The
 * railway lines are the only saturated *man-made* colour. There is one palette: the app is light.
 */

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
  /** Station name plate: a white pill with a soft shadow. */
  stationPlate: string
  stationPlateShadow: string
  /** Walking connections: a neutral ink, never a line colour. */
  walk: string
}

export const PALETTE: MapPalette = {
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
  walk: '#55565a',
}
