/** Foto favorit untuk daftar (gambar penuh diambil saat dibuka). */
export interface FavoritePhoto {
  id: string
  caption: string
  thumb: string
}

export interface FavoriteSettings {
  title: string
  intro: string
}

export interface FavoritesData {
  settings: FavoriteSettings | null
  photos: FavoritePhoto[]
}

/** Foto favorit di sisi anggota: ditambah pencatat dan waktu untuk daftar kelola. */
export interface FavoriteRow extends FavoritePhoto {
  created_by: string | null
  created_at: string
}

export const DEFAULT_FAVORITE_TITLE = 'Favorit Ray ❤️'
export const MAX_FAVORITES = 60
