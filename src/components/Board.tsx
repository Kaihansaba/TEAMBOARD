import { DndContext, PointerSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LANES, LANE_BY_ID } from '../config'
import type { LaneConfig } from '../config'
import { displayWeekLabel, nextWeek } from '../lib/board'
import type { BoardData, Card as CardType, LaneId, Week } from '../types'
import CardComp from './Card'
import CardPanel from './CardPanel'

interface Props {
  board: BoardData
  updateBoard: (updater: (b: BoardData) => BoardData) => void
}

const LANE_STROKE: Record<LaneId, string> = {
  kai: 'stroke-amber-400',
  ana: 'stroke-pink-400',
  emmanuel: 'stroke-blue-400',
}

const ROW_Y: Record<LaneId, number> = {
  kai: 126,
  ana: 306,
  emmanuel: 486,
}

const WEEK_NODE = { x: 42, y: 276, width: 144, height: 58 }
const PERSON_X = 260
const PERSON_WIDTH = 126
const PERSON_HEIGHT = 44
const TASK_X = 446
const CARD_WIDTH = 256
const CARD_STEP = 302
const CARD_CONNECTOR_CENTER_OFFSET = 64
const PLUS_WIDTH = 54
const PLUS_HEIGHT = 54
const CANVAS_HEIGHT = 630

interface ConnectorLine {
  key: string
  laneId: LaneId
  d: string
  dashed?: boolean
}

interface CardPlacement {
  card: CardType
  column: number
  laneIds: LaneId[]
  placementLane: LaneId
  top: number
}

interface LaneLayout {
  laneId: LaneId
  lastColumn: number
  droppableWidth: number
}

interface WeekLayout {
  placements: CardPlacement[]
  laneLayouts: Map<LaneId, LaneLayout>
  lines: ConnectorLine[]
  maxColumn: number
}

