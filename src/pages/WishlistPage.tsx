import { Check, Gift, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select, Textarea } from '@/components/ui/Field'
import { IconButton } from '@/components/ui/IconButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { useLive } from '@/hooks/useLive'
import { useToast } from '@/hooks/useToast'
import { deleteWish, listWishes, saveWish } from '@/services/libraryService'
import type { Wish, WishInput } from '@/types/library'
import { PRIORITY_LABEL, type Priority } from '@/types/planner'
import { authErrorMessage } from '@/utils/authErrors'
import { formatLongDate } from '@/utils/datetime'
import { formatRupiah } from '@/utils/format'
import { toJpegDataUrl } from '@/utils/image'

function WishForm({ wish, onSubmit }: { wish: Wish | null; onSubmit: (input: Omit<WishInput, 'achieved_at'>) => Promise<void> }) {
  const [name, setName] = useState(wish?.name ?? '')
  const [description, setDescription] = useState(wish?.description ?? '')
  const [category, setCategory] = useState(wish?.category ?? '')
  const [priority, setPriority] = useState<Priority>(wish?.priority ?? 'medium')
  const [price, setPrice] = useState(wish?.target_price?.toString() ?? '')
  const [image, setImage] = useState(wish?.image ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImage(await toJpegDataUrl(file, 640, false))
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit({
        name: name.trim(),
        description,
        category: category.trim(),
        priority,
        target_price: price === '' ? null : Number(price),
        image,
      })
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input label="Nama barang atau keinginan" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Textarea label="Deskripsi" maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
      <Input
        label="Target harga (Rp, opsional)"
        inputMode="numeric"
        value={price}
        onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))}
        hint={price ? formatRupiah(Number(price)) : undefined}
      />
      <Select label="Prioritas" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
        {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </Select>
      <Input label="Kategori" maxLength={40} value={category} onChange={(e) => setCategory(e.target.value)} />
      <Input label="Gambar (opsional)" type="file" accept="image/*" className="py-2" onChange={pick} />
      {image && (
        <div className="flex items-center gap-3">
          <img src={image} alt="Pratinjau" className="size-20 rounded-xl object-cover" />
          <Button variant="quiet" onClick={() => setImage(null)}>Hapus gambar</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Button type="submit" className="w-full" loading={busy} disabled={!name.trim()}>Simpan</Button>
    </form>
  )
}

export function WishlistPage() {
  const { membership } = useAuth()
  return membership ? <Wishlist workspaceId={membership.workspaceId} /> : null
}

function Wishlist({ workspaceId }: { workspaceId: string }) {
  const fetcher = useCallback(() => listWishes(workspaceId), [workspaceId])
  const { data, error, reload } = useLive(fetcher, 'wishes')
  const toast = useToast()
  const [editing, setEditing] = useState<Wish | 'new' | null>(null)
  const [removing, setRemoving] = useState<Wish | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'open' | 'done'>('open')

  const run = async (action: () => Promise<void>, success?: string) => {
    try {
      await action()
      if (success) toast({ tone: 'success', title: success })
      await reload()
    } catch (e) {
      toast({ tone: 'error', title: 'Gagal', description: authErrorMessage(e) })
    }
  }

  const shown = (data ?? []).filter((w) => (tab === 'done') === (w.achieved_at !== null))

  return (
    <>
      <PageHeader
        title="Wishlist"
        description="Hal-hal yang ingin kalian wujudkan"
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4.5" aria-hidden="true" /> Tambah wishlist
          </Button>
        }
      />
      <div className="mb-6 flex gap-2">
        {(['open', 'done'] as const).map((t) => (
          <Button key={t} variant={tab === t ? 'primary' : 'secondary'} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === 'open' ? 'Diinginkan' : 'Riwayat tercapai'}
          </Button>
        ))}
      </div>

      {error && (
        <Card role="alert" className="mb-4">
          <p className="text-bad">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => void reload()}>Coba lagi</Button>
        </Card>
      )}

      {!data ? (
        !error && <Skeleton className="h-28" />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Gift}
          title={tab === 'open' ? 'Wishlist masih kosong' : 'Belum ada yang tercapai'}
          description={tab === 'open' ? 'Tambahkan keinginan pertama kalian.' : 'Wishlist yang ditandai tercapai akan muncul di sini.'}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((w) => (
            <li key={w.id} className="min-w-0 rounded-2xl border border-line bg-surface p-4">
              {w.image && <img src={w.image} alt="" className="mb-3 h-40 w-full rounded-xl object-cover" />}
              <p className="font-medium break-all">{w.name}</p>
              {w.target_price !== null && <p className="text-lg font-medium">{formatRupiah(w.target_price)}</p>}
              <p className="text-sm break-all text-ink-soft">
                {[`Prioritas ${PRIORITY_LABEL[w.priority].toLowerCase()}`, w.category].filter(Boolean).join(' · ')}
              </p>
              {w.achieved_at && <p className="text-sm text-ok">Tercapai {formatLongDate(new Date(w.achieved_at))}</p>}
              {w.description && <p className="mt-1 text-sm break-all whitespace-pre-wrap">{w.description}</p>}
              <div className="mt-3 flex items-center gap-1">
                <Button
                  variant="secondary"
                  className="mr-auto"
                  onClick={() =>
                    void run(
                      () => saveWish(workspaceId, { achieved_at: w.achieved_at ? null : new Date().toISOString() }, w.id),
                      w.achieved_at ? 'Dikembalikan ke daftar' : 'Wishlist tercapai',
                    )
                  }
                >
                  {w.achieved_at ? <RotateCcw className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                  {w.achieved_at ? 'Batalkan' : 'Tercapai'}
                </Button>
                <IconButton label={`Ubah ${w.name}`} onClick={() => setEditing(w)}>
                  <Pencil className="size-4.5" aria-hidden="true" />
                </IconButton>
                <IconButton label={`Hapus ${w.name}`} onClick={() => setRemoving(w)}>
                  <Trash2 className="size-4.5" aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Wishlist baru' : 'Ubah wishlist'}>
        {editing && (
          <WishForm
            key={editing === 'new' ? 'new' : editing.id}
            wish={editing === 'new' ? null : editing}
            onSubmit={async (input) => {
              await saveWish(workspaceId, input, editing === 'new' ? undefined : editing.id, editing === 'new' ? null : editing)
              toast({ tone: 'success', title: 'Wishlist disimpan' })
              setEditing(null)
              await reload()
            }}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Hapus wishlist ini?"
        description={`"${removing?.name ?? ''}" akan dihapus permanen.`}
        confirmLabel="Hapus"
        tone="danger"
        loading={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          setBusy(true)
          await run(() => deleteWish(removing!.id))
          setBusy(false)
          setRemoving(null)
        }}
      />
    </>
  )
}
