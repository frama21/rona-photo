import { EDIT_TOOLS } from "@/modules/develop/components/edit-panel/constants/edit-tools.constant"

/**
 * Whether an id is one of the mobile Edit tools.
 * @param id - The tool id.
 * @returns True for an Edit tool.
 */
export const isEditTool = (id: string): boolean => EDIT_TOOLS.some(tool => tool.id === id)
