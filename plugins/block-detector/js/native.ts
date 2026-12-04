import { callNativeMethodSync } from '@valenced/modules/native'

export type ChatBadge = [resource: string, color: number]

export type ChatBadges = Record<string, ChatBadge | null>

export function putChatBadges(badges: ChatBadges) {
	callNativeMethodSync('k1ngop.blockdetector.put', [JSON.stringify(badges)])
}

export function clearChatBadges() {
	callNativeMethodSync('k1ngop.blockdetector.clear', [])
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'k1ngop.blockdetector.put': [[json: string], null]
		'k1ngop.blockdetector.clear': [[], null]
	}
}
