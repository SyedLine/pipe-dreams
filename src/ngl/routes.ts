import type { LngLat } from '../geo'

/**
 * Schematic NGL flows. Asia is drawn on the western world copy (lon - 360) so Pacific crossings
 * stay in one piece; MapLibre repeats features on every world copy, so the same points also show
 * at their true longitudes. Line widths are uniform (no route-level public volumes), as the legend says.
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
  /** Voyage days key in assumptions.json (marine legs) */
  voyage?: 'prince_rupert_japan' | 'ferndale_japan' | 'usgc_japan_panama' | 'usgc_japan_cape'
  path: LngLat[]
}

const W = (lon: number) => lon - 360
const EDM: LngLat = [-113.21333, 53.71278]
const RUPERT: LngLat = [-130.32, 54.23]
const WATSON: LngLat = [-130.27, 54.29]
const FERNDALE: LngLat = [-122.60778, 48.86056]
const FREEPORT: LngLat = [-95.35694, 28.95944]
const CHIBA: LngLat = [W(140.10636), 35.60728]
const ULSAN: LngLat = [W(129.317), 35.55]
const NINGBO: LngLat = [W(121.6245), 29.8603]

export const NGL_ROUTES: NglRoute[] = [
  { id: 'montney-edm', group: 'domestic', mode: 'pipe', name: 'Montney gas liquids to the Edmonton hub', path: [[-120.84667, 56.2525], [-117.5, 55.3], EDM] },
  {
    id: 'edm-rupert',
    group: 'west',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Prince Rupert',
    path: [EDM, [-116.5, 53.4], [-118.08, 52.87], [-122.75, 53.92], [-127.2, 54.75], RUPERT],
  },
  { id: 'edm-watson', group: 'west', mode: 'rail', name: 'Rail, Edmonton hub to Watson Island', path: [[-127.2, 54.75], [-129.4, 54.45], WATSON] },
  {
    id: 'edm-ferndale',
    group: 'west',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Ferndale, WA',
    path: [EDM, [-114.07, 51.05], [-117.2, 50.9], [-120.33, 50.67], [-121.9, 49.6], [-122.9, 49.2], FERNDALE],
  },
  {
    id: 'rupert-japan',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Prince Rupert to Japan',
    voyage: 'prince_rupert_japan',
    path: [RUPERT, [-135, 53], [W(180), 48.5], [W(160), 41.5], CHIBA],
  },
  { id: 'rupert-korea', group: 'west', mode: 'marine', name: 'VLGC, Prince Rupert to South Korea', path: [[W(160), 41.5], [W(136), 37.5], ULSAN] },
  { id: 'rupert-china', group: 'west', mode: 'marine', name: 'VLGC, Prince Rupert to China', path: [[W(136), 37.5], [W(126), 32], NINGBO] },
  {
    id: 'ferndale-asia',
    group: 'west',
    mode: 'marine',
    name: 'VLGC, Ferndale to Asia',
    voyage: 'ferndale_japan',
    path: [FERNDALE, [-123.2, 48.3], [-124.9, 48.45], [-140, 45.5], [W(175), 42], [W(155), 37], CHIBA],
  },
  {
    id: 'edm-conway',
    group: 'domestic',
    mode: 'rail',
    name: 'Rail, Edmonton hub to Conway, KS (the domestic alternative)',
    path: [EDM, [-104.6, 50.45], [-101.3, 48.23], [-97.4, 44.4], [-96.7, 41.3], [-97.78639, 38.36944]],
  },
  { id: 'belvieu-freeport', group: 'gulf', mode: 'pipe', name: 'Mont Belvieu to Sweeny and Freeport', path: [[-94.87444, 29.86028], [-95.4, 29.45], [-95.74944, 29.07972], FREEPORT] },
  {
    id: 'freeport-panama',
    group: 'gulf',
    mode: 'marine',
    name: 'VLGC, US Gulf to Japan via the Panama Canal',
    voyage: 'usgc_japan_panama',
    path: [FREEPORT, [-90, 24.5], [-86, 21.3], [-81, 14], [-79.9, 9.35], [-79.55, 8.9], [-85, 7.5], [-110, 13], [-140, 22], [W(175), 30], CHIBA],
  },
  {
    id: 'freeport-cape',
    group: 'gulf',
    mode: 'marine',
    alt: true,
    name: 'VLGC, US Gulf to Japan via the Cape of Good Hope (alternate)',
    voyage: 'usgc_japan_cape',
    path: [FREEPORT, [-86, 24.5], [-80.5, 24.6], [-65, 22], [-35, 2], [-5, -25], [18.5, -36.5], [45, -30], [80, -5], [95, 5.5], [103.8, 1.3], [110, 8], [120, 20], [130, 30], [140.10636, 35.60728]],
  },
]

export const ROUTE_GROUP_LABEL: Record<RouteGroup, string> = {
  west: 'Canadian West Coast to Asia',
  gulf: 'US Gulf Coast to Asia',
  domestic: 'Domestic flows',
}
