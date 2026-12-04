import { patchChat } from './chat'
import { resetDetection } from './detection'
import { guardVoiceAndGroups } from './guards'
import { bindPlugin } from './shared'
import { patchSurfaces } from './surfaces'

export default plugin({
	start({ cleanup, plugin }) {
		bindPlugin(plugin)
		cleanup(resetDetection, () => bindPlugin(undefined))

		patchSurfaces(cleanup)
		patchChat(cleanup)
		guardVoiceAndGroups(cleanup)
	},
})
