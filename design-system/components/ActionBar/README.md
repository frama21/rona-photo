# ActionBar

Bilah aksi bawah di HP (lebar < 720 px), sama di tiga app. Pengganti alat tengah TopBar, CanvasToolbar, dan SelectionBar di HP.

## Aturan
- Menempel di dasar layar, tinggi 56 px + `env(safe-area-inset-bottom)`, latar `surface-1`, garis atas `border`.
- 2 sampai 4 aksi, lebar sama rata; tiap aksi ikon 20 px di atas label 12 px, area sentuh minimal 44 px. Paling banyak satu aksi utama: ikon dan label `--accent-strong`; lainnya `fg-muted`, menjadi `fg` saat ditekan.
- Toast dan sheet menempel naik di atas bilah ini (README Toast).
- Dengan pilihan aktif (mode pilih), isi berganti: "N terpilih", aksi pilihan, dan Batalkan.
