import { onStateChange } from './detection'
import { DefaultSettings, reportError } from './shared'
import { getDisplayName, getUserStore } from './stores'
import type { JsonStorage } from '@valenced/json-storage'
import type { PluginApi } from '@valenced/plugins/types'
import type { Settings } from './shared'

let storage: JsonStorage<Settings> | undefined
let data: Settings = DefaultSettings
let ready: Promise<void> = Promise.resolve()

function persist() {
	storage
		?.set({ ...data, blockedBy: [...data.blockedBy] }, true)
		.catch(reportError)
}

export function trackBlockedUsers(
	jsonStorage: JsonStorage<Settings>,
	cleanup: PluginApi['cleanup'],
) {
	storage = jsonStorage
	ready = jsonStorage
		.get()
		.then(loaded => {
			data = { ...DefaultSettings, ...loaded }
		})
		.catch(reportError)

	cleanup(
		onStateChange((userId, blocked) => {
			ready.then(() => {
				const others = data.blockedBy.filter(user => user.id !== userId)
				const next = blocked
					? [
							...others,
							{
								id: userId,
								name: getDisplayName(userId),
								avatar: getUserStore().getUser(userId)?.avatar,
							},
						]
					: others

				if (blocked || next.length !== data.blockedBy.length) {
					data = { ...data, blockedBy: next }
					persist()
				}
			})
		}),
		() => {
			storage = undefined
		},
	)
}

export function clearBlockedUsers() {
	data = { ...data, blockedBy: [] }
	persist()
}

export function recordScanFinished() {
	data = { ...data, lastScan: Date.now() }
	persist()
}
