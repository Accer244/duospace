/** Suara Galatama. Efek dibuat langsung dengan WebAudio (tanpa berkas); ucapan NPC memakai suara Indonesia milik perangkat. */
export type Efek = 'klik' | 'langkah' | 'koin' | 'kasir' | 'bip' | 'strike' | 'babon' | 'cebur' | 'buka' | 'tutup' | 'naik' | 'lonceng'

const KUNCI = 'galatama:suara'

export function buatSuara() {
  let ctx: AudioContext | undefined
  let utama: GainNode, desis: AudioBuffer
  let kicau: number | undefined
  let nyala = true
  try { nyala = localStorage.getItem(KUNCI) !== '0' } catch { /* diblokir */ }

  function nada(f: number, mulai: number, lama: number, keras: number, jenis: OscillatorType = 'sine', akhir = f) {
    const t = ctx!.currentTime + mulai, o = ctx!.createOscillator(), g = ctx!.createGain()
    o.type = jenis
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(akhir, t + lama)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, keras), t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + lama)
    o.connect(g).connect(utama)
    o.start(t); o.stop(t + lama + 0.02)
  }
  function gemuruh(mulai: number, lama: number, keras: number, f: number, jenis: BiquadFilterType = 'lowpass') {
    const t = ctx!.currentTime + mulai, s = ctx!.createBufferSource(), p = ctx!.createBiquadFilter(), g = ctx!.createGain()
    s.buffer = desis
    p.type = jenis; p.frequency.value = f
    g.gain.setValueAtTime(keras, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + lama)
    s.connect(p).connect(g).connect(utama)
    s.start(t, Math.random()); s.stop(t + lama)
  }

  const EFEK: Record<Efek, (v: number) => void> = {
    klik: (v) => nada(600, 0, 0.05, 0.15 * v, 'square'),
    langkah: (v) => gemuruh(0, 0.09, 0.22 * v, 500),
    koin: (v) => { nada(988, 0, 0.08, 0.18 * v, 'square'); nada(1319, 0.07, 0.25, 0.18 * v, 'square') },
    kasir: (v) => { gemuruh(0, 0.08, 0.3 * v, 3000, 'highpass'); nada(1568, 0.08, 0.4, 0.2 * v); nada(2093, 0.16, 0.5, 0.18 * v) },
    bip: (v) => nada(1760, 0, 0.09, 0.16 * v, 'square'),
    strike: (v) => { for (let i = 0; i < 9; i++) nada(1900 + i * 40, i * 0.035, 0.02, 0.12 * v, 'square'); gemuruh(0.3, 0.4, 0.45 * v, 1400) },
    babon: (v) => { gemuruh(0, 0.7, 0.6 * v, 900); [523, 659, 784, 1047].forEach((f, i) => nada(f, 0.15 + i * 0.1, 0.25, 0.2 * v, 'triangle')) },
    cebur: (v) => { gemuruh(0, 0.45, 0.5 * v, 1100); nada(420, 0.02, 0.18, 0.15 * v, 'sine', 120) },
    buka: (v) => { nada(784, 0, 0.6, 0.22 * v, 'triangle'); nada(1047, 0.18, 0.8, 0.22 * v, 'triangle') },
    tutup: (v) => { nada(659, 0, 0.5, 0.22 * v, 'triangle'); nada(440, 0.2, 0.8, 0.22 * v, 'triangle') },
    naik: (v) => [523, 659, 784, 1047, 1319].forEach((f, i) => nada(f, i * 0.11, 0.3, 0.2 * v, 'triangle')),
    lonceng: (v) => [0, 0.5, 1].forEach((d) => { nada(880, d, 0.9, 0.16 * v); nada(2217, d, 0.5, 0.05 * v) }),
  }

  const siap = () => nyala && ctx?.state === 'running'

  /** Peramban baru mengizinkan bunyi setelah disentuh. */
  function bangunkan() {
    if (!nyala || document.hidden) return
    if (!ctx) {
      try { ctx = new AudioContext() } catch { return }
      utama = ctx.createGain()
      utama.connect(ctx.destination)
      desis = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = desis.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      // Latar: gemericik air terus-menerus dan kicau burung sesekali.
      const air = ctx.createBufferSource(), saring = ctx.createBiquadFilter(), g = ctx.createGain()
      air.buffer = desis; air.loop = true
      saring.type = 'bandpass'; saring.frequency.value = 500; saring.Q.value = 0.6
      g.gain.value = 0.035
      air.connect(saring).connect(g).connect(utama)
      air.start()
      kicau = window.setInterval(() => {
        if (!siap() || Math.random() > 0.4) return
        const f = 2400 + Math.random() * 1400
        for (let i = 0; i < 3; i++) nada(f, i * 0.12, 0.09, 0.035, 'sine', f * (1.2 + Math.random() * 0.3))
      }, 2500)
    }
    void ctx.resume()
  }
  const sembunyi = () => { if (document.hidden) { void ctx?.suspend(); window.speechSynthesis?.cancel() } else bangunkan() }
  addEventListener('pointerdown', bangunkan)
  addEventListener('keydown', bangunkan)
  document.addEventListener('visibilitychange', sembunyi)

  return {
    nyala: () => nyala,
    atur(v: boolean) {
      nyala = v
      try { localStorage.setItem(KUNCI, v ? '1' : '0') } catch { /* diblokir */ }
      if (v) bangunkan()
      else { void ctx?.suspend(); window.speechSynthesis?.cancel() }
    },
    main(efek: Efek, keras = 1) { if (siap() && keras > 0.02) EFEK[efek](keras) },
    /** NPC berbicara. Satu per satu; yang bersamaan hanya terdengar sebagai gumaman. */
    ucap(teks: string, keras: number, nada_: number) {
      if (!siap() || keras < 0.15) return
      const s = window.speechSynthesis
      const suara = s?.getVoices().find((v) => /^(id|in)([-_]|$)/i.test(v.lang))
      if (suara && !s.speaking && !s.pending) {
        const u = new SpeechSynthesisUtterance(teks)
        u.voice = suara; u.lang = suara.lang; u.volume = Math.min(1, keras); u.pitch = nada_; u.rate = 1.05
        s.speak(u)
      } else {
        const suku = Math.min(6, Math.ceil(teks.length / 4))
        for (let i = 0; i < suku; i++) nada(170 * nada_ + Math.random() * 90, i * 0.09, 0.08, 0.09 * keras, 'sawtooth')
      }
    },
    buang() {
      removeEventListener('pointerdown', bangunkan)
      removeEventListener('keydown', bangunkan)
      document.removeEventListener('visibilitychange', sembunyi)
      clearInterval(kicau)
      window.speechSynthesis?.cancel()
      void ctx?.close()
      ctx = undefined
    },
  }
}

export type Suara = ReturnType<typeof buatSuara>
