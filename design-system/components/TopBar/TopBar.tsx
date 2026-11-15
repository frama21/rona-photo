import type { ReactNode } from "react"
import type { App } from "../../lib/apps.ts"
import { Button } from "../Button/Button.tsx"
import { SuiteMark } from "../SuiteMark/SuiteMark.tsx"
import { SuiteSwitcher } from "../SuiteSwitcher/SuiteSwitcher.tsx"

export interface TopBarProps {
  /** App pemilik bilah: logo, aksen, dan app aktif di SuiteSwitcher. */
  app?: App
  /** Nama project (folder) yang sedang dibuka. */
  project?: string
  /** Path folder project, tampil redup di samping nama. */
  path?: string
  /** `false` menyembunyikan SuiteSwitcher (mis. layar sempit). */
  switcher?: boolean
  /** Alat khusus app di tengah, mis. SegmentedControl tampilan Satu/Grid. Satu kelompok saja. */
  center?: ReactNode
  /** Menampilkan tombol "Tutup project" (text, small, ikon x) di kanan sebelum SuiteSwitcher. */
  onCloseProject?: () => void
  /** Indikator aktivitas di HP (di desktop tempatnya StatusBar). */
  activity?: ReactNode
}

/** Bilah atas yang sama di tiga app: logo, project, alat tengah, Tutup project, SuiteSwitcher, bantuan, pengaturan. */
export function TopBar({ app = "rona", project = "Wedding Dita & Raka", path = "D:/Proyek/2026-11-wedding", switcher = true, center, onCloseProject, activity }: TopBarProps) {
  return (
    <header className="cs-topbar" data-app={app}>
      <SuiteMark app={app} size={24} />
      <div className="cs-topbar-project">
        <span className="cs-topbar-name">{project}</span>
        <span className="cs-topbar-path">{path}</span>
      </div>
      {center && <div className="cs-topbar-center">{center}</div>}
      <div className="cs-topbar-end">
        {activity && <span className="cs-topbar-activity">{activity}</span>}
        {onCloseProject && <Button variant="text" size="small" prependIcon="x" onClick={onCloseProject}>Tutup project</Button>}
        {switcher && <SuiteSwitcher current={app} />}
        <Button variant="text" size="small" icon="help" label="Pintasan dan bantuan" aria-haspopup="menu" />
        <Button variant="text" size="small" icon="gear" label="Pengaturan" />
      </div>
    </header>
  )
}
