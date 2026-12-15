import { trackBlockedUsers } from './blocklist'
import { patchChat } from './chat'
import { resetDetection } from './detection'
import { guardVoiceAndGroups } from './guards'
import { stopScan } from './scan'
import SettingsComponent from './settings'
import { bindPlugin, DefaultSettings } from './shared'
import { patchSurfaces } from './surfaces'
import type { Settings } from './shared'

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage, plugin }) {
		bindPlugin(plugin)
		cleanup(stopScan, resetDetection, () => bindPlugin(undefined))

		trackBlockedUsers(jsonStorage, cleanup)
		patchSurfaces(cleanup)
		patchChat(cleanup)
		guardVoiceAndGroups(cleanup)
	},
	SettingsComponent,
})
