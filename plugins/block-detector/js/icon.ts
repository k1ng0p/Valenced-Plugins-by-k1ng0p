import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { reportError } from './shared'

const IconName = 'DenyIcon'

export const getIconAsset = () => getAssetIdByName(IconName, 'png')

export function resolveColor(name: string, fallback: string) {
	try {
		const token = Tokens.default?.colors?.[name]
		const color = typeof token === 'string' ? token : token?.resolve?.()
		return typeof color === 'string' ? color : fallback
	} catch (error) {
		reportError(error)
		return fallback
	}
}

export const resolveDangerColor = () => resolveColor('STATUS_DANGER', '#f23f43')
