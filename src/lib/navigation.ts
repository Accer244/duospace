import {
  CalendarDays,
  CircleCheckBig,
  Gift,
  House,
  Dices,
  Images,
  BookHeart,
  MessagesSquare,
  NotebookPen,
  Settings,
  Target,
  Trophy,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  description: string
  /** Tahap pengembangan saat fitur ini aktif. */
  stage: number
  emptyTitle: string
  emptyDescription: string
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Beranda',
    icon: House,
    description: 'Ringkasan hari ini untuk kalian berdua.',
    stage: 4,
    emptyTitle: 'Ringkasan belum tersedia',
    emptyDescription: 'Tugas, agenda, target, dan keuangan kalian akan dirangkum di sini.',
  },
  {
    to: '/tasks',
    label: 'Tugas',
    icon: CircleCheckBig,
    description: 'Bagi pekerjaan, atur prioritas, dan pantau yang sudah selesai.',
    stage: 5,
    emptyTitle: 'Belum ada tugas',
    emptyDescription: 'Tugas yang kalian buat berdua akan tampil di sini, lengkap dengan penanggung jawab dan tenggat.',
  },
  {
    to: '/calendar',
    label: 'Kalender',
    icon: CalendarDays,
    description: 'Agenda bersama dan pribadi dalam satu kalender.',
    stage: 5,
    emptyTitle: 'Belum ada agenda',
    emptyDescription: 'Agenda bulanan dan mingguan akan tampil di sini dengan zona waktu Asia/Jakarta.',
  },
  {
    to: '/notebook',
    label: 'Catatan',
    icon: NotebookPen,
    description: 'Catatan bersama dan catatan pribadi.',
    stage: 6,
    emptyTitle: 'Belum ada catatan',
    emptyDescription: 'Catatan pribadi hanya bisa dibaca pemiliknya. Catatan bersama bisa dibaca berdua.',
  },
  {
    to: '/wishlist',
    label: 'Wishlist',
    icon: Gift,
    description: 'Hal-hal yang ingin kalian wujudkan.',
    stage: 6,
    emptyTitle: 'Wishlist masih kosong',
    emptyDescription: 'Keinginan beserta target harga dan prioritasnya akan tersimpan di sini.',
  },
  {
    to: '/money',
    label: 'Keuangan',
    icon: Wallet,
    description: 'Catat pemasukan dan pengeluaran bersama.',
    stage: 7,
    emptyTitle: 'Belum ada transaksi',
    emptyDescription: 'Ringkasan bulanan, grafik, dan rekap pengeluaran masing-masing akan tampil di sini.',
  },
  {
    to: '/goals',
    label: 'Target',
    icon: Target,
    description: 'Target dan kebiasaan harian, mingguan, bulanan.',
    stage: 8,
    emptyTitle: 'Belum ada target',
    emptyDescription: 'Target pribadi maupun bersama beserta progresnya akan tampil di sini.',
  },
  {
    to: '/spinner',
    label: 'Spinner',
    icon: Dices,
    description: 'Putar roda untuk memilih aktivitas secara acak.',
    stage: 23,
    emptyTitle: 'Belum ada aktivitas',
    emptyDescription: 'Tambahkan aktivitas yang ingin kalian lakukan, lalu putar rodanya.',
  },
  {
    to: '/gallery',
    label: 'Galeri',
    icon: Images,
    description: 'Foto-foto kenangan kalian berdua.',
    stage: 11,
    emptyTitle: 'Galeri masih kosong',
    emptyDescription: 'Foto yang kalian tambahkan akan tampil di sini, lengkap dengan tanggal dan keterangan.',
  },
  {
    to: '/cerita',
    label: 'Cerita',
    icon: BookHeart,
    description: 'Perjalanan kalian di halaman depan.',
    stage: 12,
    emptyTitle: 'Belum ada cerita',
    emptyDescription: 'Bab-bab perjalanan kalian akan tampil di halaman depan sebelum login.',
  },
  {
    to: '/turnamen-admin',
    label: 'Turnamen',
    icon: Trophy,
    description: 'Buat dan pantau turnamen Juragan Kota.',
    stage: 24,
    emptyTitle: 'Belum ada turnamen',
    emptyDescription: 'Turnamen yang kamu buat akan tampil di sini.',
  },
  {
    to: '/rolet-admin',
    label: 'Rolet',
    icon: Trophy,
    description: 'Atur meja rolet chip mainan.',
    stage: 24,
    emptyTitle: 'Belum ada meja',
    emptyDescription: 'Meja rolet kalian akan tampil di sini.',
  },
  {
    to: '/chat',
    label: 'Obrolan',
    icon: MessagesSquare,
    description: 'Percakapan pribadi kalian berdua.',
    stage: 8,
    emptyTitle: 'Belum ada percakapan',
    emptyDescription: 'Pesan, status terbaca, dan riwayat obrolan akan tampil di sini secara realtime.',
  },
]

export const SETTINGS_ITEM = { to: '/settings', label: 'Pengaturan', icon: Settings } as const

/** Empat item utama untuk bottom navigation mobile; sisanya ada di menu "Lainnya". */
export const MOBILE_PRIMARY = ['/dashboard', '/tasks', '/calendar', '/chat']

export function navItem(to: string): NavItem {
  const item = NAV_ITEMS.find((n) => n.to === to)
  if (!item) throw new Error(`Item navigasi tidak dikenal: ${to}`)
  return item
}
