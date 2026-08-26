import type { RealtimeChannel } from '@supabase/supabase-js'
import { BOARD_ROW_ID } from '../config'
import type { BoardData, Week } from '../types'
import { emptyBoard } from '../types'
import { supabase } from './supabase'

export interface LoadedBoard {
  data: BoardData
  updatedAt: string
}

async function requireSession() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession()

  if (error) throw error
  if (!session) throw new Error('Not authenticated')
}

export async function loadBoard(): Promise<LoadedBoard> {
  await requireSession()

  const { data, error } = await supabase
    .from('board')
    .select('data, updated_at')
    .eq('id', BOARD_ROW_ID)
    .single()

  if (error) throw error
  return {
    data: (data?.data as BoardData) ?? emptyBoard,
    updatedAt: data?.updated_at ?? new Date(0).toISOString(),
  }
}

export async function saveBoard(data: BoardData): Promise<string> {
  await requireSession()

  const updatedAt = new Date().toISOString()
  const { error } = await supabase
    .from('board')
    .update({ data, updated_at: updatedAt })
    .eq('id', BOARD_ROW_ID)

  if (error) throw error
  return updatedAt
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

export function saveBoardDebounced(
  data: BoardData,
  onSaved: (updatedAt: string) => void,
  delay = 500,
) {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveBoard(data)
      .then(onSaved)
      .catch((err) => console.error('Failed to save board', err))
  }, delay)
}

export function subscribeToBoard(
  onRemoteUpdate: (data: BoardData, updatedAt: string) => void,
): () => void {
  const channel: RealtimeChannel = supabase
    .channel('board-changes')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'board', filter: `id=eq.${BOARD_ROW_ID}` },
      (payload) => {
        const row = payload.new as { data: BoardData; updated_at: string }
        if (row?.data) onRemoteUpdate(row.data, row.updated_at)
      },
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

// --- Week helpers ---

function isoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function formatWeekLabel(date: Date): string {
  const week = isoWeekNumber(date)
  const day = date.getDate()
  const month = date.toLocaleString('en-US', { month: 'short' })
  return `W${week} · ${day} ${month}`
}

function mondayOf(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay() || 7
  if (day !== 1) d.setDate(d.getDate() - day + 1)
  d.setHours(0, 0, 0, 0)
  return d
}

export function nextWeek(weeks: Week[]): Week {
  const sorted = [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const last = sorted[sorted.length - 1]
  const base = last ? mondayOf(new Date(last.startDate)) : mondayOf(new Date())
  const next = new Date(base)
  if (last) next.setDate(next.getDate() + 7)
  return {
    id: crypto.randomUUID(),
    label: formatWeekLabel(next),
    startDate: next.toISOString().slice(0, 10),
  }
}
