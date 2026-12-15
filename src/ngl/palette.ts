import type { Theme } from '../hooks'

/**
 * NGL chart colours: the first four slots of the site's validated lane palette (src/lanes.ts),
 * re-checked with the dataviz validator in both modes (light mode: one pair at the CVD floor, so
 * every chart also carries a legend, gaps and tooltips). Accent = the site's brand accent.
 */
const BASE = {
  dark: { blue: '#3987e5', orange: '#d95926', green: '#199e70', gold: '#c98500' },
  light: { blue: '#2a78d6', orange: '#d4541f', green: '#13875f', gold: '#a86f00' },
}

export const PAL = {
  dark: {
    ...BASE.dark,
    accent: '#ffa028',
    muted: '#9a9aa2',
    band: 'rgb(154 154 162 / 0.3)',
    tight: BASE.dark.orange,
    loose: BASE.dark.blue,
    gulf: BASE.dark.blue,
    west: BASE.dark.green,
    modes: { rail: BASE.dark.blue, pipeline: BASE.dark.orange, truck: BASE.dark.green, marine: BASE.dark.gold },
  },
  light: {
    ...BASE.light,
    accent: '#111113',
    muted: '#5f5f66',
    band: 'rgb(95 95 102 / 0.25)',
    tight: BASE.light.orange,
    loose: BASE.light.blue,
    gulf: BASE.light.blue,
    west: BASE.light.green,
    modes: { rail: BASE.light.blue, pipeline: BASE.light.orange, truck: BASE.light.green, marine: BASE.light.gold },
  },
} satisfies Record<Theme, unknown>
