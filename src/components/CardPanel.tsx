import { CARD_COLORS, LANES } from '../config'
import { STORAGE_BUCKET } from '../config'
import { displayWeekLabel } from '../lib/board'
import { supabase } from '../lib/supabase'
import type { BoardData, Card, LaneId } from '../types'

interface Props {
  board: BoardData
  card: Card
  onUpdate: (patch: Partial<Card>) => void
  onDelete: () => void
  onClose: () => void
}

function publicUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl
}

const fieldClass =
  'rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent'
const labelClass = 'text-xs font-medium text-ink-soft'

export default function CardPanel({ board, card, onUpdate, onDelete, onClose }: Props) {
  const weeks = [...board.weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const linkedFiles = board.files.filter((f) => f.cardId === card.id)
  const assignedLanes = [card.lane, ...(card.sharedWith ?? [])]

  function toggleSharedLane(laneId: LaneId) {
    if (laneId === card.lane) return
    const sharedWith = new Set(card.sharedWith ?? [])
    if (sharedWith.has(laneId)) sharedWith.delete(laneId)
    else sharedWith.add(laneId)
    onUpdate({ sharedWith: Array.from(sharedWith) })
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/20" onClick={onClose} />
      <aside className="fixed right-0 top-0 z-40 flex h-full w-[380px] flex-col overflow-y-auto border-l border-gray-200 bg-white shadow-[-10px_0_25px_-5px_rgba(0,0,0,0.15)]">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="font-heading text-sm font-semibold text-ink">Edit card</h2>
          <button type="button" onClick={onClose} className="text-ink-soft hover:text-ink">
            ✕
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 p-4">
          <label className="flex flex-col gap-1">
            <span className={labelClass}>Title</span>
            <input value={card.title} onChange={(e) => onUpdate({ title: e.target.value })} className={fieldClass} />
          </label>

          <label className="flex flex-col gap-1">
            <span className={labelClass}>Comment / output</span>
            <textarea
              value={card.comment}
              onChange={(e) => onUpdate({ comment: e.target.value })}
              rows={5}
              className={`resize-none ${fieldClass}`}
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className={labelClass}>Color</span>
            <div className="flex flex-wrap gap-2">
              {CARD_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  onClick={() => onUpdate({ color: c.id === 'none' ? null : c.id })}
                  className={`h-6 w-6 rounded-full ${c.swatch} ${
                    (card.color ?? 'none') === c.id ? 'ring-2 ring-offset-2 ring-accent' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className={labelClass}>Move to lane</span>
            <select
              value={card.lane}
              onChange={(e) => onUpdate({ lane: e.target.value as LaneId })}
              className={fieldClass}
            >
              {LANES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className={labelClass}>Shared with</span>
            <div className="flex flex-wrap gap-2">
              {LANES.map((lane) => {
                const primary = lane.id === card.lane
                const assigned = assignedLanes.includes(lane.id)
                return (
                  <label
                    key={lane.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                      assigned ? `${lane.tint} border-accent text-ink` : 'border-gray-200 bg-white text-ink-soft'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={assigned}
                      disabled={primary}
                      onChange={() => toggleSharedLane(lane.id)}
                      className="h-3.5 w-3.5 accent-current"
                    />
                    <span>{lane.name}{primary ? ' primary' : ''}</span>
                  </label>
                )
              })}
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className={labelClass}>Move to week</span>
            <select value={card.weekId} onChange={(e) => onUpdate({ weekId: e.target.value })} className={fieldClass}>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {displayWeekLabel(w)}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className={labelClass}>Linked files ({linkedFiles.length})</span>
            {linkedFiles.length === 0 ? (
              <p className="text-xs text-ink-soft">No files linked. Link from the Files view.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-gray-100 rounded-lg border border-gray-200">
                {linkedFiles.map((f) => (
                  <li key={f.id} className="px-2 py-1.5 text-xs">
                    <a href={publicUrl(f.path)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                      {f.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-gray-200 p-4">
          <button
            type="button"
            onClick={() => {
              if (confirm(`Delete "${card.title}"? This cannot be undone.`)) onDelete()
            }}
            className="w-full rounded-lg border border-red-200 py-1.5 text-xs font-medium text-red-500 hover:bg-red-50"
          >
            Delete card
          </button>
        </div>
      </aside>
    </>
  )
}
