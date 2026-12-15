import { getErrorStack } from '@valenced/utils/error'
import type { PluginApi } from '@valenced/plugins/types'

export interface BlockedUser {
	id: string
	name: string
	avatar?: string | null
}

export interface Settings {
	blockedBy: BlockedUser[]
	lastScan?: number
}

export const DefaultSettings: Settings = { blockedBy: [] }

export const sleep = (ms: number) =>
	new Promise<void>(resolve => setTimeout(resolve, ms))

type ErrorReporter = Pick<PluginApi['plugin'], 'reportError'>

let plugin: ErrorReporter | undefined
const reportedErrors = new Set<string>()

export function bindPlugin(pluginApi: ErrorReporter | undefined) {
	plugin = pluginApi
	reportedErrors.clear()
}

export function reportError(error: unknown) {
	const report = error instanceof Error ? error : getErrorStack(error)
	const key = String(report)
	if (reportedErrors.has(key)) return

	reportedErrors.add(key)
	plugin?.reportError(report)
}

export function safely(task: () => void) {
	try {
		task()
	} catch (error) {
		reportError(error)
	}
}
