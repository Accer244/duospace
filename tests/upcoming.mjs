// Uji hitungan kedekatan agenda/tenggat dan waktu pengingat (src/utils/upcoming.ts), tanpa browser.
import { build } from 'esbuild'

const out = await build({
  entryPoints: ['src/utils/upcoming.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  alias: { '@': './src' },
})
const { countdown, isReminderDue, dueCountdown } = await import(
  `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`
)

let pass = 0, fail = 0
const eq = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++
  else { fail++; console.log(`GAGAL: ${label}\n  dapat : ${JSON.stringify(got)}\n  harus : ${JSON.stringify(want)}`) }
}

// Sekarang = Minggu 13 Des 2026 14:00 WIB (07:00 UTC). Helper: waktu WIB -> ISO.
const NOW = new Date('2026-12-13T14:00:00+07:00')
const at = (s) => new Date(`${s}:00+07:00`).toISOString()
const cd = (start, end, now = NOW) => countdown(at(start), at(end), now)

eq('sudah selesai', cd('2026-12-13T12:00', '2026-12-13T13:00'), null)
eq('selesai tepat sekarang', cd('2026-12-13T13:00', '2026-12-13T14:00'), null)
eq('sedang berlangsung', cd('2026-12-13T13:30', '2026-12-13T15:00'), { urgency: 'live', label: 'Sedang berlangsung' })
eq('mulai tepat sekarang = berlangsung', cd('2026-12-13T14:00', '2026-12-13T15:00'), { urgency: 'live', label: 'Sedang berlangsung' })
eq('30 detik lagi', countdown(new Date(NOW.getTime() + 30_000).toISOString(), new Date(NOW.getTime() + 3_600_000).toISOString(), NOW), { urgency: 'soon', label: 'Mulai sebentar lagi' })
eq('25 menit lagi', cd('2026-12-13T14:25', '2026-12-13T15:00'), { urgency: 'soon', label: 'Mulai 25 menit lagi' })
eq('59 menit lagi', cd('2026-12-13T14:59', '2026-12-13T16:00'), { urgency: 'soon', label: 'Mulai 59 menit lagi' })
eq('tepat 60 menit = hari ini', cd('2026-12-13T15:00', '2026-12-13T16:00'), { urgency: 'today', label: 'Hari ini 15.00' })
eq('nanti malam', cd('2026-12-13T19:30', '2026-12-13T21:00'), { urgency: 'today', label: 'Hari ini 19.30' })
eq('besok pagi', cd('2026-12-14T09:00', '2026-12-14T10:00'), { urgency: 'tomorrow', label: 'Besok 09.00' })
eq('besok dini hari (lintas tengah malam WIB)', cd('2026-12-14T00:30', '2026-12-14T01:00'), { urgency: 'tomorrow', label: 'Besok 00.30' })
eq('3 hari lagi', cd('2026-12-16T10:00', '2026-12-16T11:00'), { urgency: 'week', label: '3 hari lagi' })
eq('7 hari lagi', cd('2026-12-20T10:00', '2026-12-20T11:00'), { urgency: 'week', label: '7 hari lagi' })
eq('lebih dari seminggu', cd('2026-12-25T10:00', '2026-12-25T11:00'), { urgency: 'later', label: '25 Des' })
eq('agenda multi-hari yang sudah berjalan', cd('2026-12-12T10:00', '2026-12-15T10:00'), { urgency: 'live', label: 'Sedang berlangsung' })