export default function Board({ board, updateBoard }: Props) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [activeWeekId, setActiveWeekId] = useState<string | null>(null)
  const [activeLanes, setActiveLanes] = useState<Set<LaneId>>(new Set(LANES.map((l) => l.id)))
  const [search, setSearch] = useState('')
  const [weekRailExpanded, setWeekRailExpanded] = useState(true)

  const weeks = useMemo(() => [...board.weeks].sort((a, b) => a.startDate.localeCompare(b.startDate)), [board.weeks])
  const weekById = useMemo(() => new Map(weeks.map((week) => [week.id, week])), [weeks])
  const searchTerm = search.trim().toLowerCase()
  const filteredCards = useMemo(() => {
    if (!searchTerm) return board.cards

    return board.cards.filter((card) => {
      const lane = LANES.find((item) => item.id === card.lane)
      const week = weekById.get(card.weekId)
      const sharedLaneNames = assignedLaneIds(card)
        .map((laneId) => LANE_BY_ID[laneId]?.name)
        .join(' ')
      return [card.title, card.comment, card.note, card.status, lane?.name, sharedLaneNames, week ? displayWeekLabel(week) : null].some((value) =>
        value?.toLowerCase().includes(searchTerm),
      )
    })
  }, [board.cards, searchTerm, weekById])
  const visibleWeeks = useMemo(() => {
    if (!searchTerm) return weeks
    const matchingWeekIds = new Set(filteredCards.map((card) => card.weekId))
    return weeks.filter((week) => matchingWeekIds.has(week.id))
  }, [filteredCards, searchTerm, weeks])
  const latestVisibleWeek = visibleWeeks[visibleWeeks.length - 1] ?? null
  const activeWeek = visibleWeeks.find((w) => w.id === activeWeekId) ?? latestVisibleWeek
  const selectedCard = board.cards.find((c) => c.id === selectedCardId) ?? null
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  useEffect(() => {
    if (visibleWeeks.length === 0) {
      setActiveWeekId(null)
      return
    }
    if (!activeWeekId || !visibleWeeks.some((w) => w.id === activeWeekId)) {
      setActiveWeekId(visibleWeeks[visibleWeeks.length - 1].id)
    }
  }, [activeWeekId, visibleWeeks])

  function toggleLane(id: LaneId) {
    setActiveLanes((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function addWeek() {
    const week = nextWeek(board.weeks)
    setActiveWeekId(week.id)
    updateBoard((b) => ({ ...b, weeks: [...b.weeks, week] }))
  }

  function addCard(weekId: string, lane: LaneId) {
    const card: CardType = {
      id: crypto.randomUUID(),
      weekId,
      lane,
      title: 'New task',
      status: 'received',
      comment: '',
      note: '',
      color: null,
      sharedWith: [],
      createdAt: new Date().toISOString(),
    }
    updateBoard((b) => ({ ...b, cards: [...b.cards, card] }))
    setSelectedCardId(card.id)
  }

  function updateCard(id: string, patch: Partial<CardType>) {
    updateBoard((b) => ({
      ...b,
      cards: b.cards.map((c) => (c.id === id ? normalizeCard({ ...c, ...patch }) : c)),
    }))
  }

  function updateWeek(id: string, patch: Partial<Week>) {
    updateBoard((b) => ({ ...b, weeks: b.weeks.map((w) => (w.id === id ? { ...w, ...patch } : w)) }))
  }

  function deleteCard(id: string) {
    updateBoard((b) => ({ ...b, cards: b.cards.filter((c) => c.id !== id) }))
    setSelectedCardId(null)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over) return
    const [weekId, lane] = String(over.id).split('::') as [string, LaneId]
    const [cardId] = String(active.id).split('::')
    const card = board.cards.find((item) => item.id === cardId)
    if (!card) return

    if (lane === card.lane) {
      updateCard(cardId, { weekId, lane, sharedWith: card.sharedWith ?? [] })
      return
    }

    updateCard(cardId, {
      weekId,
      sharedWith: Array.from(new Set([...(card.sharedWith ?? []), lane])),
    })
  }

  const fileCounts = new Map<string, number>()
  for (const f of board.files) {
    if (f.cardId) fileCounts.set(f.cardId, (fileCounts.get(f.cardId) ?? 0) + 1)
  }

  return (
    <div className="flex h-full">
      <WeekRail
        weeks={visibleWeeks}
        activeWeekId={activeWeek?.id ?? null}
        expanded={weekRailExpanded}
        totalWeekCount={weeks.length}
        searchActive={Boolean(searchTerm)}
        onSelectWeek={setActiveWeekId}
        onAddWeek={addWeek}
        onRenameWeek={(id, labelOverride) => updateWeek(id, { labelOverride })}
        onToggleExpanded={() => setWeekRailExpanded((expanded) => !expanded)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-4 py-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search board"
            className="min-w-64 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <span className="text-xs text-ink-soft">
            {searchTerm
              ? `${filteredCards.length} matching task${filteredCards.length === 1 ? '' : 's'}`
              : `${weeks.length} week${weeks.length === 1 ? '' : 's'}`}
          </span>
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-soft transition hover:bg-gray-50 hover:text-ink"
            >
              Clear
            </button>
          )}
          <div className="flex gap-1.5">
            {LANES.map((lane) => (
              <FilterChip key={lane.id} lane={lane} active={activeLanes.has(lane.id)} onToggle={() => toggleLane(lane.id)} />
            ))}
          </div>
        </div>

        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="min-h-0 flex-1 overflow-auto bg-app">
            {activeWeek ? (
              <WeekCanvas
                week={activeWeek}
                cards={filteredCards.filter((c) => c.weekId === activeWeek.id)}
                activeLanes={activeLanes}
                fileCounts={fileCounts}
                onAddCard={addCard}
                onOpenCard={setSelectedCardId}
                onUpdateCard={updateCard}
                onRenameWeek={(labelOverride) => updateWeek(activeWeek.id, { labelOverride })}
              />
            ) : (
              <div className="p-10 text-sm text-ink-soft">
                {searchTerm ? 'No tasks match your search.' : 'No weeks yet. Use "+ Week" in the left sidebar to start the board.'}
              </div>
            )}
          </div>
        </DndContext>
      </div>

      {selectedCard && (
        <CardPanel
          board={board}
          card={selectedCard}
          onUpdate={(patch) => updateCard(selectedCard.id, patch)}
          onDelete={() => deleteCard(selectedCard.id)}
          onClose={() => setSelectedCardId(null)}
        />
      )}
    </div>
  )
}

interface WeekRailProps {
  weeks: Week[]
  activeWeekId: string | null
  expanded: boolean
  totalWeekCount: number
  searchActive: boolean
  onSelectWeek: (id: string) => void
  onAddWeek: () => void
  onRenameWeek: (id: string, labelOverride: string | null) => void
  onToggleExpanded: () => void
}

