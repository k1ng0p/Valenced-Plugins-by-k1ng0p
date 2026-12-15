import { Stores } from '@valenced/discord/flux'
import type { DiscordModules } from '@valenced/discord/types'

type Store<T> = DiscordModules.Flux.Store<T>

export interface VoiceState {
	userId: string
	channelId?: string | null
}

export const getUserStore = () =>
	Stores.UserStore as Store<{
		getUser(userId: string):
			| {
					username: string
					globalName?: string
					bot?: boolean
					avatar?: string | null
			  }
			| undefined
		getCurrentUser(): { id: string }
		getUsers(): Record<string, unknown>
	}>

export const getChannelStore = () =>
	Stores.ChannelStore as Store<{
		getChannel(
			channelId: string,
		): { type: number; recipients?: string[] } | undefined
		getSortedPrivateChannels(): { recipients?: string[] }[]
	}>

export const getVoiceStateStore = () =>
	Stores.VoiceStateStore as Store<{
		getVoiceStatesForChannel(
			channelId: string,
		): Record<string, VoiceState> | null
		getVoiceStateForUser(userId: string): VoiceState | undefined
	}>

export const getGuildStore = () =>
	Stores.GuildStore as Store<{
		getGuilds(): Record<string, unknown>
	}>

export const getGuildMemberStore = () =>
	Stores.GuildMemberStore as Store<{
		getMemberIds(guildId: string): string[]
	}>

export function getDisplayName(userId: string) {
	const user = getUserStore().getUser(userId)
	return user?.globalName || user?.username || 'Unknown user'
}
