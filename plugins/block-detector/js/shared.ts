import { getErrorStack } from '@valenced/utils/error'
import type { PluginApi } from '@valenced/plugins/types'

let plugin: PluginApi['plugin'] | undefined
const reportedErrors = new Set<string>()

export function bindPlugin(pluginApi: PluginApi['plugin'] | undefined) {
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
