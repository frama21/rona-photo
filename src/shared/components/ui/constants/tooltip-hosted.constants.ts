import { createContext } from "react"

/** True inside a provider that already hosts the shared tooltip (providers nest: the Welcome screen has its own). */
export const HostedContext = createContext(false)
