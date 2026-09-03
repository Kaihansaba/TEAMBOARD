import { useDraggable } from '@dnd-kit/core'
import { useEffect, useState } from 'react'
import { CARD_COLOR_BG, LANES, LANE_BY_ID, STATUSES, STATUS_TINT } from '../config'
import type { Card as CardType, LaneId } from '../types'

interface Props {
  card: CardType
  currentLane: LaneId
  dragId: string
  assignedLanes: LaneId[]
  fileCount: number
  onOpen: () => void
  onUpdate: (patch: Partial<CardType>) => void
}

export default function Card({ card, currentLane, dragId, assignedLanes, fileCount, onOpen, onUpdate }: Props) {
  const [noteDraft, setNoteDraft] = useState(card.note ?? '')
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: dragId,
  })

  useEffect(() => {
    setNoteDraft(card.note ?? '')
  }, [card.note])

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
    : undefined

  const lane = LANE_BY_ID[currentLane]
  const bg = card.color && card.color !== 'none' ? CARD_COLOR_BG[card.color] : STATUS_TINT[card.status]
  const shared = assignedLanes.length > 1

  function toggleSharedLane(laneId: LaneId) {
    if (laneId === card.lane) return
    const sharedWith = new Set(card.sharedWith ?? [])
    if (sharedWith.has(laneId)) sharedWith.delete(laneId)
    else sharedWith.add(laneId)
    onUpdate({ sharedWith: Array.from(sharedWith) })
  }

  function saveNote() {
    const note = noteDraft.trim()
    if (note !== (card.note ?? '')) onUpdate({ note })
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onOpen}
      className={`min-h-32 w-64 shrink-0 cursor-pointer rounded-xl border ${shared ? 'border-dashed border-accent/60 ring-1 ring-accent/10' : 'border-gray-200'} ${lane.border} border-l-4 ${bg} p-4 shadow-sm transition hover:shadow-md ${
        isDragging ? 'shadow-lg' : ''
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="line-clamp-2 font-heading text-sm font-semibold leading-snug text-ink">{card.title}</p>
        <div className="flex shrink-0 items-center gap-1">
          {shared && <span className="rounded-full bg-accent/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-accent">Shared</span>}
          {card.color && card.color !== 'none' && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gray-400" aria-hidden />}
        </div>
      </div>

      <textarea
        value={noteDraft}
        onChange={(e) => setNoteDraft(e.target.value)}
        onBlur={saveNote}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        rows={2}
        placeholder="Short note"
        className="mb-3 block h-10 w-full resize-none rounded-md border border-transparent bg-white/50 px-2 py-1 text-xs leading-snug text-ink-soft outline-none transition placeholder:text-ink-soft/50 focus:border-gray-200 focus:bg-white"
      />

      <div className="mb-2 flex overflow-hidden rounded-lg border border-gray-200 text-[10px]">
        {STATUSES.map((s) => (
          <button
            key={s.id}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onUpdate({ status: s.id })
            }}
            title={s.label}
            className={`flex-1 py-1 font-medium transition ${
              card.status === s.id ? 'bg-ink text-white' : 'bg-white text-ink-soft hover:bg-gray-50'
            }`}
          >
            {s.label[0]}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          {LANES.map((item) => {
            const assigned = assignedLanes.includes(item.id)
            const primary = item.id === card.lane
            return (
              <button
                key={item.id}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleSharedLane(item.id)
                }}
                disabled={primary}
                title={primary ? `${item.name} primary` : `Toggle ${item.name}`}
                className={`flex h-5 w-5 items-center justify-center rounded-full border text-[9px] font-semibold transition ${
                  assigned ? `${item.tint} border-accent text-ink` : 'border-gray-200 bg-white text-ink-soft/50 hover:text-ink-soft'
                } ${primary ? 'cursor-default' : ''}`}
              >
                {item.name[0]}
              </button>
            )
          })}
        </div>

        {fileCount > 0 && (
          <div className="flex items-center gap-1 text-[11px] text-ink-soft">
            <span>📎</span>
            <span>{fileCount}</span>
          </div>
        )}
      </div>
    </div>
  )
}
