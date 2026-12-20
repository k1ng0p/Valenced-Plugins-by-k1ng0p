import {
	ActionSheetActionCreators,
	ActionSheetActionCreatorsModuleId,
	ToastActionCreators,
} from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { getModules, lookupModule } from '@valenced/modules/finders'
import {
	withDependencies,
	withName,
	withProps,
} from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { cloneElement, createElement, isValidElement } from 'react'
import { StyleSheet, View } from 'react-native'
import DestinationSheet from './destination-sheet'
import ReplySheet from './reply-sheet'
import SettingsComponent from './settings'
import type { ComponentProps, FC, ReactElement } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { Entry } from './destination-sheet'

export interface Settings {
	bio: boolean
	copy: boolean
	everyone: boolean
	pickDestination: boolean
}

const DefaultSettings: Settings = {
	bio: true,
	copy: true,
	everyone: true,
	pickDestination: true,
}

const ALERT_KEY = 'k1ngop.profile-replies'
const CUSTOM_STATUS = 4
const MENU_CLOSE_MS = 350
const GROUP_DM = 3
const TEXT_CHANNELS = new Set([0, 5])
const SEND_MESSAGES = 1n << 11n

const VERBS = {
	reply: 'Replied to',
	react: 'Reacted to',
}

type Kind = keyof typeof VERBS

interface Target {
	userId: string
	subject: 'status' | 'bio'
	text: string
}

interface StatusActivity {
	type?: number
	state?: string
	emoji?: { id?: string; name?: string; animated?: boolean } | null
}

interface StatusPillProps {
	customStatusActivity?: StatusActivity
	user?: { id: string }
}

interface BioTextProps {
	bio?: string
	userId?: string
}

type Pill<P> = (
	props: P,
) => ReactElement<{ style?: StyleProp<ViewStyle> }> | null

interface EmojiSelection {
	surrogates?: string
	id?: string
	name?: string
	animated?: boolean
}

interface PresenceStore {
	getUserIds?(): string[]
	getActivities(userId: string): StatusActivity[]
}

interface RelationshipStore {
	getFriendIDs(): string[]
}

interface UserStore {
	getUser(id: string): { globalName?: string; username?: string } | undefined
	getCurrentUser(): { id: string } | undefined
}

interface ChannelInfo {
	id: string
	name?: string
	type: number
	recipients?: string[]
}

interface GuildStore {
	getGuild(id: string): unknown
	getGuilds(): Record<string, { id: string; name: string }>
}

interface PrivateChannelStore {
	getChannel(id: string): unknown
	getSortedPrivateChannels(): ChannelInfo[]
}

interface GuildChannelStore {
	getDefaultChannel(guildId: string): unknown
	getChannels(guildId: string): { SELECTABLE?: { channel: ChannelInfo }[] }
}

interface PermissionStore {
	computePermissions(channel: ChannelInfo): bigint
	can(permission: bigint, channel: ChannelInfo): boolean
}

interface MessageActions {
	sendMessage(
		channelId: string,
		message: object,
		waitForChannelReady?: boolean,
		extra?: object,
	): Promise<{ ok?: boolean; status?: number; body?: unknown } | undefined>
	receiveMessage(channelId: string, message: object): void
}

interface ChannelActions {
	ensurePrivateChannel(userId: string): Promise<string | { id: string }>
}

interface EmojiPicker {
	openEmojiPickerActionSheet(options: {
		onPressEmoji(selection: EmojiSelection): void
		pickerIntention: number
		reactionType: number
		analyticsObject: string
	}): void
}

// The status bubble offsets itself with its own root style. Keeping that on the
// anchor instead lets the menu open on the visible pill and not on the space around it.
const PLACEMENT_KEYS = new Set([
	'margin',
	'marginLeft',
	'marginRight',
	'marginTop',
	'marginBottom',
	'marginHorizontal',
	'marginVertical',
	'marginStart',
	'marginEnd',
	'position',
	'left',
	'right',
	'top',
	'bottom',
	'alignSelf',
	'transform',
])

