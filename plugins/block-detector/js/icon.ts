import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { reportError } from './shared'

const IconName = 'DenyIcon'
const FallbackColor = '#f23f43'

export const getIconAsset = () => getAssetIdByName(IconName, 'png')

export function resolveDangerColor() {
	try {
		const token = Tokens.default?.colors?.STATUS_DANGER
		const color = typeof token === 'string' ? token : token?.resolve?.()
		return typeof color === 'string' ? color : FallbackColor
	} catch (error) {
		reportError(error)
		return FallbackColor
	}
}
