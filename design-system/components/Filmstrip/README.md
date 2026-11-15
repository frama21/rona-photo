# Filmstrip

Strip thumbnail mendatar di bawah kanvas (NATA mode Satu, RONA Develop, KALA Media). Untuk berpindah item, bukan memilih.

## Aturan
- Tinggi strip 88 px (item 72 px + padding 8 px), latar `surface-1`, garis atas `border` saja, menempel di dasar kolom kanvas selebar kolom (bukan kotak bergaris dengan sudut). Item rasio 3:2 tinggi 72 px, sudut `radius-md` (8 px), jarak 8 px, gambar `canvas` + garis dalam 1 px `border`.
- **Klik / ketuk pindah ke item** (menjadi item yang dilihat). Tidak memilih banyak, tidak ada kotak centang, tidak ada nomor di atas gambar. Pilihan banyak ada di Grid (MediaThumbnail).
- Item yang sedang dilihat: garis 2 px `--accent-strong` (cincin dalam) dan `aria-selected="true"`. Tanda katalog kecil (bintang, titik label) boleh di pojok kiri bawah, chip status sortir NATA juga di kiri bawah.
- Gulir mendatar dengan bilah gulir tipis; item aktif digulir ke tengah saat berpindah. Panah kiri/kanan berpindah item saat strip difokus.
- HP: tinggi 64 px (item 48 px), tanpa bilah gulir terlihat.
