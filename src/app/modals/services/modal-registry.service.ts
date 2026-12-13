import { registerModals } from "@/app/stores"
import { MODALS } from "../constants/modal-host.constants"

// Publishes the discovered modal ids to the store layer, where feature menus can read them through `hasModal`.
registerModals(MODALS.map(m => m.id))
