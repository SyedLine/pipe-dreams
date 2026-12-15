import { useEffect, useRef } from 'react'
import { Map as MapLibreMap, NavigationControl, setWorkerUrl, type LngLatBoundsLike, type MapMouseEvent } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { ExpressionSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { FeatureCollection, LineString, Point } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import { smooth } from '../geo'
import type { Theme } from '../hooks'
import type { NglNode } from './data'
import { PAL } from './palette'
import { NGL_ROUTES, type RouteGroup } from './routes'

setWorkerUrl(workerUrl)

// Same basemaps as the crude map, so both desks read as one product.
const STYLE: Record<Theme, string> = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
}
const FONT = ['Montserrat Medium', 'Open Sans Regular', 'Noto Sans Regular']
const INK: Record<Theme, { node: string; halo: string; label: string; muted: string }> = {
  dark: { node: '#ececee', halo: '#050506', label: '#ececee', muted: '#5c5c63' },
  light: { node: '#111113', halo: '#ffffff', label: '#111113', muted: '#b4b4ba' },
}
/** Pacific frame: Western Canada, the US Gulf and North Asia. World frame adds the Cape route. */
const PACIFIC: LngLatBoundsLike = [
  [-238, 6],
  [-78, 60],
]
const WORLD: LngLatBoundsLike = [
  [-330, -44],
  [30, 62],
]

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}
interface Props {
  theme: Theme
  nodes: NglNode[]
  winner: 'west' | 'gulf'
  active: RouteGroup | null
  world: boolean
  padding: Padding
  onRoute: (g: RouteGroup | null, routeId?: string) => void
  onNode: (id: string | null) => void
  onHover: (g: RouteGroup | null) => void
}

function routeFeatures(): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: NGL_ROUTES.map((r) => ({
      type: 'Feature',
      properties: { id: r.id, group: r.group, mode: r.mode, alt: r.alt ? 1 : 0 },
      geometry: { type: 'LineString', coordinates: r.mode === 'marine' ? smooth(r.path) : r.path },
    })),
  }
}
function nodeFeatures(nodes: NglNode[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: nodes.map((n) => ({
      type: 'Feature',
      properties: { id: n.id, kind: n.kind, label: n.name.replace(/ \(.*\)$/, '') },
      // Asian demand points live on the western world copy next to the Pacific routes
      geometry: { type: 'Point', coordinates: [n.kind === 'demand' ? n.lon - 360 : n.lon, n.lat] },
    })),
  }
}

