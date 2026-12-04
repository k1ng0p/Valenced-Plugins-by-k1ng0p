import { Stores } from '@valenced/discord/flux'
import type { DiscordModules } from '@valenced/discord/types'

type Store<T> = DiscordModules.Flux.Store<T>

export interface VoiceState {
	userId: string
	channelId?: string | null
}

export const getUserStore = () =>
	Stores.UserStore as Store<{
		getUser(
			userId: string,
		): { username: string; globalName?: string } | undefined
		getCurrentUser(): { id: string }
	}>

export const getChannelStore = () =>
	Stores.ChannelStore as Store<{
		getChannel(
			channelId: string,
		): { type: number; recipients?: string[] } | undefined
	}>

export const getVoiceStateStore = () =>
	Stores.VoiceStateStore as Store<{
		getVoiceStatesForChannel(
			channelId: string,
		): Record<string, VoiceState> | null
		getVoiceStateForUser(userId: string): VoiceState | undefined
	}>

export const getSelectedChannelStore = () =>
	Stores.SelectedChannelStore as Store<{
		getChannelId(): string | undefined
	}>

export const getMessageStore = () =>
	Stores.MessageStore as Store<{
		getMessages(channelId: string): {
			toArray(): { id: string; content?: string; author?: { id: string } }[]
		}
	}>
