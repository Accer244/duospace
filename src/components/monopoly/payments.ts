// Membaca perpindahan uang dari pesan server (supabase/048). Tanpa impor supaya bisa diuji langsung dengan node.
export interface Side { player?: number; label?: string } // pemain, atau tempat (Bank, Kas Pajak, ...)
export interface Payment { from: Side; to: Side; amount: number; actor: number }
export interface Snapshot {
  msg: string
  turn: number
  players: { money: number; pos: number; from?: number }[]
  owner: Record<string, number>
  dice?: number[]
}

export function payments(old: Snapshot, now: Snapshot): Payment[] {
  // uang tidak berubah = tidak ada transaksi (pesan yang sama bisa muncul dua kali, mis. jual properti)
  if (now.players.every((p, i) => p.money === old.players[i]?.money)) return []
  const actor = old.turn
  const me = now.players[actor]
  if (!me) return []
  const { msg } = now
  const list: Payment[] = []
  const add = (from: Side, to: Side, amount: number) => { if (amount > 0) list.push({ from, to, amount, actor }) }
  const player: Side = { player: actor }
  const num = (re: RegExp) => Number(msg.match(re)?.[1] ?? 0)

  if (msg.includes(' melempar ') && msg !== old.msg) {
    const steps = (now.dice?.[0] ?? 0) + (now.dice?.[1] ?? 0)
    // "bebas" = lemparan di penjara yang gagal: pion tidak bergerak
    if (!msg.includes('bebas') && me.from !== undefined && me.from + steps >= 40) add({ label: '🚩 Start' }, player, 200)
    add({ label: '🤲 Sedekah' }, player, num(/dapat (\d+) dari Dindin/))
    add(player, { label: '🏛️ Kas Pajak' }, num(/bayar pajak (\d+)/))
    add({ label: '🎁 Kartu Rezeki' }, player, num(/kartu rezeki \+(\d+)/))
    add(player, { label: '💸 Kartu Apes' }, num(/kartu apes -(\d+)/))
    const owner = now.owner[me.pos]
    if (msg.includes('bayar sewa') && owner !== undefined && owner !== actor) {
      // yang diterima pemilik: bisa kurang dari sewa bila pembayar bangkrut
      add(player, { player: owner }, (now.players[owner]?.money ?? 0) - (old.players[owner]?.money ?? 0))
    }
  } else if (msg.includes('mengambil alih')) {
    const seller = old.owner[me.pos]
    add(player, seller === undefined ? { label: '🏦 Bank' } : { player: seller }, num(/seharga (\d+)/))
  } else if (msg.includes('membeli properti')) {
    add(player, { label: '🏦 Bank' }, (old.players[actor]?.money ?? 0) - me.money)
  } else if (msg.includes('menjual properti')) {
    add({ label: '🏦 Bank' }, player, num(/seharga (\d+)/))
  } else if (msg.includes('dan bebas')) {
    add(player, { label: '🔒 Penjara' }, num(/bayar (\d+)/))
  }
  return list
}
