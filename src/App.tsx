import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import Board from './components/Board'
import Files from './components/Files'
import { loadBoard, saveBoardDebounced, subscribeToBoard } from './lib/board'
import { supabase } from './lib/supabase'
import type { BoardData } from './types'
import { emptyBoard } from './types'

type View = 'board' | 'files'

export default function App() {
  const [board, setBoard] = useState<BoardData>(emptyBoard)
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorDismissed, setErrorDismissed] = useState(false)
  const [view, setView] = useState<View>('board')
  const updatedAtRef = useRef<string>(new Date(0).toISOString())
  const fileInputRef = useRef<HTMLInputElement>(null)
  const loadedSessionTokenRef = useRef<string | null>(null)

  useEffect(() => {
    let mounted = true
    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!mounted) return
        if (sessionError) {
          setError(String(sessionError.message))
          setErrorDismissed(false)
        }
        setSession(data.session)
      })
      .finally(() => {
        if (mounted) setAuthLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
      if (!nextSession) {
        setBoard(emptyBoard)
        updatedAtRef.current = new Date(0).toISOString()
        loadedSessionTokenRef.current = null
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session) {
      setLoading(false)
      return
    }

    const sessionToken = session.access_token
    if (loadedSessionTokenRef.current === sessionToken) {
      setLoading(false)
      return
    }
    loadedSessionTokenRef.current = sessionToken

    let cancelled = false
    setLoading(true)
    loadBoard()
      .then(({ data, updatedAt }) => {
        if (cancelled) return
        setBoard(data)
        updatedAtRef.current = updatedAt
      })
      .catch((err) => {
        loadedSessionTokenRef.current = null
        setError(String(err.message ?? err))
        setErrorDismissed(false)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [session?.access_token])

  useEffect(() => {
    if (!session) return
    return subscribeToBoard((data, updatedAt) => {
      if (updatedAt > updatedAtRef.current) {
        updatedAtRef.current = updatedAt
        setBoard(data)
      }
    })
  }, [session?.access_token])

  const updateBoard = useCallback((updater: (b: BoardData) => BoardData) => {
    setBoard((prev) => {
      const next = updater(prev)
      saveBoardDebounced(next, (updatedAt) => {
        updatedAtRef.current = updatedAt
      })
      return next
    })
  }, [])

  function exportJson() {
    const blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `board-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function importJson(file: File) {
    file
      .text()
      .then((text) => {
        const parsed = JSON.parse(text) as BoardData
        if (!confirm('Replace the current board with this file? This cannot be undone.')) return
        updateBoard(() => parsed)
      })
      .catch((err) => alert('Could not read that file: ' + err.message))
  }

  async function logout() {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) {
      setError(String(signOutError.message))
      setErrorDismissed(false)
    }
  }

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-app font-sans text-sm text-ink-soft">
        Checking session…
      </div>
    )
  }

  if (!session) {
    return <LoginScreen />
  }

  return (
    <div className="flex h-screen flex-col bg-app font-sans">
      <header className="flex items-center gap-4 border-b border-gray-200 bg-white px-4 py-3">
        <div className="flex flex-col leading-none">
          <span className="font-heading text-lg font-extrabold tracking-tight text-ink">KEYZ</span>
          <span className="mt-1 h-[3px] w-6 rounded-full bg-brand" />
        </div>
        <nav className="flex gap-1 rounded-lg bg-gray-100 p-0.5">
          {(['board', 'files'] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition ${
                view === v ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {v}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={exportJson}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-gray-50"
          >
            Export JSON
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-gray-50"
          >
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) importJson(file)
              e.target.value = ''
            }}
          />
          <button
            onClick={logout}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-ink-soft hover:bg-gray-50"
          >
            Log out
          </button>
        </div>
      </header>

      {error && !errorDismissed && (
        <div className="flex items-center justify-between border-b border-red-200 bg-red-50 px-4 py-1.5 text-xs text-red-700">
          <span>{error}</span>
          <button onClick={() => setErrorDismissed(true)} className="ml-3 text-red-400 hover:text-red-700">
            ✕
          </button>
        </div>
      )}

      <main className="min-h-0 flex-1">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-ink-soft">Loading board…</div>
        ) : view === 'board' ? (
          <Board board={board} updateBoard={updateBoard} />
        ) : (
          <Files board={board} updateBoard={updateBoard} />
        )}
      </main>
    </div>
  )
}

function LoginScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setLoginError(null)

    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setLoginError(error.message)
      setSubmitting(false)
    }
  }

  return (
    <div className="flex h-screen items-center justify-center bg-app px-4 font-sans">
      <form onSubmit={login} className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex flex-col leading-none">
          <span className="font-heading text-xl font-extrabold tracking-tight text-ink">KEYZ</span>
          <span className="mt-1 h-[3px] w-7 rounded-full bg-brand" />
        </div>

        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-ink outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </label>
        </div>

        {loginError && <p className="mt-3 text-xs leading-relaxed text-red-600">{loginError}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-5 w-full rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </div>
  )
}
