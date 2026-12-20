// Terapkan tema sebelum render agar tidak berkedip.
// Berkas terpisah (bukan skrip di dalam index.html) supaya Content-Security-Policy cukup memakai script-src 'self'.
;(function () {
  try {
    var m = localStorage.getItem('duospace-theme')
    var dark = m === 'dark' || ((!m || m === 'system') && matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) document.documentElement.classList.add('dark')
  } catch (e) {}
})()
