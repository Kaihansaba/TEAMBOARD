import { useEffect, useMemo, useRef, useState } from 'react'
import { STORAGE_BUCKET } from '../config'
import { displayWeekLabel } from '../lib/board'
import { supabase } from '../lib/supabase'
import type { BoardData, Card, FileMeta, Week } from '../types'

interface Props {
  board: BoardData
  updateBoard: (updater: (b: BoardData) => BoardData) => void
}

interface Folder {
  id: string
  weekId: string | null
  label: string
  files: FileMeta[]
}

const UNSORTED_FOLDER_ID = 'unsorted'

function publicUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function fileIcon(mime: string) {
  if (mime.includes('pdf')) return 'PDF'
  if (mime.includes('word') || mime.includes('document')) return 'DOC'
  if (mime.includes('sheet') || mime.includes('excel') || mime.includes('spreadsheet')) return 'XLS'
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PPT'
  if (mime.includes('zip') || mime.includes('compressed')) return 'ZIP'
  return 'FILE'
}

export default function Files({ board, updateBoard }: Props) {
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [weekFilter, setWeekFilter] = useState('')
  const [cardFilter, setCardFilter] = useState('')
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
  const [focusedFolderId, setFocusedFolderId] = useState<string>(UNSORTED_FOLDER_ID)
  const inputRef = useRef<HTMLInputElement>(null)
  const folderRefs = useRef<Map<string, HTMLElement>>(new Map())

  const weeks = useMemo(() => [...board.weeks].sort((a, b) => a.startDate.localeCompare(b.startDate)), [board.weeks])
  const mostRecentWeek = weeks[weeks.length - 1] ?? null
  const cardById = useMemo(() => new Map(board.cards.map((card) => [card.id, card])), [board.cards])

  const folders = useMemo(() => buildFolders(board.files, weeks), [board.files, weeks])
  const searchTerm = search.trim().toLowerCase()
  const visibleFolders = useMemo(
    () =>
      folders.map((folder) => ({
        ...folder,
        files: searchTerm ? folder.files.filter((file) => file.name.toLowerCase().includes(searchTerm)) : folder.files,
      })),
    [folders, searchTerm],
  )

  useEffect(() => {
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (mostRecentWeek) next.add(folderIdForWeek(mostRecentWeek.id))
      return next
    })
  }, [mostRecentWeek?.id])

  useEffect(() => {
    if (!searchTerm) return
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      for (const folder of visibleFolders) {
        if (folder.files.length > 0) next.add(folder.id)
      }
      return next
    })
  }, [searchTerm, visibleFolders])

  async function uploadFiles(fileList: FileList | File[], targetWeekId: string | null = targetWeekForFolder(focusedFolderId)) {
    setUploading(true)
    try {
      for (const file of Array.from(fileList)) {
        const path = `${crypto.randomUUID()}-${file.name}`
        const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file)
        if (error) {
          alert(`Failed to upload ${file.name}: ${error.message}`)
          continue
        }
        const meta: FileMeta = {
          id: crypto.randomUUID(),
          name: file.name,
          path,
          mime: file.type || 'application/octet-stream',
          size: file.size,
          weekId: targetWeekId,
          cardId: null,
          uploadedAt: new Date().toISOString(),
        }
        updateBoard((b) => ({ ...b, files: [...b.files, meta] }))
        setExpandedFolders((prev) => new Set(prev).add(folderIdForWeek(targetWeekId)))
        setFocusedFolderId(folderIdForWeek(targetWeekId))
      }
    } finally {
      setUploading(false)
    }
  }

  async function deleteFile(f: FileMeta) {
    if (!confirm(`Delete "${f.name}"? This cannot be undone.`)) return
    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([f.path])
    if (error) {
      alert(`Failed to delete from storage: ${error.message}`)
      return
    }
    updateBoard((b) => ({ ...b, files: b.files.filter((x) => x.id !== f.id) }))
  }

  function updateFile(id: string, patch: Partial<FileMeta>) {
    updateBoard((b) => ({ ...b, files: b.files.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))
  }

  function toggleFolder(folder: Folder) {
    setFocusedFolderId(folder.id)
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(folder.id)) next.delete(folder.id)
      else next.add(folder.id)
      return next
    })
  }

  function focusFolder(folderId: string) {
    setFocusedFolderId(folderId)
    setExpandedFolders((prev) => new Set(prev).add(folderId))
    window.requestAnimationFrame(() => {
      folderRefs.current.get(folderId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function handleWeekFilter(weekId: string) {
    setWeekFilter(weekId)
    if (weekId) focusFolder(folderIdForWeek(weekId))
  }

  function handleCardFilter(cardId: string) {
    setCardFilter(cardId)
    const card = cardById.get(cardId)
    if (card) focusFolder(folderIdForWeek(card.weekId))
  }

  const focusedFolder = folders.find((folder) => folder.id === focusedFolderId) ?? folders[0]
  const hasAnyFiles = board.files.length > 0

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto bg-app p-4">
      <UploadZone
        dragOver={dragOver}
        uploading={uploading}
        targetLabel={focusedFolder?.label ?? 'Unsorted'}
        inputRef={inputRef}
        onDragOver={() => setDragOver(true)}
        onDragLeave={() => setDragOver(false)}
        onDrop={(files) => uploadFiles(files)}
        onBrowse={(files) => uploadFiles(files)}
      />

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search files"
          className="min-w-64 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
        <select
          value={weekFilter}
          onChange={(e) => handleWeekFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        >
          <option value="">All weeks</option>
          {weeks.map((w) => (
            <option key={w.id} value={w.id}>
              {displayWeekLabel(w)}
            </option>
          ))}
        </select>
        <select
          value={cardFilter}
          onChange={(e) => handleCardFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        >
          <option value="">All cards</option>
          {board.cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {!hasAnyFiles ? (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <div>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-gray-200 bg-gray-50 text-xl text-ink-soft">
              FILE
            </div>
            <p className="font-heading text-sm font-semibold text-ink">No files yet</p>
            <p className="mt-1 text-xs text-ink-soft">Drop files above or click the upload area to browse.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleFolders.map((folder) => (
            <FileFolder
              key={folder.id}
              folder={folder}
              allFilesCount={folders.find((x) => x.id === folder.id)?.files.length ?? 0}
              expanded={expandedFolders.has(folder.id) || Boolean(searchTerm && folder.files.length > 0)}
              focused={focusedFolderId === folder.id}
              weeks={weeks}
              cards={board.cards}
              cardById={cardById}
              registerRef={(el) => {
                if (el) folderRefs.current.set(folder.id, el)
                else folderRefs.current.delete(folder.id)
              }}
              onToggle={() => toggleFolder(folder)}
              onFocus={() => setFocusedFolderId(folder.id)}
              onDrop={(files) => uploadFiles(files, folder.weekId)}
              onUpdateFile={updateFile}
              onDeleteFile={deleteFile}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function buildFolders(files: FileMeta[], weeks: Week[]): Folder[] {
  return [
    {
      id: UNSORTED_FOLDER_ID,
      weekId: null,
      label: 'Unsorted',
      files: files.filter((file) => !file.weekId),
    },
    ...weeks.map((week) => ({
      id: folderIdForWeek(week.id),
      weekId: week.id,
      label: displayWeekLabel(week),
      files: files.filter((file) => file.weekId === week.id),
    })),
  ]
}

function folderIdForWeek(weekId: string | null) {
  return weekId ? `week:${weekId}` : UNSORTED_FOLDER_ID
}

function targetWeekForFolder(folderId: string) {
  return folderId === UNSORTED_FOLDER_ID ? null : folderId.replace(/^week:/, '')
}

interface UploadZoneProps {
  dragOver: boolean
  uploading: boolean
  targetLabel: string
  inputRef: React.RefObject<HTMLInputElement>
  onDragOver: () => void
  onDragLeave: () => void
  onDrop: (files: FileList) => void
  onBrowse: (files: FileList) => void
}

function UploadZone({ dragOver, uploading, targetLabel, inputRef, onDragOver, onDragLeave, onDrop, onBrowse }: UploadZoneProps) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        onDragOver()
      }}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault()
        onDragLeave()
        if (e.dataTransfer.files.length) onDrop(e.dataTransfer.files)
      }}
      onClick={() => inputRef.current?.click()}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
        dragOver ? 'border-accent bg-accent/5' : 'border-gray-200 bg-white'
      }`}
    >
      <p className="text-sm text-ink-soft">{uploading ? 'Uploading...' : 'Drag files here or click to browse'}</p>
      <p className="mt-1 text-xs text-ink-soft">Target folder: {targetLabel}</p>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onBrowse(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

interface FileFolderProps {
  folder: Folder
  allFilesCount: number
  expanded: boolean
  focused: boolean
  weeks: Week[]
  cards: Card[]
  cardById: Map<string, Card>
  registerRef: (el: HTMLElement | null) => void
  onToggle: () => void
  onFocus: () => void
  onDrop: (files: FileList) => void
  onUpdateFile: (id: string, patch: Partial<FileMeta>) => void
  onDeleteFile: (file: FileMeta) => void
}

function FileFolder({
  folder,
  allFilesCount,
  expanded,
  focused,
  weeks,
  cards,
  cardById,
  registerRef,
  onToggle,
  onFocus,
  onDrop,
  onUpdateFile,
  onDeleteFile,
}: FileFolderProps) {
  const [folderDragOver, setFolderDragOver] = useState(false)

  return (
    <section
      ref={registerRef}
      onFocus={onFocus}
      onDragOver={(e) => {
        e.preventDefault()
        setFolderDragOver(true)
        onFocus()
      }}
      onDragLeave={() => setFolderDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setFolderDragOver(false)
        if (e.dataTransfer.files.length) onDrop(e.dataTransfer.files)
      }}
      className={`overflow-hidden rounded-xl border bg-white shadow-sm transition ${
        focused ? 'border-accent ring-2 ring-accent/10' : folderDragOver ? 'border-accent' : 'border-gray-200'
      }`}
      tabIndex={-1}
    >
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-gray-50">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-sm text-ink-soft">
          {expanded ? '▾' : '▸'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FolderIcon />
            <span className="truncate font-heading text-sm font-semibold text-ink">{folder.label}</span>
          </div>
        </div>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-ink-soft">
          {allFilesCount} file{allFilesCount === 1 ? '' : 's'}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 p-4">
          {folder.files.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {folder.files.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  linkedCard={file.cardId ? cardById.get(file.cardId) ?? null : null}
                  weeks={weeks}
                  cards={cards}
                  onUpdate={(patch) => onUpdateFile(file.id, patch)}
                  onDelete={() => onDeleteFile(file)}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/60 px-4 py-8 text-center text-xs text-ink-soft">
              No files yet
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function FolderIcon() {
  return (
    <span className="relative h-4 w-5 shrink-0 rounded-[3px] border border-gray-300 bg-gray-100">
      <span className="absolute -top-1 left-0 h-2 w-2.5 rounded-t-[3px] border border-b-0 border-gray-300 bg-gray-100" />
    </span>
  )
}

interface FileCardProps {
  file: FileMeta
  linkedCard: Card | null
  weeks: Week[]
  cards: Card[]
  onUpdate: (patch: Partial<FileMeta>) => void
  onDelete: () => void
}

function FileCard({ file, linkedCard, weeks, cards, onUpdate, onDelete }: FileCardProps) {
  const [relinkOpen, setRelinkOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const fileUrl = publicUrl(file.path)
  const isImage = file.mime.startsWith('image/')

  function openFile() {
    setPreviewOpen(true)
  }

  async function downloadFile() {
    setDownloading(true)
    try {
      const response = await fetch(fileUrl)
      if (!response.ok) throw new Error(`Download failed with status ${response.status}`)

      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = file.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
    } catch (err) {
      alert(`Could not download "${file.name}". ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <article
      onClick={openFile}
      className="group relative min-h-56 cursor-pointer overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition hover:border-accent/50 hover:shadow-md"
    >
      <div className="flex h-28 items-center justify-center border-b border-gray-100 bg-gray-50">
        {isImage ? (
          <img src={fileUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <span className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-ink-soft shadow-sm">
            {fileIcon(file.mime)}
          </span>
        )}
      </div>

      <div className="p-3">
        <p className="truncate font-heading text-sm font-semibold text-ink" title={file.name}>
          {file.name}
        </p>
        <p className="mt-1 text-xs text-ink-soft">
          {formatSize(file.size)} · {formatDate(file.uploadedAt)}
        </p>
        {linkedCard && (
          <span className="mt-3 inline-flex max-w-full rounded-full bg-accent/10 px-2 py-1 text-[11px] font-medium text-ink-soft">
            <span className="truncate">Linked: {linkedCard.title}</span>
          </span>
        )}
      </div>

      <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            openFile()
          }}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-ink-soft shadow-sm hover:text-accent"
        >
          Open
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            void downloadFile()
          }}
          disabled={downloading}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-ink-soft shadow-sm hover:text-accent"
        >
          {downloading ? 'Saving...' : 'Download'}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            setRelinkOpen((open) => !open)
          }}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-ink-soft shadow-sm hover:text-accent"
        >
          Re-link
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-red-500 shadow-sm hover:bg-red-50"
        >
          Delete
        </button>
      </div>

      {relinkOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2 top-11 z-20 w-56 rounded-xl border border-gray-200 bg-white p-3 shadow-lg"
        >
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">Week</span>
            <select
              value={file.weekId ?? ''}
              onChange={(e) => onUpdate({ weekId: e.target.value || null })}
              className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="">Unsorted</option>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {displayWeekLabel(w)}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-2 block">
            <span className="mb-1 block text-[11px] font-medium text-ink-soft">Task</span>
            <select
              value={file.cardId ?? ''}
              onChange={(e) => onUpdate({ cardId: e.target.value || null })}
              className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            >
              <option value="">No linked task</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {previewOpen && <FilePreviewModal file={file} fileUrl={fileUrl} onClose={() => setPreviewOpen(false)} />}
    </article>
  )
}

interface FilePreviewModalProps {
  file: FileMeta
  fileUrl: string
  onClose: () => void
}

function FilePreviewModal({ file, fileUrl, onClose }: FilePreviewModalProps) {
  const isImage = file.mime.startsWith('image/')
  const isPdf = file.mime.includes('pdf')

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
    >
      <div
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-heading text-sm font-semibold text-ink">{file.name}</p>
            <p className="text-xs text-ink-soft">
              {formatSize(file.size)} · {formatDate(file.uploadedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center bg-gray-50 p-4">
          {isImage ? (
            <img src={fileUrl} alt={file.name} className="max-h-[75vh] max-w-full object-contain" />
          ) : isPdf ? (
            <iframe src={fileUrl} title={file.name} className="h-[75vh] w-full rounded-lg border border-gray-200 bg-white" />
          ) : (
            <div className="rounded-xl border border-gray-200 bg-white px-6 py-8 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold text-ink-soft">
                {fileIcon(file.mime)}
              </div>
              <p className="font-heading text-sm font-semibold text-ink">{file.name}</p>
              <p className="mt-1 text-xs text-ink-soft">This file type cannot be previewed in the app.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
