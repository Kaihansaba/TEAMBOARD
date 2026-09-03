export type LaneId = 'kai' | 'ana' | 'emmanuel'

export type Status = 'received' | 'working' | 'done'

export interface Week {
  id: string
  label: string
  labelOverride?: string | null
  startDate: string // ISO date, e.g. 2026-08-24
}

export interface Card {
  id: string
  weekId: string
  lane: LaneId
  title: string
  status: Status
  comment: string
  note?: string
  color: string | null
  sharedWith?: LaneId[]
  createdAt: string
}

export interface FileMeta {
  id: string
  name: string
  path: string
  mime: string
  size: number
  weekId: string | null
  cardId: string | null
  uploadedAt: string
}

export interface BoardData {
  weeks: Week[]
  cards: Card[]
  files: FileMeta[]
}

export const emptyBoard: BoardData = {
  weeks: [],
  cards: [],
  files: [],
}