// Unicode picks carry `surrogates`, custom ones come as `id`, `name` and `animated`.
// The picker suffixes duplicate emoji names with `~n`, which breaks the mention.
function emojiText({ surrogates, id, name, animated }: EmojiSelection) {
	if (surrogates) return surrogates
	if (id && name)
		return `<${animated ? 'a' : ''}:${name.replace(/~\d+$/, '')}:${id}>`
}

// Server emoji don't render in a quote, so only Unicode emoji are kept.
function statusText({ emoji, state }: StatusActivity) {
	const unicode = emoji && !emoji.id ? (emoji.name ?? '') : ''

	return `${unicode} ${state ?? ''}`.trim().replace(/\r?\n/g, ' ')
}

// Bios pad themselves with invisible characters and blank lines to line up their layout,
// and server emoji don't render in a quote, so both are dropped.
function bioText(bio: string) {
	return bio
		.replace(/<a?:\w+:\d+>/g, '')
		.replace(
			/[\u00A0\u00AD\u115F\u1160\u180E\u200B\u200C\u2060-\u2064\u2800\u3164\uFEFF]/g,
			' ',
		)
		.split(/\r?\n/)
		.map(line => line.replace(/\s+/g, ' ').trim())
		.filter(Boolean)
		.join('\n')
}

// Exactly what the profile shows, custom emoji included, for copying.
function rawStatus({ emoji, state }: StatusActivity) {
	const emojiText = emoji?.id
		? `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`
		: emoji?.name

	return [emojiText, state].filter(Boolean).join(' ')
}

// Discord epoch is 2015-01-01
const snowflake = () => (BigInt(Date.now() - 1420070400000) << 22n).toString()

function anchorFor(el: ReturnType<Pill<never>> & object, ref: unknown) {
	const style = (StyleSheet.flatten(el.props.style) ?? {}) as Record<
		string,
		unknown
	>
	const outer: Record<string, unknown> = { alignSelf: 'flex-start' }
	const inner: Record<string, unknown> = {}

	for (const key in style)
		(PLACEMENT_KEYS.has(key) ? outer : inner)[key] = style[key]

	return (
		<View
			ref={ref as never}
			collapsable={false}
			pointerEvents="box-only"
			style={outer}
		>
			{cloneElement(el, { style: inner })}
		</View>
	)
}

