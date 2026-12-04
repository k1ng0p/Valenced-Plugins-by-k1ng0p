import { Dispatcher } from '@valenced/discord/common/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { detectBlockedUsers, getHttp } from './detection'
import { reportError } from './shared'
import { getChannelStore, getUserStore, getVoiceStateStore } from './stores'
import { confirmBlockedWarning } from './warnings'
import type { PluginApi } from '@valenced/plugins/types'
import type { VoiceState } from './stores'

interface VoiceActions {
	selectVoiceChannel(channelId: string | null, ...rest: unknown[]): unknown
}

const GroupDmType = 3
const VoiceChannelTypes = new Set([1, 2, 3, 13])
const JoinCheckTimeoutMs = 3000

const displayName = (userId: string) => {
	const user = getUserStore().getUser(userId)
	return user?.globalName || user?.username || 'Unknown user'
}

export function guardVoiceAndGroups(cleanup: PluginApi['cleanup']) {
	const warnedVoice = new Set<string>()
	const warnedGroups = new Map<string, string>()
	const pendingJoins = new Set<string>()
	let voiceActions: VoiceActions | undefined

	async function warnBeforeJoin(channelId: string, join: () => unknown) {
		const channel = getChannelStore().getChannel(channelId)
		if (
			!channel ||
			!VoiceChannelTypes.has(channel.type) ||
			pendingJoins.has(channelId)
		)
			return join()

		const me = getUserStore().getCurrentUser().id
		const occupants = Object.values(
			getVoiceStateStore().getVoiceStatesForChannel(channelId) ?? {},
		)
			.map(state => state.userId)
			.filter(userId => userId !== me)
		if (!occupants.length) return join()

		pendingJoins.add(channelId)
		try {
			const blocked = await Promise.race([
				detectBlockedUsers(occupants),
				new Promise<string[]>(resolve =>
					setTimeout(() => resolve([]), JoinCheckTimeoutMs),
				),
			])

			if (
				!blocked.length ||
				(await confirmBlockedWarning('voiceJoin', blocked.map(displayName)))
			)
				return join()
		} finally {
			pendingJoins.delete(channelId)
		}
	}

	async function warnAboutVoiceMember(channelId: string, userId: string) {
		const key = `${channelId}:${userId}`
		if (warnedVoice.has(key)) return
		warnedVoice.add(key)

		const [blocked] = await detectBlockedUsers([userId])
		if (!blocked) return
		if (
			getVoiceStateStore().getVoiceStateForUser(userId)?.channelId !== channelId
		)
			return

		if (await confirmBlockedWarning('voiceLeave', [displayName(userId)]))
			voiceActions?.selectVoiceChannel(null)
	}

	async function warnAboutGroup(channelId: string, recipients: string[]) {
		const membersKey = [...recipients].sort().join(',')
		if (warnedGroups.get(channelId) === membersKey) return
		warnedGroups.set(channelId, membersKey)

		const blocked = await detectBlockedUsers(recipients)
		if (!blocked.length) return

		if (await confirmBlockedWarning('group', blocked.map(displayName)))
			await getHttp().del({
				url: `/channels/${channelId}`,
				query: { silent: false },
			})
	}

	const flux: Record<string, (event: never) => void> = {
		VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[] }) {
			const me = getUserStore().getCurrentUser().id
			const channelId = getVoiceStateStore().getVoiceStateForUser(me)?.channelId
			if (!channelId) {
				warnedVoice.clear()
				return
			}

			for (const state of voiceStates)
				if (state.userId !== me && state.channelId === channelId)
					warnAboutVoiceMember(channelId, state.userId).catch(reportError)
		},
		CHANNEL_SELECT({ channelId }: { channelId?: string }) {
			if (!channelId) return

			const channel = getChannelStore().getChannel(channelId)
			if (channel?.type === GroupDmType && channel.recipients?.length)
				warnAboutGroup(channelId, channel.recipients).catch(reportError)
		},
	}

	for (const [type, handler] of Object.entries(flux))
		Dispatcher.subscribe(type, handler as never)

	cleanup(
		() => {
			for (const [type, handler] of Object.entries(flux))
				Dispatcher.unsubscribe(type, handler as never)
		},
		getModules(withProps<VoiceActions>('selectVoiceChannel'), module => {
			voiceActions = module

			cleanup(
				instead(module, 'selectVoiceChannel', function (args, original) {
					const [channelId] = args
					const join = () => Reflect.apply(original, this, args)
					if (channelId == null) return join()

					return warnBeforeJoin(channelId, join).catch(error => {
						reportError(error)
						return join()
					})
				}),
			)
		}),
	)
}
