import { useDraggable } from '@dnd-kit/core'
import { CARD_COLOR_BG, LANE_BY_ID, STATUSES, STATUS_TINT } from '../config'
import type { Card as CardType, Status } from '../types'

interface Props {
  card: CardType
  fileCount: number
  onOpen: () => void
  onStatusChange: (status: Status) => void
}

export default function Card({ card, fileCount, onOpen, onStatusChange }: Props) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
  })

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
    : undefined

  const lane = LANE_BY_ID[card.lane]
  const bg = card.color && card.color !== 'none' ? CARD_COLOR_BG[card.color] : STATUS_TINT[card.status]

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onOpen}
      className={`min-h-32 w-64 shrink-0 cursor-pointer rounded-xl border border-gray-200 ${lane.border} border-l-4 ${bg} p-4 shadow-sm transition hover:shadow-md ${
        isDragging ? 'shadow-lg' : ''
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="line-clamp-2 font-heading text-sm font-semibold leading-snug text-ink">{card.title}</p>
        {card.color && card.color !== 'none' && (
          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gray-400" aria-hidden />
        )}
      </div>

      {card.comment && <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-ink-soft">{card.comment}</p>}

      <div className="mb-2 flex overflow-hidden rounded-lg border border-gray-200 text-[10px]">
        {STATUSES.map((s) => (
          <button
            key={s.id}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onStatusChange(s.id)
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

      {fileCount > 0 && (
        <div className="flex items-center gap-1 text-[11px] text-ink-soft">
          <span>📎</span>
          <span>{fileCount}</span>
        </div>
      )}
    </div>
  )
}
