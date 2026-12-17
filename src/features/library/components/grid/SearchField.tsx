import { useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Input } from "@/shared/components/ui"
import { debounce } from "@/shared/helpers"
import { useT } from "@/shared/i18n"

export function SearchField() {
  const t = useT()

  const setFilter = useAppStore(s => s.catalog.setFilter)
  const storeSearch = useAppStore(s => s.catalog.filter.search)
  const [value, setValue] = useState(storeSearch)

  // Filters reset from elsewhere (Reset filters, the empty state) must clear the box too.
  useEffect(() => {
    if (storeSearch === "") setValue("")
  }, [storeSearch])

  const debouncedSetFilter = useMemo(() => debounce((search: string) => setFilter({ search }), 300), [setFilter])
  useEffect(() => () => debouncedSetFilter.cancel(), [debouncedSetFilter])

  return (
    <div className="relative hidden md:block">
      <Search
        className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id="navbar-search"
        name="navbar-search"
        type="search"
        value={value}
        onChange={e => {
          setValue(e.target.value)
          debouncedSetFilter(e.target.value)
        }}
        placeholder={t("library.search-field.search-photos")}
        aria-label={t("library.search-field.search-photos-2")}
        className="h-7 w-44 pl-7 text-xs"
      />
    </div>
  )
}
