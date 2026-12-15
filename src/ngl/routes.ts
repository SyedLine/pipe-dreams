import { greatCircle, unwrapTo, type LngLat } from '../geo'

/**
 * NGL flows, built the same way as the crude lanes (src/lanes.ts): land legs through named waypoints,
 * ocean crossings as great circles, Asia on the western world copy so Pacific crossings stay in one
 * piece. The Panama leg follows the canal itself (Colón, Gatun, Culebra Cut, Miraflores, Balboa).
 * Line widths are uniform (no route-level public volumes), as the legend says.
 */
export type RouteGroup = 'west' | 'gulf' | 'domestic'
export type RouteMode = 'rail' | 'pipe' | 'marine'
export interface NglRoute {
  id: string
  group: RouteGroup
  mode: RouteMode
  name: string
  /** Alternate routing, drawn dashed */
  alt?: boolean
  voyage?: 'prince_rupert_japan' | 'ferndale_japan' | 'usgc_japan_panama' | 'usgc_japan_cape'
  path: LngLat[]
}

const EDM: LngLat = [-113.21333, 53.71278]
const RUPERT: LngLat = [-130.32, 54.23]
const WATSON: LngLat = [-130.27, 54.29]
const FERNDALE: LngLat = [-122.60778, 48.86056]
const FREEPORT: LngLat = [-95.35694, 28.95944]
const CHIBA: LngLat = [140.10636, 35.60728]
const ULSAN: LngLat = [129.317, 35.55]
const NINGBO: LngLat = [121.6245, 29.8603]

/** Ocean leg from a North American port across the Pacific to an Asian port (western copy). */
function pacific(start: LngLat[], from: LngLat, approach: LngLat[], port: LngLat): LngLat[] {
  const first: LngLat = [unwrapTo(approach[0][0], from[0] - 180), approach[0][1]]
  const ocean = greatCircle(from, first, 96)
  const coastal = [...approach.slice(1), port].map(([lon, lat]): LngLat => [unwrapTo(lon, first[0]), lat])
  return [...start, ...ocean, ...coastal]
}

// Prince Rupert out through Dixon Entrance / Hecate Strait
const RUPERT_OUT: LngLat[] = [RUPERT, [-131.0, 54.15], [-132.2, 54.05]]
const DIXON: LngLat = [-133.4, 54.0]
// Ferndale out through Haro Strait and the Strait of Juan de Fuca
const FERNDALE_OUT: LngLat[] = [FERNDALE, [-122.85, 48.65], [-123.2, 48.3], [-123.9, 48.25], [-124.75, 48.45]]
const JDF: LngLat = [-125.2, 48.45]
// US Gulf to the Panama Canal and through it, Caribbean side to Pacific side
const GULF_TO_PANAMA: LngLat[] = [
  FREEPORT,
  [-94.6, 28.6],
  [-91.0, 25.5],
  [-87.2, 22.2], // Yucatán Channel
  [-84.0, 18.0],
  [-80.6, 12.4],
  [-79.95, 9.6], // approach to Colón
  [-79.92, 9.36], // Colón breakwater
  [-79.92, 9.27], // Gatun Locks
  [-79.86, 9.17], // Gatun Lake
  [-79.7, 9.12], // Gamboa
  [-79.65, 9.06], // Culebra Cut
  [-79.6, 9.0], // Miraflores Locks
  [-79.55, 8.92], // Balboa
  [-79.48, 8.6], // Gulf of Panama
  [-79.75, 7.5], // Punta Mala
  [-82.0, 7.0],
  [-86.5, 9.5], // off Costa Rica
  [-91.5, 12.6], // off Guatemala
  [-97.5, 14.8], // Gulf of Tehuantepec
  [-104.5, 17.8],
]
// Open-ocean great circle starts west of Mexico, clear of the coast
const PANAMA_EXIT: LngLat = [-111.0, 20.5]
// Atlantic, Cape of Good Hope, Indian Ocean, Malacca, South China Sea, Japan (true longitudes)
const CAPE_ROUTE: LngLat[] = [
  FREEPORT,
  [-94.6, 28.6],
  [-88.0, 25.6],
  [-82.0, 24.4], // Florida Straits
  [-79.6, 25.6],
  [-74.0, 27.0],
  [-55.0, 18.0],
  [-35.0, 2.0],
  [-15.0, -18.0],
  [5.0, -32.0],
  [18.5, -36.3], // Cape of Good Hope
  [35.0, -36.0],
  [60.0, -25.0],
  [80.0, -8.0],
  [94.5, 5.6], // off Aceh
  [98.5, 4.0],
  [103.6, 1.2], // Singapore Strait
  [107.0, 5.0],
  [113.0, 12.0],
  [119.5, 19.5], // Luzon Strait
  [127.0, 26.0],
  [134.0, 32.0],
  [139.7, 34.9],
  CHIBA,
]

