import { useEffect, useMemo, useRef, useState } from 'react'
import type { Player } from './Board'

interface Walkable { players: Player[]; msg: string }

const STEP = 220 // sama dengan kecepatan jalan pion di Board

// Petak yang dituju pion dengan berjalan kaki. "Masuk penjara": jalan dulu ke petak Razia (30), baru dipindah.
const goal = (from: Player, to: Player, msg: string) => (to.jail && !from.jail && msg.includes('masuk penjara') ? 30 : to.pos)

/**
 * Menahan hasil lemparan sampai pion tiba. Selama berjalan, yang berubah hanya posisi pion;
 * uang, pemilik petak, pesan, giliran, dan tahap permainan masih keadaan sebelumnya.
 */
export function useArrival<T extends Walkable>(target: T | undefined) {
  const [arrived, setArrived] = useState(target)
  const latest = useRef(target)
  useEffect(() => { latest.current = target })

  const steps = arrived && target && target.msg !== arrived.msg && target.msg.includes(' melempar ')
    ? Math.max(0, ...target.players.map((p, i) => {
        const old = arrived.players[i]
        return old && old.pos !== p.pos ? (goal(old, p, target.msg) - old.pos + 40) % 40 : 0
      }))
    : 0
  const walking = steps > 0
  // kunci teks, bukan objek: polling tiap 2 detik tidak boleh mengulang hitungan waktu
  const key = walking ? target!.msg : ''

  useEffect(() => {
    if (!walking && arrived !== target) setArrived(target)
  }, [walking, arrived, target])
  useEffect(() => {
    if (!key) return
    const id = setTimeout(() => setArrived(latest.current), steps * STEP + 350)
    return () => clearTimeout(id)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  // disimpan supaya polling tidak mengulang jeda jalan pion
  const held = useMemo(() => (walking
    ? { ...arrived!, players: arrived!.players.map((p, i) => ({ ...p, pos: goal(p, target!.players[i] ?? p, target!.msg), from: target!.players[i]?.from })) }
    : undefined), [arrived, key]) // eslint-disable-line react-hooks/exhaustive-deps
  return { shown: held ?? target, walking }
}
