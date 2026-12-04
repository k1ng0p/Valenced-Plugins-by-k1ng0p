import { useReRender } from '@valenced/utils/react'
import { useEffect } from 'react'
import { Image, Text } from 'react-native'
import { trace } from './debug'
import { ensureDetection, getKnownState, isFresh } from './detection'
import { getIconAsset, resolveDangerColor } from './icon'
import { reportError } from './shared'

function useBlockState(userId: string) {
	const rerender = useReRender()

	useEffect(() => {
		if (isFresh(userId)) return

		let mounted = true
		ensureDetection(userId)
			.then(() => mounted && rerender())
			.catch(reportError)

		return () => {
			mounted = false
		}
	}, [userId, rerender])

	return getKnownState(userId)
}

export function BlockedBadge({
	userId,
	size = 16,
}: {
	userId: string
	size?: number
}) {
	const state = useBlockState(userId)
	trace('badgeRender', `${userId}:${state}`)
	if (state !== 'blockedYou') return null

	const assetId = getIconAsset()
	if (!assetId) {
		reportError(new Error(`No icon asset found`))
		return <Text style={{ fontSize: size - 2, marginLeft: 4 }}>🚫</Text>
	}

	return (
		<Image
			source={assetId}
			style={{
				width: size,
				height: size,
				marginLeft: 4,
				tintColor: resolveDangerColor(),
				resizeMode: 'contain',
			}}
		/>
	)
}