export const NGL_ROUTES: NglRoute[] = [
  { id: 'montney-edm', group: 'domestic', mode: 'pipe', name: 'Montney gas liquids to the Edmonton hub', path: [[-120.84667, 56.2525], [-118.8, 55.2], [-116.0, 54.5], EDM] },
  {
    id: 'edm-rupert',
    group: 'west',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Prince Rupert',
    path: [EDM, [-114.6, 53.55], [-116.5, 53.4], [-118.08, 52.87], [-120.0, 53.35], [-122.75, 53.92], [-125.0, 54.2], [-127.2, 54.75], [-128.6, 54.5], RUPERT],
  },
  { id: 'edm-watson', group: 'west', mode: 'rail', name: 'Rail, Edmonton hub to Watson Island', path: [[-128.6, 54.5], [-129.6, 54.35], WATSON] },
  {
    id: 'edm-ferndale',
    group: 'west',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Ferndale, WA',
    path: [EDM, [-113.8, 52.3], [-114.07, 51.05], [-116.0, 51.2], [-117.2, 50.9], [-119.0, 50.7], [-120.33, 50.67], [-121.45, 49.65], [-122.3, 49.15], FERNDALE],
  },
  {
    id: 'rupert-japan',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Prince Rupert to Japan',
    voyage: 'prince_rupert_japan',
    path: pacific(RUPERT_OUT, DIXON, [[141.5, 35.2], [140.2, 34.75], [139.75, 35.2]], CHIBA),
  },
  {
    id: 'rupert-korea',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Prince Rupert to South Korea',
    path: pacific(RUPERT_OUT, DIXON, [[142.0, 41.6], [140.4, 41.45], [138.5, 40.0], [131.0, 37.0]], ULSAN),
  },
  {
    id: 'rupert-china',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Prince Rupert to China',
    path: pacific(RUPERT_OUT, DIXON, [[140.8, 34.4], [135.0, 33.0], [131.2, 30.6], [125.0, 30.0]], NINGBO),
  },
  {
    id: 'ferndale-asia',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Ferndale to Asia',
    voyage: 'ferndale_japan',
    path: pacific(FERNDALE_OUT, JDF, [[141.5, 35.0], [140.2, 34.75], [139.75, 35.2]], CHIBA),
  },
  {
    id: 'edm-conway',
    group: 'domestic',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Conway, KS (the domestic alternative)',
    path: [EDM, [-110.7, 52.1], [-106.6, 50.9], [-104.6, 50.45], [-102.0, 49.0], [-101.3, 48.23], [-98.8, 46.9], [-97.4, 44.4], [-96.7, 41.3], [-97.2, 39.6], [-97.78639, 38.36944]],
  },
  { id: 'belvieu-freeport', group: 'gulf', mode: 'pipe', name: 'Mont Belvieu to Sweeny and Freeport', path: [[-94.87444, 29.86028], [-95.3, 29.5], [-95.74944, 29.07972], FREEPORT] },
  {
    id: 'freeport-panama',
    group: 'gulf',
    mode: 'marine',
    name: 'VLGC, US Gulf to Japan via the Panama Canal',
    voyage: 'usgc_japan_panama',
    path: pacific(GULF_TO_PANAMA, PANAMA_EXIT, [[141.0, 34.4], [140.2, 34.75], [139.75, 35.2]], CHIBA),
  },
  {
    id: 'freeport-cape',
    group: 'gulf',
    mode: 'marine',
    alt: true,
    name: 'VLGC, US Gulf to Japan via the Cape of Good Hope (alternate)',
    voyage: 'usgc_japan_cape',
    path: CAPE_ROUTE,
  },
]

export const ROUTE_GROUP_LABEL: Record<RouteGroup, string> = {
  west: 'Canadian West Coast to Asia',
  gulf: 'US Gulf Coast to Asia',
  domestic: 'Domestic flows',
}