function WeekRail({
  weeks,
  activeWeekId,
  expanded,
  totalWeekCount,
  searchActive,
  onSelectWeek,
  onAddWeek,
  onRenameWeek,
  onToggleExpanded,
}: WeekRailProps) {
  return (
    <aside className={`flex shrink-0 flex-col border-r border-gray-200 bg-white transition-[width] ${expanded ? 'w-44' : 'w-14'}`}>
      <div className={`flex items-center border-b border-gray-200 p-2 ${expanded ? 'justify-between' : 'justify-center'}`}>
        {expanded && <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Weeks</p>}
        <button
          type="button"
          onClick={onToggleExpanded}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-xs font-semibold text-ink-soft transition hover:bg-gray-50 hover:text-ink"
          title={expanded ? 'Collapse weeks' : 'Expand weeks'}
          aria-label={expanded ? 'Collapse weeks' : 'Expand weeks'}
        >
          {expanded ? '‹' : '›'}
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2.5">
        {expanded && searchActive && (
          <p className="mb-2 px-1 text-[11px] text-ink-soft">
            {weeks.length} of {totalWeekCount} shown
          </p>
        )}
        <div className="flex flex-col gap-1">
          {weeks.map((w) => {
            const active = w.id === activeWeekId
            const label = displayWeekLabel(w)
            const className = `rounded-lg border text-xs font-medium transition ${
              active
                ? 'border-accent bg-accent/10 text-ink shadow-sm'
                : 'border-gray-200 bg-white text-ink-soft hover:border-accent hover:text-ink'
            }`

            return expanded ? (
              <div
                key={w.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectWeek(w.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSelectWeek(w.id)
                }}
                title={label}
                className={`${className} px-3 py-2 text-left`}
              >
                <EditableWeekLabel
                  label={label}
                  defaultLabel={w.label}
                  onSave={(labelOverride) => onRenameWeek(w.id, labelOverride)}
                />
              </div>
            ) : (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeek(w.id)}
                title={label}
                className={`${className} flex h-9 items-center justify-center px-0`}
              >
                {weekInitial(label)}
              </button>
            )
          })}
          {weeks.length === 0 && <p className={`px-1 text-xs text-ink-soft ${expanded ? '' : 'text-center'}`}>{searchActive ? 'No matches.' : 'No weeks yet.'}</p>}
        </div>
      </div>
      <div className="border-t border-gray-200 p-2">
        <button
          type="button"
          onClick={onAddWeek}
          className="flex w-full items-center justify-center rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-accent-hover"
          title="Add week"
          aria-label="Add week"
        >
          {expanded ? '+ Week' : '+'}
        </button>
      </div>
    </aside>
  )
}

function weekInitial(label: string) {
  const match = label.match(/\d+/)
  return match?.[0] ?? label.slice(0, 1)
}

interface EditableWeekLabelProps {
  label: string
  defaultLabel: string
  onSave: (labelOverride: string | null) => void
}

function EditableWeekLabel({ label, defaultLabel, onSave }: EditableWeekLabelProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(label)
  const cancelingRef = useRef(false)

  useEffect(() => {
    if (!editing) setDraft(label)
  }, [editing, label])

  function save() {
    cancelingRef.current = false
    const trimmed = draft.trim()
    onSave(trimmed && trimmed !== defaultLabel ? trimmed : null)
    setEditing(false)
  }

  function cancel() {
    cancelingRef.current = true
    setDraft(label)
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={() => {
          if (cancelingRef.current) {
            cancelingRef.current = false
            return
          }
          save()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            save()
          }
          if (e.key === 'Escape') {
            e.preventDefault()
            cancel()
          }
        }}
        className="w-full rounded border border-accent bg-white px-1 py-0.5 text-xs font-medium text-ink outline-none"
      />
    )
  }

  return (
    <span
      className="block truncate"
      onClick={(e) => {
        e.stopPropagation()
        setEditing(true)
      }}
      onDoubleClick={(e) => {
        e.stopPropagation()
        setEditing(true)
      }}
    >
      {label}
    </span>
  )
}