function withoutPill<Props extends object>(
	allProps: Props & { Pill: unknown },
) {
	return Object.fromEntries(
		Object.entries(allProps).filter(([key]) => key !== 'Pill'),
	) as Props
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	start({ cleanup, jsonStorage: storage, plugin }) {
		const enabled = (key: keyof Settings) =>
			storage.cache?.[key] ?? DefaultSettings[key]

		const refs: {
			presence?: PresenceStore
			friends?: RelationshipStore
			messages?: MessageActions
			channels?: ChannelActions
			guilds?: GuildStore
			privateChannels?: PrivateChannelStore
			guildChannels?: GuildChannelStore
			permissions?: PermissionStore
			picker?: EmojiPicker
		} = {}

		cleanup(
			getModules(withProps<PresenceStore>('getActivities'), m => {
				refs.presence ??= m
			}),
			getModules(withProps<RelationshipStore>('getFriendIDs'), m => {
				refs.friends ??= m
			}),
			getModules(
				withProps<MessageActions>('sendMessage', 'receiveMessage'),
				m => {
					refs.messages ??= m
				},
			),
			getModules(withProps<ChannelActions>('ensurePrivateChannel'), m => {
				refs.channels ??= m
			}),
			getModules(withProps<EmojiPicker>('openEmojiPickerActionSheet'), m => {
				refs.picker ??= m
			}),
			getModules(withProps<GuildStore>('getGuild', 'getGuilds'), m => {
				refs.guilds ??= m
			}),
			getModules(
				withProps<PrivateChannelStore>(
					'getSortedPrivateChannels',
					'getChannel',
				),
				m => {
					refs.privateChannels ??= m
				},
			),
			getModules(
				withProps<GuildChannelStore>('getChannels', 'getDefaultChannel'),
				m => {
					refs.guildChannels ??= m
				},
			),
			getModules(withProps<PermissionStore>('can', 'computePermissions'), m => {
				refs.permissions ??= m
			}),
		)

		// Loaded on first use. The picker is found through the modules it sits between.
		function resolvePicker() {
			const { ordered, relative, unordered } = withDependencies
			const withPicker = withProps<EmojiPicker>('openEmojiPickerActionSheet')
			const options = { initialize: true } as const

			// The strict dependency order is tried first. Builds that reorder the
			// picker's dependencies still depend on the action sheet module.
			refs.picker ??=
				lookupModule(
					withDependencies<EmojiPicker>(
						ordered([
							relative(1),
							ActionSheetActionCreatorsModuleId,
							relative(2),
						]),
					).and(withPicker),
					options,
				)[0] ??
				lookupModule(
					withDependencies<EmojiPicker>(
						unordered([ActionSheetActionCreatorsModuleId]),
					).and(withPicker),
					options,
				)[0]

			return refs.picker
		}

		// Non-friends have presences too, so every known user is searched.
		const ownerOf = (activity: StatusActivity) =>
			(refs.presence?.getUserIds?.() ?? refs.friends?.getFriendIDs())?.find(
				id =>
					refs.presence
						?.getActivities(id)
						?.some(a => a.type === CUSTOM_STATUS && a === activity),
			)

		const canReplyTo = (userId: string) =>
			enabled('everyone') || !!refs.friends?.getFriendIDs().includes(userId)

		// Own status and bio open their editors on tap, so they get no menu.
		const isSelf = (userId: string) =>
			(Stores.UserStore as unknown as UserStore).getCurrentUser()?.id === userId

		// Your own status pill gets an edit prop and opens the status editor on tap.
		const isEditable = (props: object) =>
			Object.entries(props).some(
				([key, value]) => /^(on)?edit/i.test(key) && value,
			)

		const nameOf = (userId: string) => {
			const user = (Stores.UserStore as unknown as UserStore).getUser(userId)

			return user?.globalName || user?.username || 'user'
		}

		async function send(
			target: Target,
			kind: Kind,
			body: string,
			destination?: string,
		) {
			try {
				const { channels, messages } = refs

				if (!messages) throw new Error('Missing Discord module: sendMessage')

				let channelId = destination

				if (!channelId) {
					if (!channels)
						throw new Error('Missing Discord module: ensurePrivateChannel')

					const dm = await channels.ensurePrivateChannel(target.userId)

					channelId = typeof dm === 'string' ? dm : dm.id
				}

				const quote = target.text.replace(/\r?\n/g, '\n> ')
				const res = await messages.sendMessage(
					channelId,
					{
						content: `> -# *${VERBS[kind]} ${nameOf(target.userId)}'s ${target.subject}*\n> ${quote}\n${body}`,
						tts: false,
						invalidEmojis: [],
						validNonShortcutEmojis: [],
					},
					// A channel that isn't open never becomes ready, so waiting would stall the send.
					!destination,
					{ nonce: snowflake() },
				)

				if (res?.ok === false)
					throw new Error(
						`Send failed (${res.status}): ${JSON.stringify(res.body)}`,
					)

				ToastActionCreators.open(ALERT_KEY, {
					text: kind === 'reply' ? 'Reply sent' : 'Reaction sent',
				})
			} catch (e) {
				plugin.reportError(e)
			}
		}

		function openReply(target: Target) {
			ActionSheetActionCreators.openLazy(
				Promise.resolve({ default: ReplySheet }),
				ALERT_KEY,
				{
					name: nameOf(target.userId),
					subject: target.subject,
					quote: target.text,
					onSend: reply => {
						ActionSheetActionCreators.hideActionSheet(ALERT_KEY)
						deliver(target, 'reply', reply)
					},
				},
			)
		}

		const groupName = ({ name, recipients = [] }: ChannelInfo) =>
			name || recipients.map(nameOf).join(', ') || 'Group DM'

		function openDestination(onPick: (channelId?: string) => void) {
			ActionSheetActionCreators.openLazy(
				Promise.resolve({ default: DestinationSheet }),
				ALERT_KEY,
				{
					guilds: (): Entry[] =>
						Object.values(refs.guilds?.getGuilds() ?? {})
							.map(({ id, name }) => ({ id, name }))
							.sort((a, b) => a.name.localeCompare(b.name)),
					groups: (): Entry[] =>
						(refs.privateChannels?.getSortedPrivateChannels() ?? [])
							.filter(c => c.type === GROUP_DM)
							.map(c => ({ id: c.id, name: groupName(c) })),
					channels: (guildId: string): Entry[] =>
						(refs.guildChannels?.getChannels(guildId).SELECTABLE ?? [])
							.map(({ channel }) => channel)
							.filter(
								c =>
									TEXT_CHANNELS.has(c.type) &&
									refs.permissions?.can(SEND_MESSAGES, c) !== false,
							)
							.map(c => ({ id: c.id, name: c.name ?? c.id })),
					onPick: (channelId?: string) => {
						ActionSheetActionCreators.hideActionSheet(ALERT_KEY)
						onPick(channelId)
					},
				},
			)
		}

		// The sheet that collected the text is still closing, so the next one waits for it.
		function deliver(target: Target, kind: Kind, body: string) {
			if (!enabled('pickDestination')) return send(target, kind, body)

			clearTimeout(pendingSheet)
			pendingSheet = setTimeout(
				() => openDestination(channelId => send(target, kind, body, channelId)),
				MENU_CLOSE_MS,
			)
		}

		function openReact(target: Target) {
			try {
				const picker = resolvePicker()

				if (!picker) throw new Error('Missing Discord module: emoji picker')

				picker.openEmojiPickerActionSheet({
					onPressEmoji: selection => {
						const emoji = selection && emojiText(selection)

						if (!emoji)
							return ToastActionCreators.open(ALERT_KEY, {
								text: 'This emoji is not supported',
							})

						ActionSheetActionCreators.hideActionSheet()
						deliver(target, 'react', emoji)
					},
					pickerIntention: 0,
					reactionType: 0,
					analyticsObject: 'Message',
				})
			} catch (e) {
				plugin.reportError(e)
			}
		}

		// Closing a sheet hides action sheets, so the next one has to wait for it.
		let pendingSheet: ReturnType<typeof setTimeout> | undefined

		cleanup(() => clearTimeout(pendingSheet))

		let ReactionIcon: ReturnType<typeof lookupGeneratedIconComponent>
		let ReplyIcon: ReturnType<typeof lookupGeneratedIconComponent>
		let CopyIcon: ReturnType<typeof lookupGeneratedIconComponent>

		function TargetMenu({
			subject,
			text,
			raw,
			userId,
			reply,
			copy,
			children,
		}: {
			subject: Target['subject']
			text: string
			raw: string
			userId?: string
			reply: boolean
			copy: boolean
			children: ComponentProps<typeof Design.ContextMenu>['children']
		}) {
			const target = reply && userId ? { userId, subject, text } : undefined

			// triggerOnTap is missing from ContextMenuProps but supported by the menu.
			const { ContextMenu: Menu } = Design as {
				ContextMenu: FC<
					ComponentProps<typeof Design.ContextMenu> & { triggerOnTap?: boolean }
				>
			}

			ReactionIcon ??= lookupGeneratedIconComponent('ReactionIcon')
			ReplyIcon ??= lookupGeneratedIconComponent('ArrowAngleLeftUpIcon')
			CopyIcon ??= lookupGeneratedIconComponent('CopyIcon')

			return (
				<Menu
					title={userId ? `${nameOf(userId)}'s ${subject}` : `Copy ${subject}`}
					items={[
						...(target
							? [
									{
										label: 'React',
										IconComponent: ReactionIcon,
										action: () => {
											clearTimeout(pendingSheet)
											pendingSheet = setTimeout(
												() => openReact(target),
												MENU_CLOSE_MS,
											)
										},
									},
									{
										label: 'Reply',
										IconComponent: ReplyIcon,
										action: () => openReply(target),
									},
								]
							: []),
						...(copy
							? [
									{
										label: `Copy ${subject}`,
										IconComponent: CopyIcon,
										action: () => {
											Clipboard.setString(raw)
											ToastActionCreators.open(ALERT_KEY, { text: 'Copied' })
										},
									},
								]
							: []),
					]}
					triggerOnTap
				>
					{children}
				</Menu>
			)
		}

		// Renders the client's own pill inside the menu anchor, like Permission Viewer does with role pills.
		function StatusPillWithMenu(
			allProps: StatusPillProps & { Pill: Pill<StatusPillProps> },
		) {
			const { Pill } = allProps
			const props = withoutPill<StatusPillProps>(allProps)
			const el = Pill(props)
			const activity = props.customStatusActivity
			const userId = props.user?.id ?? (activity && ownerOf(activity))
			const reply = !!userId && canReplyTo(userId)
			const copy = enabled('copy')

			if (
				!isValidElement(el) ||
				!activity ||
				isEditable(props) ||
				(userId && isSelf(userId)) ||
				!(reply || copy)
			)
				return el

			return (
				<TargetMenu
					subject="status"
					text={statusText(activity)}
					raw={rawStatus(activity)}
					userId={userId}
					reply={reply}
					copy={copy}
				>
					{({ ref }) => anchorFor(el, ref)}
				</TargetMenu>
			)
		}

		function BioTextWithMenu(
			allProps: BioTextProps & { Pill: Pill<BioTextProps> },
		) {
			const { Pill } = allProps
			const props = withoutPill<BioTextProps>(allProps)
			const el = Pill(props)
			const { bio, userId } = props
			const text = bio ? bioText(bio) : ''
			const reply = !!text && !!userId && enabled('bio') && canReplyTo(userId)
			const copy = enabled('copy')

			if (
				!isValidElement(el) ||
				!bio ||
				(userId && isSelf(userId)) ||
				!(reply || copy)
			)
				return el

			return (
				<TargetMenu
					subject="bio"
					text={text}
					raw={bio}
					userId={userId}
					reply={reply}
					copy={copy}
				>
					{({ ref }) => (
						<View ref={ref as never} collapsable={false}>
							{el}
						</View>
					)}
				</TargetMenu>
			)
		}

		function patchDefault<P extends object>(
			name: string,
			Wrapper: FC<P & { Pill: Pill<P> }>,
		) {
			cleanup(
				getModules(
					withName<Pill<P>>(name),
					module => {
						const namespace = module as unknown as { default?: Pill<P> }

						if (typeof namespace?.default !== 'function')
							return plugin.reportError(
								new Error(
									`${name} has no default export, the menu cannot be installed.`,
								),
							)

						cleanup(
							instead(
								namespace as { default: Pill<P> },
								'default',
								(args, original) =>
									createElement(Wrapper, {
										...args[0],
										Pill: original,
									} as P & { Pill: Pill<P> }) as ReturnType<Pill<P>>,
							),
						)
					},
					{ returnNamespace: true },
				),
			)
		}

		patchDefault('UserProfileCustomStatusBubble', StatusPillWithMenu)
		patchDefault('BioText', BioTextWithMenu)
	},
	SettingsComponent,
})