export default function NglMapView({ theme, nodes, winner, active, world, padding, onRoute, onNode, onHover }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const ready = useRef(false)
  const cb = useRef({ onRoute, onNode, onHover })
  cb.current = { onRoute, onNode, onHover }
  const latest = useRef({ theme, winner, active, nodes })
  latest.current = { theme, winner, active, nodes }

  const restyle = () => {
    const map = mapRef.current
    if (!map || !ready.current) return
    const { theme, winner, active } = latest.current
    const c = PAL[theme]
    const ink = INK[theme]
    const g = ['get', 'group'] as ExpressionSpecification
    // Winning export route in its colour with a glow; the losing route muted; domestic flows neutral.
    const color: ExpressionSpecification = [
      'match',
      g,
      'west',
      winner === 'west' ? c.west : ink.muted,
      'gulf',
      winner === 'gulf' ? c.gulf : ink.muted,
      theme === 'dark' ? '#8e8e93' : '#7a7a80',
    ]
    const focus = active ?? null
    const opacity: ExpressionSpecification = focus ? ['case', ['==', g, focus], 1, 0.3] : ['match', g, 'domestic', 0.75, 0.95]
    const width: ExpressionSpecification = ['case', ['==', g, focus ?? '-'], 3.4, ['==', g, winner], 2.8, 2]
    for (const id of ['r-rail', 'r-pipe', 'r-marine', 'r-alt']) {
      map.setPaintProperty(id, 'line-color', color)
      map.setPaintProperty(id, 'line-opacity', opacity)
      map.setPaintProperty(id, 'line-width', width)
    }
    map.setPaintProperty('r-ties', 'line-color', color)
    map.setPaintProperty('r-ties', 'line-opacity', opacity)
    map.setPaintProperty('r-glow', 'line-color', winner === 'west' ? c.west : c.gulf)
    map.setFilter('r-glow', ['all', ['==', g, winner], ['==', ['get', 'alt'], 0]])
    map.setPaintProperty('n-circle', 'circle-color', ['match', ['get', 'kind'], 'p66', c.accent, ink.node])
    map.setPaintProperty('n-circle', 'circle-stroke-color', ink.halo)
    map.setPaintProperty('n-label', 'text-color', ink.label)
    map.setPaintProperty('n-label', 'text-halo-color', ink.halo)
  }

  const install = (map: MapLibreMap) => {
    map.addSource('routes', { type: 'geojson', data: routeFeatures() })
    map.addSource('nodes', { type: 'geojson', data: nodeFeatures(latest.current.nodes) })
    const base = { source: 'routes', type: 'line' as const, layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const } }
    map.addLayer({ ...base, id: 'r-glow', paint: { 'line-width': 9, 'line-blur': 6, 'line-opacity': 0.45 } })
    map.addLayer({ ...base, id: 'r-pipe', filter: ['==', ['get', 'mode'], 'pipe'] })
    map.addLayer({ ...base, id: 'r-rail', filter: ['==', ['get', 'mode'], 'rail'] })
    // Railroad cross-ties, as on the crude map
    map.addLayer({
      source: 'routes',
      type: 'line',
      id: 'r-ties',
      filter: ['==', ['get', 'mode'], 'rail'],
      layout: { 'line-cap': 'butt' },
      paint: { 'line-width': 7, 'line-dasharray': [0.25, 2.2] },
    })
    map.addLayer({ ...base, id: 'r-marine', filter: ['all', ['==', ['get', 'mode'], 'marine'], ['==', ['get', 'alt'], 0]], paint: { 'line-dasharray': [0.6, 1.8] } })
    map.addLayer({ source: 'routes', type: 'line', id: 'r-alt', filter: ['==', ['get', 'alt'], 1], layout: { 'line-cap': 'butt' }, paint: { 'line-dasharray': [3, 2.5] } })
    map.addLayer({ source: 'routes', type: 'line', id: 'r-hit', paint: { 'line-width': 16, 'line-opacity': 0 } })
    map.addLayer({
      id: 'n-circle',
      type: 'circle',
      source: 'nodes',
      paint: { 'circle-radius': ['match', ['get', 'kind'], 'demand', 5, 'p66', 5.5, 4.5], 'circle-stroke-width': 2 },
    })
    map.addLayer({
      id: 'n-label',
      type: 'symbol',
      source: 'nodes',
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['literal', FONT],
        'text-size': 11,
        'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
        'text-radial-offset': 0.9,
        'text-justify': 'auto',
        'text-max-width': 12,
      },
      paint: { 'text-halo-width': 1.5 },
    })
    ready.current = true
    restyle()
  }

  useEffect(() => {
    const node = el.current
    if (!node) return
    const map = new MapLibreMap({
      container: node,
      style: STYLE[latest.current.theme],
      bounds: world ? WORLD : PACIFIC,
      fitBoundsOptions: { padding },
      minZoom: 0,
      maxZoom: 9,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    })
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    mapRef.current = map
    map.on('style.load', () => install(map))
    map.on('mousemove', (e: MapMouseEvent) => {
      if (!ready.current) return
      const f = map.queryRenderedFeatures(e.point, { layers: ['n-circle', 'r-hit'] })[0]
      map.getCanvas().style.cursor = f ? 'pointer' : ''
      cb.current.onHover(f && f.layer.id === 'r-hit' ? (f.properties?.group as RouteGroup) : null)
    })
    map.on('click', (e: MapMouseEvent) => {
      const n = map.queryRenderedFeatures(e.point, { layers: ['n-circle'] })[0]
      if (n) return cb.current.onNode(n.properties?.id as string)
      const r = map.queryRenderedFeatures(e.point, { layers: ['r-hit'] })[0]
      cb.current.onRoute(r ? (r.properties?.group as RouteGroup) : null, r?.properties?.id as string | undefined)
    })
    const ro = new ResizeObserver(() => map.resize())
    ro.observe(node)
    return () => {
      ro.disconnect()
      ready.current = false
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const firstTheme = useRef(true)
  useEffect(() => {
    if (firstTheme.current) {
      firstTheme.current = false
      return
    }
    ready.current = false
    mapRef.current?.setStyle(STYLE[theme])
  }, [theme])

  const frameKey = `${world}|${padding.top},${padding.right},${padding.bottom},${padding.left}`
  const firstFrame = useRef(true)
  useEffect(() => {
    if (firstFrame.current) {
      firstFrame.current = false
      return
    }
    mapRef.current?.fitBounds(world ? WORLD : PACIFIC, { padding, duration: 600 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(restyle, [theme, winner, active])

  return (
    <div className="absolute inset-0">
      <div ref={el} className="h-full w-full" />
    </div>
  )
}