// Batas hari memakai WIB, bukan UTC: 23:30 WIB masih "hari ini" walau di UTC sudah hari yang sama; 00:10 WIB = besok.
const late = new Date('2026-12-13T23:30:00+07:00')
eq('23:50 WIB sama hari', countdown(at('2026-12-13T23:50'), at('2026-12-14T00:30'), late), { urgency: 'soon', label: 'Mulai 20 menit lagi' })
const noon = new Date('2026-12-13T08:00:00+07:00')
eq('pagi: 23:50 WIB hari ini', countdown(at('2026-12-13T23:50'), at('2026-12-14T00:30'), noon), { urgency: 'today', label: 'Hari ini 23.50' })
eq('pagi: 00:10 WIB = besok', countdown(at('2026-12-14T00:10'), at('2026-12-14T01:00'), noon), { urgency: 'tomorrow', label: 'Besok 00.10' })
// Perangkat di zona UTC pada pukul 18:00 UTC (= 01:00 WIB esok hari): "hari ini" harus mengikuti WIB.
const utcEve = new Date('2026-12-13T18:00:00Z') // 14 Des 01:00 WIB
eq('18:00 UTC = 14 Des WIB', countdown('2026-12-14T03:00:00Z', '2026-12-14T04:00:00Z', utcEve), { urgency: 'today', label: 'Hari ini 10.00' })

// Pengingat: tepat pada waktunya, toleransi 5 menit setelah mulai.
const S = at('2026-12-13T14:30')
const due = (rm, now) => isReminderDue(S, rm, new Date(now))
eq('tanpa pengingat', due(null, '2026-12-13T14:29:00+07:00'), false)
eq('pengingat 30 menit: belum waktunya (13:59)', due(30, '2026-12-13T13:59:59+07:00'), false)
eq('pengingat 30 menit: tepat 14:00', due(30, '2026-12-13T14:00:00+07:00'), true)
eq('pengingat 30 menit: 14:29', due(30, '2026-12-13T14:29:00+07:00'), true)
eq('pengingat 10 menit: 14:19 belum', due(10, '2026-12-13T14:19:00+07:00'), false)
eq('pengingat 10 menit: 14:20 ya', due(10, '2026-12-13T14:20:00+07:00'), true)
eq('pengingat saat mulai (0): 14:30 ya', due(0, '2026-12-13T14:30:00+07:00'), true)
eq('pengingat saat mulai (0): 14:29 belum', due(0, '2026-12-13T14:29:00+07:00'), false)
eq('lewat 5 menit setelah mulai: masih ya (14:35)', due(30, '2026-12-13T14:35:00+07:00'), true)
eq('lewat 5 menit lebih: tidak (14:35:01)', due(30, '2026-12-13T14:35:01+07:00'), false)
eq('pengingat 1 hari: tepat besok-1 (13 Des 14:30)', isReminderDue(at('2026-12-14T14:30'), 1440, new Date('2026-12-13T14:30:00+07:00')), true)
eq('pengingat 1 hari: sehari sebelumnya belum', isReminderDue(at('2026-12-14T14:30'), 1440, new Date('2026-12-13T14:29:00+07:00')), false)

// Tenggat tugas (tanggal "YYYY-MM-DD", hari ini = 2026-12-13)
const t = (d) => dueCountdown(d, '2026-12-13')
eq('tenggat lewat 1 hari', t('2026-12-12'), { urgency: 'overdue', label: 'Terlambat 1 hari' })
eq('tenggat lewat 5 hari', t('2026-12-08'), { urgency: 'overdue', label: 'Terlambat 5 hari' })
eq('tenggat hari ini', t('2026-12-13'), { urgency: 'soon', label: 'Tenggat hari ini' })
eq('tenggat besok', t('2026-12-14'), { urgency: 'tomorrow', label: 'Tenggat besok' })
eq('tenggat 2 hari lagi', t('2026-12-15'), { urgency: 'week', label: 'Tenggat 2 hari lagi' })
eq('tenggat 3 hari: masih jauh', t('2026-12-16'), null)
eq('lintas tahun: 31 Des -> 1 Jan = besok', dueCountdown('2027-01-01', '2026-12-31'), { urgency: 'tomorrow', label: 'Tenggat besok' })

console.log(`Uji kedekatan agenda: ${pass} lulus, ${fail} gagal`)
process.exit(fail ? 1 : 0)
