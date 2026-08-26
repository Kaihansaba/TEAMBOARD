import type { LaneId, Status } from './types'

export interface LaneConfig {
  id: LaneId
  name: string
  tint: string // soft wash background for zones/chips
  accent: string // dot color (bg utility)
  border: string // left-edge accent border (border-l-{color} utility)
}

export const LANES: LaneConfig[] = [
  { id: 'kai', name: 'Kai', tint: 'bg-amber-50', accent: 'bg-amber-300', border: 'border-l-amber-300' },
  { id: 'ana', name: 'Ana', tint: 'bg-pink-50', accent: 'bg-pink-300', border: 'border-l-pink-300' },
  { id: 'emmanuel', name: 'Emmanuel', tint: 'bg-blue-50', accent: 'bg-blue-300', border: 'border-l-blue-300' },
]

export const LANE_BY_ID: Record<LaneId, LaneConfig> = {
  kai: LANES[0],
  ana: LANES[1],
  emmanuel: LANES[2],
}

export const STATUSES: { id: Status; label: string }[] = [
  { id: 'received', label: 'Received' },
  { id: 'working', label: 'Working on it' },
  { id: 'done', label: 'Done' },
]

// Background tint applied to the card face to reflect status, muted/pastel.
export const STATUS_TINT: Record<Status, string> = {
  received: 'bg-white',
  working: 'bg-orange-50',
  done: 'bg-emerald-50',
}

// Fixed palette for the optional card color override — muted pastels, not saturated.
export const CARD_COLORS: { id: string; label: string; swatch: string; bg: string }[] = [
  { id: 'none', label: 'Default', swatch: 'bg-white border border-gray-300', bg: '' },
  { id: 'red', label: 'Red', swatch: 'bg-red-300', bg: 'bg-red-50' },
  { id: 'orange', label: 'Orange', swatch: 'bg-orange-300', bg: 'bg-orange-50' },
  { id: 'green', label: 'Green', swatch: 'bg-green-300', bg: 'bg-green-50' },
  { id: 'blue', label: 'Blue', swatch: 'bg-blue-300', bg: 'bg-blue-50' },
  { id: 'purple', label: 'Purple', swatch: 'bg-purple-300', bg: 'bg-purple-50' },
  { id: 'gray', label: 'Gray', swatch: 'bg-gray-300', bg: 'bg-gray-100' },
]

export const CARD_COLOR_BG: Record<string, string> = Object.fromEntries(
  CARD_COLORS.filter((c) => c.id !== 'none').map((c) => [c.id, c.bg]),
)

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const STORAGE_BUCKET = 'team-files'
export const BOARD_ROW_ID = 1
