import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
  "settings.about-section.storage-folder": "Terikat folder",
  "settings.about-section.storage-opfs": "Penyimpanan browser (OPFS)",
  "settings.about-section.database-format": "Format database",
  "settings.about-section.install": "Pasang RONA",
  "settings.about-section.install-hint":
    "Gunakan opsi pasang di browsermu, biasanya di bilah alamat atau menu. Tidak semua browser menyediakannya.",
  "settings.about-section.copy-diagnostics": "Salin info diagnostik",
  "settings.about-section.rona-is-a-fully": "RONA adalah editor foto yang sepenuhnya berjalan di sisi klien.",
  "settings.about-section.your-photos-never-leave":
    "Fotomu tetap di perangkatmu — semua proses dekode, edit, dan penyimpanan terjadi lokal di browser.",
  "settings.accent.blue": "Biru",
  "settings.accent.ember": "Bara",
  "settings.accent.teal": "Hijau tosca",
  "settings.appearance-section.accent-color": "Warna aksen",
  "settings.appearance-section.dark": "Gelap",
  "settings.appearance-section.light": "Terang",
  "settings.appearance-section.reduce-motion": "Kurangi animasi",
  "settings.appearance-section.shortcut-hints": "Tampilkan petunjuk pintasan",
  "settings.appearance-section.shortcut-hints-hint": "Legenda tombol singkat di bawah foto.",
  "settings.appearance-section.reduce-motion-hint":
    "Mematikan gerak geser dan skala; fade tetap ada. Scroll halus dan transisi layar juga mati.",
  "settings.appearance-section.theme": "Tema",
  "settings.appearance-section.tints-selection-rings-the":
    "Mewarnai lingkaran pilihan, baris sidebar aktif, dan area tujuan seret.",
  "settings.general-section.application": "Aplikasi",
  "settings.general-section.no-project-open": "Belum ada proyek yang dibuka.",
  "settings.general-section.photos": "Foto",
  "settings.general-section.project": "Proyek",
  "settings.general-section.storage-mode": "Mode penyimpanan",
  "settings.performance-section.a-system-notification-for":
    "Notifikasi sistem untuk ekspor/enhance di latar belakang, saat tab ini tidak sedang dilihat.",
  "settings.performance-section.auto-recommended": "Otomatis (disarankan)",
  "settings.performance-section.auto-webgl2": "Otomatis memakai WebGL2 di sini.",
  "settings.performance-section.auto-webgpu": "Otomatis memakai WebGPU, dan beralih ke WebGL2 jika gagal.",
  "settings.performance-section.default-export-quality": "Kualitas ekspor bawaan",
  "settings.performance-section.forced-webgl2": "WebGL2 dipaksa.",
  "settings.performance-section.forced-webgpu": "WebGPU dipaksa — beralih ke WebGL2 jika tidak bisa dimulai.",
  "settings.performance-section.gpu-rendering": "Render GPU",
  "settings.performance-section.gpu-rendering-backend": "Backend render GPU",
  "settings.performance-section.notifications-are-blocked-in": "Notifikasi diblokir di browser kamu",
  "settings.performance-section.notify-when-export-finishes": "Beri tahu saat ekspor selesai",
  "settings.performance-section.preview-open-project": "Buka proyek untuk mengubah resolusi pratinjaunya.",
  "settings.performance-section.preview-resolution": "Resolusi pratinjau",
  "settings.performance-section.preview-saved":
    "Disimpan bersama proyek ini. Berlaku untuk pratinjau yang dibuat mulai sekarang — foto yang sudah diimpor tetap memakai pratinjau lamanya sampai diimpor ulang.",
  "settings.performance-section.reset-note": "Memulihkan tema, aksen, kualitas ekspor, dan tata letak panel.",
  "settings.performance-section.reset-note-project":
    "Memulihkan tema, aksen, kualitas ekspor, dan tata letak panel, serta resolusi pratinjau proyek ini.",
  "settings.performance-section.reset-to-defaults": "Kembalikan ke bawaan",
  "settings.performance-section.settings-reset-to-defaults": "Pengaturan dikembalikan ke bawaan",
  "settings.performance-section.takes-effect-the-next": "Berlaku saat gambar berikutnya dibuka di Edit.",
  "settings.performance-section.webgl2": "WebGL2",
  "settings.performance-section.webgpu": "WebGPU",
  "settings.performance-section.webgpu-checking": "Memeriksa dukungan WebGPU…",
  "settings.performance-section.webgpu-no": "WebGPU tidak tersedia di perangkat ini.",
  "settings.performance-section.webgpu-yes": "WebGPU didukung di perangkat ini.",
  "settings.performance-section.where-the-quality-slider":
    "Posisi awal penggeser kualitas untuk ekspor JPEG dan WebP baru.",
  "settings.quality.high": "92% — tinggi",
  "settings.quality.maximum": "100% — maksimum",
  "settings.quality.recommended": "85% — disarankan",
  "settings.quality.smaller": "75% — file lebih kecil",
  "settings.quality.web": "60% — pratinjau web",
  "settings.mcp.allow": "Izinkan AI agent mengendalikan RONA",
  "settings.mcp.allow-hint":
    "AI agent tersambung ke tab ini di komputer ini saja. Tidak ada yang keluar dari perangkatmu.",
  "settings.mcp.status": "Status",
  "settings.mcp.status-off": "Mati",
  "settings.mcp.status-waiting": "Menunggu AI agent",
  "settings.mcp.status-connected": "Tersambung",
  "settings.mcp.status-another-tab": "Tab lain sudah tersambung",
  "settings.mcp.port": "Port",
  "settings.mcp.port-hint": "Ubah hanya bila server MCP memakai port lain.",
  "settings.mcp.connect": "Hubungkan ke AI agent",
  "settings.mcp.connect-hint": "Bisa dengan AI agent apa pun yang mendukung MCP. Butuh Node 24 di komputer ini.",
  "settings.mcp.step-config": "Tambahkan server rona ke konfigurasi MCP AI agent kamu.",
  "settings.mcp.step-enable": "Nyalakan switch di atas dan buka project di sini.",
  "settings.mcp.step-ask": "Minta agent, misalnya: “{example}”",
  "settings.mcp.copy-failed": "Tidak bisa disalin. Pilih teksnya lalu salin secara manual.",
  "settings.mcp.copied": "Konfigurasi disalin",
  "settings.mcp.copy-config-for": "Salin konfigurasi untuk {agent}",
  "settings.mcp.agents-hint": "Letaknya tergantung agent kamu. Pilih agent kamu, lalu salin konfigurasinya:",
  "settings.mcp.agent-claude-code":
    "Simpan sebagai `.mcp.json` di folder tempat kamu menjalankan Claude Code, lalu jalankan `/mcp` untuk memastikan rona tersambung.",
  "settings.mcp.agent-claude-desktop":
    "Buka Settings > Developer > Edit Config, tambahkan entri rona di bawah `mcpServers`, lalu mulai ulang Claude Desktop.",
  "settings.mcp.agent-cursor":
    "Tambahkan ke `~/.cursor/mcp.json` (semua project) atau `.cursor/mcp.json` (satu project), lalu nyalakan rona di pengaturan MCP Cursor.",
  "settings.mcp.agent-windsurf":
    "Tambahkan ke `~/.codeium/windsurf/mcp_config.json`, lalu muat ulang server MCP di Cascade.",
  "settings.mcp.agent-gemini-cli":
    "Tambahkan bagian `mcpServers` ke `~/.gemini/settings.json` (atau `.gemini/settings.json` di project), lalu jalankan `/mcp` untuk memeriksa.",
  "settings.mcp.agent-vscode":
    "Simpan sebagai `.vscode/mcp.json` di workspace kamu, jalankan server dari berkas itu, lalu pakai mode agent di Chat.",
  "settings.mcp.agent-codex":
    "Tambahkan ke `~/.codex/config.toml`, lalu jalankan `/mcp` di Codex untuk memastikan rona ada di daftar.",
  "settings.storage-section.checking": "Memeriksa…",
  "settings.storage-section.allowed": "Diizinkan",
  "settings.storage-section.not-allowed": "Belum diizinkan",
  "settings.storage-section.request-persistent": "Minta penyimpanan permanen",
  "settings.storage-section.persistent-granted": "Penyimpanan permanen diizinkan",
  "settings.storage-section.persistent-denied": "Browser tidak memberi penyimpanan permanen.",
  "settings.storage-section.sidecar-hint": "Hanya untuk proyek terikat folder. Buka folder untuk menulis sidecar.",
  "settings.storage-section.persistent-storage": "Penyimpanan permanen",
  "settings.storage-section.projects": "Proyek",
  "settings.storage-section.storage-backend": "Penyimpanan yang dipakai",
  "settings.storage-section.without-persistent-storage-the":
    "Tanpa penyimpanan permanen, browser bisa menghapus data proyek saat ruang penyimpanan menipis.",
  "common.version": "Versi",
  "language.description": "Langsung berlaku, tanpa muat ulang.",
  "language.label": "Bahasa"
}