function FilterChip({ lane, active, onToggle }: { lane: LaneConfig; active: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
        active ? `${lane.tint} border-accent text-ink` : 'border-gray-200 bg-white text-ink-soft opacity-60 hover:opacity-100'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${lane.accent}`} />
      {lane.name}
    </button>
  )
}

interface WeekCanvasProps {
  week: Week
  cards: CardType[]
  activeLanes: Set<LaneId>
  fileCounts: Map<string, number>
  onAddCard: (weekId: string, lane: LaneId) => void
  onOpenCard: (id: string) => void
  onUpdateCard: (id: string, patch: Partial<CardType>) => void
  onRenameWeek: (labelOverride: string | null) => void
}

function WeekCanvas({ week, cards, activeLanes, fileCounts, onAddCard, onOpenCard, onUpdateCard, onRenameWeek }: WeekCanvasProps) {
  const layout = useMemo(() => buildWeekLayout(week.id, cards), [cards, week.id])
  const canvasWidth = Math.max(960, TASK_X + layout.maxColumn * CARD_STEP + PLUS_WIDTH + 110)
  const weekCenter = {
    x: WEEK_NODE.x + WEEK_NODE.width / 2,
    y: WEEK_NODE.y + WEEK_NODE.height / 2,
  }
  const lines = useMemo(() => {
    const nextLines = [...layout.lines]
    for (const lane of LANES) {
      const y = ROW_Y[lane.id]
      const personLeft = PERSON_X

      nextLines.push({
        key: `${week.id}::${lane.id}::person`,
        laneId: lane.id,
        d: `M ${WEEK_NODE.x + WEEK_NODE.width} ${weekCenter.y} C ${220} ${weekCenter.y} ${210} ${y} ${personLeft} ${y}`,
      })
    }
    return nextLines
  }, [layout.lines, week.id, weekCenter.y])

  return (
    <div className="min-h-full p-6">
      <div className="relative" style={{ width: canvasWidth, height: CANVAS_HEIGHT }}>
        <svg className="pointer-events-none absolute inset-0 z-0" width={canvasWidth} height={CANVAS_HEIGHT} aria-hidden>
          {lines.map((line) => (
            <path
              key={line.key}
              d={line.d}
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={line.dashed ? '6 7' : undefined}
              className={`${LANE_STROKE[line.laneId]} opacity-35`}
            />
          ))}
        </svg>

        <div
          className="absolute z-20 flex items-center justify-center rounded-2xl border border-gray-200 bg-white px-5 text-center font-heading text-sm font-semibold text-ink shadow-sm"
          style={{ left: WEEK_NODE.x, top: WEEK_NODE.y, width: WEEK_NODE.width, height: WEEK_NODE.height }}
        >
          <EditableWeekLabel label={displayWeekLabel(week)} defaultLabel={week.label} onSave={onRenameWeek} />
        </div>

        {LANES.map((lane) => (
          <PersonBranch
            key={lane.id}
            weekId={week.id}
            lane={lane}
            laneLayout={layout.laneLayouts.get(lane.id) ?? null}
            active={activeLanes.has(lane.id)}
            onAddCard={() => onAddCard(week.id, lane.id)}
          />
        ))}

        {layout.placements.map((placement) => (
          <div
            key={`${placement.card.id}::${placement.placementLane}`}
            className={`absolute z-20 ${activeLanes.has(placement.placementLane) ? 'opacity-100' : 'opacity-20'}`}
            style={{ left: TASK_X + (placement.column - 1) * CARD_STEP, top: placement.top }}
          >
            <CardComp
              card={placement.card}
              currentLane={placement.placementLane}
              dragId={`${placement.card.id}::${placement.placementLane}`}
              assignedLanes={placement.laneIds}
              fileCount={fileCounts.get(placement.card.id) ?? 0}
              onOpen={() => onOpenCard(placement.card.id)}
              onUpdate={(patch) => onUpdateCard(placement.card.id, patch)}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

interface PersonBranchProps {
  weekId: string
  lane: LaneConfig
  laneLayout: LaneLayout | null
  active: boolean
  onAddCard: () => void
}

function PersonBranch({ weekId, lane, laneLayout, active, onAddCard }: PersonBranchProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `${weekId}::${lane.id}` })
  const rowY = ROW_Y[lane.id]
  const lastColumn = laneLayout?.lastColumn ?? 0
  const plusLeft = TASK_X + lastColumn * CARD_STEP

  return (
    <div className={`transition ${active ? 'opacity-100' : 'opacity-20'}`}>
      <div
        className={`absolute z-10 flex items-center gap-2 rounded-xl border border-gray-200 ${lane.border} border-l-4 bg-white px-4 font-heading text-sm font-semibold text-ink shadow-sm`}
        style={{
          left: PERSON_X,
          top: rowY - PERSON_HEIGHT / 2,
          width: PERSON_WIDTH,
          height: PERSON_HEIGHT,
        }}
      >
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${lane.accent}`} />
        {lane.name}
      </div>

      <div
        ref={setNodeRef}
        className={`absolute z-10 rounded-2xl transition ${isOver ? 'bg-accent/5 ring-2 ring-accent' : ''}`}
        style={{
          left: TASK_X - 18,
          top: rowY - 76,
          width: laneLayout?.droppableWidth ?? PLUS_WIDTH + 36,
          height: 152,
        }}
      >
        <button
          type="button"
          onClick={onAddCard}
          className={`absolute flex items-center justify-center rounded-xl border-2 border-dashed bg-white/80 text-xl font-semibold transition hover:border-accent hover:text-accent ${
            lastColumn === 0 ? 'border-gray-300 text-gray-300' : 'border-gray-200 text-gray-300'
          }`}
          style={{
            left: 18 + plusLeft - TASK_X,
            top: 49,
            width: PLUS_WIDTH,
            height: PLUS_HEIGHT,
          }}
          title={`Add ${lane.name} task`}
        >
          +
        </button>
      </div>
    </div>
  )
}

