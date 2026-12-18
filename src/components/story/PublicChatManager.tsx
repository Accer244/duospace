import { X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { ReminderManager } from '@/components/story/ReminderManager'
import { useToast } from '@/hooks/useToast'
import { addBlockedWord, clearChat, getBlockedWords, getChatManage, removeBlockedWord, setChatEnabled, type ChatManage } from '@/services/publicChatService'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

/** Pengaturan obrolan umum di halaman depan: hidup/mati dan hapus semua pesan. */
export function PublicChatManager() {
  const toast = useToast()
  const [state, setState] = useState<ChatManage | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)

  const [words, setWords] = useState<string[]>([])
  const [word, setWord] = useState('')
  const [wordBusy, setWordBusy] = useState(false)
  const [wordError, setWordError] = useState<string | null>(null)

  const load = () =>
    Promise.all([getChatManage(), getBlockedWords()]).then(
      ([s, w]) => {
        setState(s)
        setWords(w)
        setLoadError(null)
      },
      (e) => setLoadError(authErrorMessage(e)),
    )

  const addWord = async (e: FormEvent) => {
    e.preventDefault()
    if (word.trim().length < 2) return
    setWordBusy(true)
    setWordError(null)
    try {
      await addBlockedWord(word)
      setWord('')
      setWords(await getBlockedWords())
    } catch (err) {
      setWordError(authErrorMessage(err))
    }
    setWordBusy(false)
  }
  const dropWord = async (w: string) => {
    setWordBusy(true)
    try {
      await removeBlockedWord(w)
      setWords((list) => list.filter((x) => x !== w))
    } catch (err) {
      toast({ tone: 'error', title: 'Gagal menghapus kata', description: authErrorMessage(err) })
    }
    setWordBusy(false)
  }
  useEffect(() => {
    void load()
  }, [])

  const toggle = async () => {
    if (!state) return
    setBusy(true)
    try {
      await setChatEnabled(!state.enabled)
      toast({ tone: 'success', title: state.enabled ? 'Obrolan umum dimatikan' : 'Obrolan umum dinyalakan' })
      await load()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal menyimpan', description: authErrorMessage(e) })
    }
    setBusy(false)
  }

  return (
    <div className="mt-12 border-t border-line pt-8">
      <h2 className="text-2xl">Obrolan umum</h2>
      <p className="mt-1 text-ink-soft">
        Widget obrolan kecil di kanan bawah halaman depan. Siapa pun bisa menulis tanpa akun, memakai nama samaran. Pesan hilang setelah 24 jam. Tautan ditolak, ada pembatas kecepatan, dan pesan yang dilaporkan tiga pengunjung otomatis disembunyikan. Hapus pesan lewat tombol Hapus di widget saat kamu melihat halaman depan. Kata terlarang dan pesan pengingat diatur di bawah.
      </p>
      <Card className="mt-6 space-y-5">
        {loadError ? (
          <p role="alert" className="text-bad">
            {loadError}
          </p>
        ) : !state ? (
          <p className="text-ink-soft">Memuat…</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">{state.enabled ? 'Menyala' : 'Mati'}</p>
                <p className="text-sm text-ink-soft">
                  {state.count} pesan dalam 24 jam terakhir{state.reported > 0 ? `, ${state.reported} pernah dilaporkan` : ''}.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.enabled}
                aria-label="Obrolan umum"
                disabled={busy}
                onClick={() => void toggle()}
                className={cn('relative h-8 w-14 flex-none rounded-full transition-colors disabled:opacity-60', state.enabled ? 'bg-sky-deep' : 'bg-line')}
              >
                <span className={cn('absolute top-1 left-1 size-6 rounded-full bg-white shadow transition-transform', state.enabled && 'translate-x-6')} />
              </button>
            </div>
            <Button variant="secondary" disabled={state.count === 0} onClick={() => setConfirm(true)}>
              Hapus semua pesan
            </Button>

            <div className="border-t border-line pt-5">
              <h3 className="text-lg">Kata terlarang</h3>
              <p className="mt-1 text-sm text-ink-soft">
                Pesan atau nama samaran yang memuat kata ini ditolak. Huruf besar dan kecil dianggap sama, dan kata dicocokkan di dalam kalimat (kata "bodo" juga menolak "bodoh").
              </p>
              <form className="mt-3 flex items-end gap-2" onSubmit={addWord}>
                <div className="min-w-0 flex-1">
                  <Input label="Tambah kata" value={word} maxLength={40} onChange={(e) => setWord(e.target.value)} placeholder="mis. katakasar" error={wordError ?? undefined} />
                </div>
                <Button type="submit" loading={wordBusy} disabled={word.trim().length < 2}>
                  Tambah
                </Button>
              </form>
              {words.length === 0 ? (
                <p className="mt-3 text-sm text-ink-soft">Belum ada kata terlarang.</p>
              ) : (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Daftar kata terlarang">
                  {words.map((w) => (
                    <li key={w} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 py-1 pr-1 pl-3 text-sm">
                      {w}
                      <button type="button" onClick={() => void dropWord(w)} disabled={wordBusy} aria-label={`Hapus kata ${w}`} className="grid size-6 place-items-center rounded-full text-ink-soft hover:bg-line">
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <ReminderManager />
          </>
        )}
      </Card>
      <ConfirmDialog
        open={confirm}
        title="Hapus semua pesan obrolan?"
        description="Semua pesan obrolan umum dihapus dan tidak bisa dikembalikan."
        confirmLabel="Hapus semua"
        tone="danger"
        loading={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setBusy(true)
          try {
            await clearChat()
            setConfirm(false)
            await load()
          } catch (e) {
            toast({ tone: 'error', title: 'Gagal menghapus', description: authErrorMessage(e) })
          }
          setBusy(false)
        }}
      />
    </div>
  )
}
