# PanelSection

Bagian di panel samping kiri atau kanan layar kerja (Folder sortir, Info foto, Log terbaru, Statistik, Media bin, Inspector). Sama di tiga app.

## Aturan
- **Panel datar.** Panel samping berlatar `surface-1`; bagian-bagiannya tidak dibungkus kartu (tanpa kotak bergaris di dalam panel). Antarbagian dipisah garis 1 px `border` penuh selebar panel.
- Kepala: ikon 16 px `fg-muted`, judul 14 px berat 500 `fg`, keterangan opsional 12 px `fg-muted` di bawah judul, isi kanan opsional (Badge hitungan, persen tabular 12 px, atau satu Button `text` `small` ikon). Tinggi kepala minimal 40 px.
- Padding bagian 12 px atas-bawah, 16 px samping; jarak kepala ke isi 8 px; isi memakai komponen DS (Input, SegmentedControl, MetadataPanel, Progress, daftar Menu item).
- Lebar panel: kiri 240 px, kanan 280 px di desktop; di HP panel menjadi sheet bawah menempel (README Dialog).
- Kosong: satu kalimat `fg-muted` 13 px rata tengah di isi bagian, tanpa ilustrasi.

## Isi umum
- **Statistik**: Progress (label + persen) lalu `KeyValue` (Total, Tersortir, Sisa) dengan angka tabular. Tanpa ubin angka bergaris dan tanpa baris status tambahan.
- **Log terbaru**: daftar maks 3 baris, tiap baris ikon 16 `fg-muted` + kalimat 13 px ("12 foto dipindahkan ke Ceremony") + waktu 12 px `fg-muted` di kanan; baris dipisah garis `border`. Kosong: satu kalimat rata tengah.
- **Daftar folder/aset**: baris Menu item (ikon, nama, Kbd atau hitungan di kanan), terpilih `surface-3`.