function assignedLaneIds(card: CardType): LaneId[] {
  const ids = [card.lane, ...(card.sharedWith ?? [])].filter((laneId): laneId is LaneId =>
    LANES.some((lane) => lane.id === laneId),
  )
  return Array.from(new Set(ids))
}

function buildWeekLayout(weekId: string, cards: CardType[]): WeekLayout {
  const nextColumn = new Map<LaneId, number>()
  const laneLayouts = new Map<LaneId, LaneLayout>()
  const placements: CardPlacement[] = []
  const lines: ConnectorLine[] = []

  for (const lane of LANES) nextColumn.set(lane.id, 1)

  const sortedCards = [...cards].sort((a, b) => {
    const created = a.createdAt.localeCompare(b.createdAt)
    return created || a.id.localeCompare(b.id)
  })

  for (const card of sortedCards) {
    const laneIds = assignedLaneIds(card)
    const shared = laneIds.length > 1
    const column = shared ? Math.max(...laneIds.map((laneId) => nextColumn.get(laneId) ?? 1)) : nextColumn.get(card.lane) ?? 1

    for (const laneId of laneIds) {
      placements.push({
        card,
        column,
        laneIds,
        placementLane: laneId,
        top: ROW_Y[laneId] - CARD_CONNECTOR_CENTER_OFFSET,
      })
    }

    for (const laneId of laneIds) {
      nextColumn.set(laneId, column + 1)
    }
  }

  for (const lane of LANES) {
    const lanePlacements = placements
      .filter((placement) => placement.placementLane === lane.id)
      .sort((a, b) => a.column - b.column || a.card.createdAt.localeCompare(b.card.createdAt) || a.card.id.localeCompare(b.card.id))
    const rowY = ROW_Y[lane.id]
    let previousX = PERSON_X + PERSON_WIDTH
    let previousY = rowY

    if (lanePlacements.length === 0) {
      lines.push({
        key: `${weekId}::${lane.id}::empty`,
        laneId: lane.id,
        d: `M ${previousX} ${rowY} L ${TASK_X} ${rowY}`,
        dashed: true,
      })
    }

    for (const placement of lanePlacements) {
      const targetX = TASK_X + (placement.column - 1) * CARD_STEP
      const targetY = ROW_Y[lane.id]
      lines.push({
        key: `${weekId}::${lane.id}::to-${placement.card.id}`,
        laneId: lane.id,
        d: connectorPath(previousX, previousY, targetX, targetY),
      })
      previousX = targetX + CARD_WIDTH
      previousY = targetY
    }

    const lastColumn = Math.max(0, (nextColumn.get(lane.id) ?? 1) - 1)
    const plusX = TASK_X + lastColumn * CARD_STEP
    if (lanePlacements.length > 0) {
      lines.push({
        key: `${weekId}::${lane.id}::plus`,
        laneId: lane.id,
        d: connectorPath(previousX, previousY, plusX, rowY),
      })
    }

    laneLayouts.set(lane.id, {
      laneId: lane.id,
      lastColumn,
      droppableWidth: Math.max(PLUS_WIDTH + 36, lastColumn * CARD_STEP + PLUS_WIDTH + 36),
    })
  }

  const maxColumn = Math.max(1, ...Array.from(laneLayouts.values()).map((layout) => layout.lastColumn))
  return { placements, laneLayouts, lines, maxColumn }
}

function connectorPath(fromX: number, fromY: number, toX: number, toY: number) {
  if (fromY === toY) return `M ${fromX} ${fromY} L ${toX} ${toY}`
  const elbowX = Math.max(fromX + 24, toX - 24)
  return `M ${fromX} ${fromY} L ${elbowX} ${fromY} L ${elbowX} ${toY} L ${toX} ${toY}`
}

function normalizeCard(card: CardType): CardType {
  return {
    ...card,
    sharedWith: Array.from(new Set(card.sharedWith ?? [])).filter((laneId) => laneId !== card.lane),
  }
}
