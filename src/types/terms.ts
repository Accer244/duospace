/** Persyaratan yang harus disetujui tamu sebelum melihat website. */
export type TermsFrequency = 'once' | 'session' | 'every5h'

/** Lama persetujuan berlaku pada mode every5h. */
export const TERMS_INTERVAL_MS = 5 * 60 * 60 * 1000

export interface Terms {
  enabled: boolean
  title: string
  /** Teks biasa: baris kosong memisah paragraf, baris berawalan "- " jadi butir. */
  body: string
  agree_label: string
  /** once = sekali per perangkat sampai versi naik; session = setiap tab baru dibuka; every5h = ditanya lagi 5 jam setelah menyetujui. */
  frequency: TermsFrequency
  version: number
}

export const TERMS_BODY_MAX = 3000
export const TERMS_TITLE_MAX = 80
export const TERMS_AGREE_MAX = 200

/** Sama dengan site_terms_default() di supabase/028_persyaratan_5jam.sql; dipakai bila server tidak terjangkau. */
export const DEFAULT_TERMS: Terms = {
  enabled: true,
  title: 'Sebelum melanjutkan',
  body: 'Website ini berisi cerita dan foto pribadi. Dengan melanjutkan, kamu setuju untuk:\n- Tidak membagikan isi website ini, termasuk teks, foto, dan alamatnya, kepada orang lain tanpa izin pemilik.\n- Tidak menyimpan, menangkap layar, atau menyebarkan foto yang ada di sini.\n- Menjaga sopan santun dan tidak menulis hal yang melanggar hukum atau menyinggung orang lain di obrolan umum.\n\nPemilik berhak menutup akses kapan saja.',
  agree_label: 'Saya sudah membaca dan setuju menjaga kerahasiaan isi website ini.',
  frequency: 'every5h',
  version: 1,
}
