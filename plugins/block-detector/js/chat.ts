import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'
import { Image, processColor } from 'react-native'
import {
	ensureDetection,
	getKnownState,
	isFresh,
	onStateChange,
} from './detection'
import { getIconAsset, resolveDangerColor } from './icon'
import { clearChatBadges, putChatBadges } from './native'
import { reportError } from './shared'
import { getUserStore } from './stores'
import type { PluginApi } from '@valenced/plugins/types'
import type { ChatBadge, ChatBadges } from './native'

interface RowManager {
	prototype: {
		generate(row: MessageRow): MessageRow
	}
}

interface MessageRow {
	type?: number
	message?: { id: string; authorId?: string }
}

const MessageRowType = 1
const Capacity = 2000

let resourceName: string | undefined

function getBadge(): ChatBadge | undefined {
	if (!resourceName) {
		const assetId = getIconAsset()
		if (!assetId) {
			reportError(new Error('No icon asset found'))
			return
		}

		const { uri } = Image.resolveAssetSource(assetId)
		const name =
			uri
				.split('/')
				.pop()
				?.replace(/\.\w+$/, '')
				.replace(/_+/g, '_')
				.toLowerCase() ?? ''
		if (!/^\w+$/.test(name)) {
			reportError(new Error(`Icon is not a drawable resource: ${uri}`))
			return
		}

		resourceName = name
	}

	const color = processColor(resolveDangerColor())
	if (typeof color === 'number') return [resourceName, color]
}

export function patchChat(cleanup: PluginApi['cleanup']) {
	const authors = new Map<string, string>()
	const sent = new Map<string, boolean>()
	let nativeFailed = false

	function push(messageIds: Iterable<string>) {
		if (nativeFailed) return

		const badge = getBadge()
		const updates: ChatBadges = {}

		for (const id of messageIds) {
			const authorId = authors.get(id)
			if (!authorId) continue

			const blocked = !!badge && getKnownState(authorId) === 'blockedYou'
			if ((sent.get(id) ?? false) === blocked) continue

			sent.set(id, blocked)
			updates[id] = blocked ? (badge ?? null) : null
		}

		if (!Object.keys(updates).length) return

		try {
			putChatBadges(updates)
		} catch (error) {
			nativeFailed = true
			reportError(error)
		}
	}

	cleanup(
		onStateChange(userId =>
			push(
				[...authors]
					.filter(([, author]) => author === userId)
					.map(([id]) => id),
			),
		),
		() => {
			if (!nativeFailed) clearChatBadges()
		},
		getModules(withName<RowManager>('RowManager'), ({ prototype }) => {
			cleanup(
				after(prototype, 'generate', row => {
					const message = row?.type === MessageRowType ? row.message : undefined
					const authorId = message?.authorId
					if (!message || !authorId) return row
					if (authorId === getUserStore().getCurrentUser().id) return row

					if (!authors.has(message.id)) {
						authors.set(message.id, authorId)

						if (authors.size > Capacity) {
							const oldest = authors.keys().next().value as string
							authors.delete(oldest)
							sent.delete(oldest)
						}
					}

					if (!isFresh(authorId)) ensureDetection(authorId).catch(reportError)
					push([message.id])

					return row
				}),
			)
		}),
	)
}
