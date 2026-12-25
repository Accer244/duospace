// Suara dadu dibuat langsung di browser (tanpa berkas audio), mengikuti animasi 2,2 detik.
const KEY = 'duospace-dice-sound'
let ctx: AudioContext | null = null

export function soundOn() {
  try { return localStorage.getItem(KEY) !== 'off' } catch { return true }
}
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* penyimpanan diblokir */ }
}

/** Browser baru mengizinkan suara setelah ada sentuhan; panggil dari sentuhan pertama. */
export function unlockSound() {
  if (typeof AudioContext === 'undefined') return
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}

// Satu ketukan: derau sangat pendek yang cepat meredam.
function knock(audio: AudioContext, at: number, pitch: number, volume: number) {
  const length = Math.floor(audio.sampleRate * 0.05)
  const buffer = audio.createBuffer(1, length, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 6
  const source = audio.createBufferSource()
  const filter = audio.createBiquadFilter()
  const gain = audio.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  filter.Q.value = 1.4
  gain.gain.value = volume
  source.connect(filter).connect(gain).connect(audio.destination)
  source.start(audio.currentTime + at)
}

export function playDice() {
  if (!soundOn() || !ctx || ctx.state !== 'running') return
  // kocokan di udara, lalu tiga kali mendarat
  for (let t = 0; t < 0.8; t += 0.07 + Math.random() * 0.05) knock(ctx, t, 2200 + Math.random() * 1800, 0.35)
  for (const [t, v] of [[1, 1.4], [1.65, 0.9], [1.95, 0.5]] as const) {
    knock(ctx, t, 1100, v)
    knock(ctx, t + 0.045, 1700, v * 0.6)
  }
}

// Nada pendek untuk kejadian permainan: [frekuensi, mulai (detik), lama (detik)]
const EFFECTS = {
  sewa: [[523, 0, 0.12], [392, 0.12, 0.22]],
  beli: [[988, 0, 0.08], [1319, 0.08, 0.2]],
  penjara: [[220, 0, 0.18], [175, 0.2, 0.18], [131, 0.4, 0.4]],
  menang: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.5]],
} as const

export function playEffect(kind: keyof typeof EFFECTS) {
  if (!soundOn() || !ctx || ctx.state !== 'running') return
  for (const [pitch, at, length] of EFFECTS[kind]) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const start = ctx.currentTime + at
    osc.type = 'triangle'
    osc.frequency.value = pitch
    gain.gain.setValueAtTime(0.25, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + length)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + length)
  }
}
