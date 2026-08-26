import { useRef, useState } from 'react'
import { SUPABASE_URL, STORAGE_BUCKET } from '../config'
import { supabase } from '../lib/supabase'
import type { BoardData, FileMeta } from '../types'

interface Props {
  board: BoardData
  updateBoard: (updater: (b: BoardData) => BoardData) => void
}

function publicUrl(path: string) {
  return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${path}`
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export default function Files({ board, updateBoard }: Props) {
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [weekFilter, setWeekFilter] = useState('')
  const [cardFilter, setCardFilter] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const weeks = [...board.weeks].sort((a, b) => a.startDate.localeCompare(b.startDate))

  async function uploadFiles(fileList: FileList | File[]) {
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
          weekId: null,
          cardId: null,
          uploadedAt: new Date().toISOString(),
        }
        updateBoard((b) => ({ ...b, files: [...b.files, meta] }))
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

  const filtered = board.files.filter((f) => {
    if (weekFilter && f.weekId !== weekFilter) return false
    if (cardFilter && f.cardId !== cardFilter) return false
    return true
  })

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto p-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files)
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
          dragOver ? 'border-accent bg-accent/5' : 'border-gray-200 bg-white'
        }`}
      >
        <p className="text-sm text-ink-soft">
          {uploading ? 'Uploading…' : 'Drag files here or click to browse'}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) uploadFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      <div className="flex gap-2">
        <select
          value={weekFilter}
          onChange={(e) => setWeekFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        >
          <option value="">All weeks</option>
          {weeks.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
        <select
          value={cardFilter}
          onChange={(e) => setCardFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        >
          <option value="">All cards</option>
          {board.cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-200 bg-gray-50 text-ink-soft">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Size</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Week</th>
              <th className="px-3 py-2 font-medium">Card</th>
              <th className="px-3 py-2 font-medium">Uploaded</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((f) => (
              <tr key={f.id}>
                <td className="px-3 py-2">
                  <a href={publicUrl(f.path)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    {f.name}
                  </a>
                </td>
                <td className="px-3 py-2 text-ink-soft">{formatSize(f.size)}</td>
                <td className="px-3 py-2 text-ink-soft">{f.mime}</td>
                <td className="px-3 py-2">
                  <select
                    value={f.weekId ?? ''}
                    onChange={(e) => updateFile(f.id, { weekId: e.target.value || null })}
                    className="rounded-lg border border-gray-200 bg-white px-1 py-0.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  >
                    <option value="">—</option>
                    {weeks.map((w) => (
                      <option key={w.id} value={w.id}>{w.label}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <select
                    value={f.cardId ?? ''}
                    onChange={(e) => updateFile(f.id, { cardId: e.target.value || null })}
                    className="rounded-lg border border-gray-200 bg-white px-1 py-0.5 text-xs text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                  >
                    <option value="">—</option>
                    {board.cards.map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2 text-ink-soft">{new Date(f.uploadedAt).toLocaleDateString()}</td>
                <td className="px-3 py-2">
                  <button onClick={() => deleteFile(f)} className="text-red-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-ink-soft">
                  No files.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
