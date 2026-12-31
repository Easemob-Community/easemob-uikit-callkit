// HBuilderX exposes the UTS functions at the plugin root. Node has no UTS runtime.
import { vi } from 'vitest'

export const sendMiniWindow = vi.fn<(raw: string) => void>()
export const setMiniWindowListener = vi.fn<(callback: ((payload: string) => void) | null) => void>()
