import { useEffect, useState, type FormEvent } from 'react'
import { TermsText } from '@/components/public/TermsText'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/hooks/useToast'
import { getTerms, saveTerms } from '@/services/termsService'
import { TERMS_AGREE_MAX, TERMS_BODY_MAX, TERMS_TITLE_MAX, type Terms, type TermsFrequency } from '@/types/terms'
import { authErrorMessage } from '@/utils/authErrors'
import { cn } from '@/utils/cn'

const FREQUENCY: { value: TermsFrequency; title: string; text: string }[] = [
  { value: 'every5h', title: 'Setiap 5 jam', text: 'Ditanya lagi 5 jam setelah menyetujui, juga bila halaman dibiarkan terbuka. Pengingat yang terus muncul.' },
  { value: 'once', title: 'Sekali per perangkat', text: 'Ditanya lagi hanya bila persyaratan diubah.' },
  { value: 'session', title: 'Setiap membuka website', text: 'Ditanya lagi setiap pengunjung membuka website di tab atau jendela baru.' },
]

/** Persyaratan dan kerahasiaan yang harus disetujui tamu sebelum melihat halaman depan atau halaman masuk. */
export function TermsManager() {
  const toast = useToast()
  const [saved, setSaved] = useState<Terms | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<Omit<Terms, 'version'> | null>(null)
  const [reask, setReask] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = () =>
    getTerms().then(
      (t) => {
        setSaved(t)
        setForm({ enabled: t.enabled, title: t.title, body: t.body, agree_label: t.agree_label, frequency: t.frequency })
        setLoadError(null)
      },
      (e) => setLoadError(authErrorMessage(e)),
    )
  useEffect(() => {
    void load()
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form) return
    setBusy(true)
    setError(null)
    try {
      const v = await saveTerms({ ...form, title: form.title.trim(), body: form.body.trim(), agree_label: form.agree_label.trim() }, reask)
      toast({
        tone: 'success',
        title: 'Persyaratan disimpan',
        description: saved && v > saved.version ? 'Pengunjung lama akan diminta menyetujui lagi.' : undefined,
      })
      setReask(false)
      await load()
    } catch (err) {
      setError(authErrorMessage(err))
    }
    setBusy(false)
  }

  const textChanged = !!saved && !!form && (saved.title !== form.title.trim() || saved.body !== form.body.trim() || saved.agree_label !== form.agree_label.trim())

  return (
    <div className="mt-12 border-t border-line pt-8">
      <h2 className="text-2xl">Persyaratan sebelum membuka website</h2>
      <p className="mt-1 text-ink-soft">
        Tamu yang belum masuk melihat layar ini lebih dulu di halaman depan dan halaman masuk, dan isi halaman baru dimuat setelah mereka menyetujuinya. Anggota yang sudah masuk tidak ditanya. Ini persetujuan dan pengingat, bukan kunci: siapa pun yang tahu alamatnya tetap bisa menekan setuju. Untuk membatasi siapa yang bisa mencoba masuk, pakai Akses halaman depan (PIN) di atas.
      </p>
      <Card className="mt-6">
        {loadError ? (
          <p role="alert" className="text-bad">
            {loadError}
          </p>
        ) : !form ? (
          <p className="text-ink-soft">Memuat…</p>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="size-5 accent-sky-deep" />
              Tampilkan persyaratan ke tamu
            </label>
            <Input label="Judul" maxLength={TERMS_TITLE_MAX} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div>
              <Textarea
                label="Isi persyaratan"
                rows={10}
                maxLength={TERMS_BODY_MAX}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
              <p className="mt-1 flex justify-between gap-3 text-sm text-ink-soft">
                <span>Baris kosong memisah paragraf. Awali baris dengan "- " untuk membuat butir.</span>
                <span className="shrink-0 tabular-nums">
                  {form.body.length}/{TERMS_BODY_MAX}
                </span>
              </p>
            </div>
            <Input label="Kalimat di kotak centang" maxLength={TERMS_AGREE_MAX} value={form.agree_label} onChange={(e) => setForm({ ...form, agree_label: e.target.value })} />
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Seberapa sering ditanya</legend>
              {FREQUENCY.map((o) => (
                <label
                  key={o.value}
                  className={cn('flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors', form.frequency === o.value ? 'border-sky-deep bg-sky-deep/5' : 'border-line hover:bg-surface-2')}
                >
                  <input type="radio" name="frekuensi-persyaratan" checked={form.frequency === o.value} onChange={() => setForm({ ...form, frequency: o.value })} className="mt-1 accent-sky-deep" />
                  <span>
                    <span className="block font-medium">{o.title}</span>
                    <span className="block text-sm text-ink-soft">{o.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div>
              <label className="flex min-h-11 cursor-pointer items-start gap-3">
                <input type="checkbox" checked={reask} onChange={(e) => setReask(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-sky-deep" />
                <span>Minta semua pengunjung menyetujui lagi</span>
              </label>
              <p className="text-sm text-ink-soft">
                {textChanged ? 'Judul, isi, atau kalimat diubah, jadi pengunjung lama otomatis ditanya lagi.' : 'Tidak perlu dicentang bila yang diubah hanya tampil atau seberapa sering.'}
              </p>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Pratinjau</p>
              <div className="rounded-2xl border border-line p-4">
                <p className="text-xl font-medium">{form.title || 'Judul'}</p>
                <TermsText body={form.body} className="mt-3 max-h-64 overflow-y-auto leading-relaxed [overflow-wrap:anywhere]" />
                <p className="mt-4 flex items-start gap-3 text-sm">
                  <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded border border-line" />
                  <span className="[overflow-wrap:anywhere]">{form.agree_label}</span>
                </p>
              </div>
            </div>
            {error && (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy} disabled={form.title.trim() === '' || form.body.trim() === '' || form.agree_label.trim() === ''}>
              Simpan
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
