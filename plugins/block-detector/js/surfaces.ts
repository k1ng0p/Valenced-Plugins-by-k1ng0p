import { Dispatcher } from '@valenced/discord/common/flux'
import { getModules } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { after, instead } from '@valenced/patcher'
import { findInTree } from '@valenced/utils/tree'
import { createElement } from 'react'
import { View } from 'react-native'
import { BlockedBadge } from './BlockedBadge'
import { trace } from './debug'
import {
	ensureDetection,
	getKnownState,
	isFresh,
	onBlockChange,
} from './detection'
import { patchTarget, withExactName } from './finders'
import { reportError, safely } from './shared'
import {
	getMessageStore,
	getSelectedChannelStore,
	getUserStore,
} from './stores'
import type { PluginApi } from '@valenced/plugins/types'

interface RowManager {
	prototype: {
		generate(row: MessageRow): MessageRow
	}
}

interface RowMessage {
	username?: string
	authorId?: string
	referencedMessage?: { message?: RowMessage }
}

interface MessageRow {
	type?: number
	message?: RowMessage
}

const MessageRowType = 1
const MemberRowKey = 'DetectBlockMemberRow'
const ProfileKey = 'DetectBlockProfile'
const BlockedMarker = ' 🚫'
const Walk = { walkable: new Set(['props', 'children']) }

const findNode = (tree: any, filter: (node: any) => boolean): any =>
	findInTree(tree, filter, Walk)

function patchMemberList(cleanup: PluginApi['cleanup']) {
	cleanup(
		getModules(withExactName('UserRow'), mod => {
			const target = patchTarget(mod)
			if (!target) return

			cleanup(
				instead(target.parent, target.key, function (args, original) {
					const result: any = Reflect.apply(original, this, args)

					safely(() => {
						const userId = args[0]?.user?.id
						if (!userId || userId === getUserStore().getCurrentUser().id) return
						if (
							findNode(result?.props?.label, node => node?.key === MemberRowKey)
						)
							return

						result.props.label = createElement(
							View,
							{
								key: MemberRowKey,
								style: {
									flexDirection: 'row',
									alignItems: 'center',
									justifyContent: 'flex-start',
								},
							},
							result.props.label,
							createElement(BlockedBadge, { key: MemberRowKey, userId }),
						)
					})

					return result
				}),
			)
		}),
	)
}

const pushBadge = (children: unknown, userId: string) => {
	if (!Array.isArray(children)) return trace('profileChildrenMissing')
	if (children.some(child => child?.key === ProfileKey)) return
	trace('profilePushed', userId)

	children.push(createElement(BlockedBadge, { key: ProfileKey, userId }))
}

const nodeName = (node: any): string | undefined =>
	node?.type?.displayName ??
	node?.type?.name ??
	node?.type?.type?.name ??
	node?.type?.render?.name

function patchDisplayName(tree: any) {
	const node = findNode(
		tree,
		candidate => candidate?.type?.name === 'DisplayName',
	)
	if (!node) {
		trace('profileNameNodeMissing')
		return false
	}

	trace('profileNameNodeFound')
	after(node, 'type', (rendered: any) => {
		safely(() => pushBadge(rendered?.props?.children, node.props?.user?.id))
		return rendered
	})

	return true
}

function patchPrimaryInfo(info: any) {
	if (patchDisplayName(info)) return

	const inner = findNode(
		info,
		node => nodeName(node) === 'UserProfilePrimaryInfo',
	)
	const holder =
		typeof inner?.type === 'function'
			? inner
			: typeof inner?.type?.type === 'function'
				? inner.type
				: undefined
	if (!holder) return trace('profileInnerMissing')

	trace('profileInnerFound')
	after(holder, 'type', (content: any) => {
		safely(() => patchDisplayName(content))
		return content
	})
}

function patchProfile(cleanup: PluginApi['cleanup']) {
	cleanup(
		getModules(
			withProps<{ DisplayName: (props: any) => any }>('DisplayName'),
			mod => {
				cleanup(
					instead(mod, 'DisplayName', function (args, original) {
						const result: any = Reflect.apply(original, this, args)

						safely(() => {
							const userId = args[0]?.user?.id
							trace('profileDisplayName', String(userId))
							if (userId)
								pushBadge(
									result?.props?.children?.props?.children?.[0]?.props
										?.children,
									userId,
								)
						})

						return result
					}),
				)
			},
		),
		getModules(withExactName('UserProfileContent'), mod => {
			const target = patchTarget(mod)
			if (!target) return trace('profileContentNoTarget')
			trace('profileContentModule')

			cleanup(
				after(target.parent, target.key, (result: any) => {
					safely(() => {
						trace('profileContentRender')
						const primary = findNode(
							result,
							node => node?.type?.name === 'PrimaryInfo',
						)
						if (!primary) return trace('profilePrimaryMissing')
						trace('profilePrimaryFound')

						after(primary, 'type', (info: any) => {
							safely(() => patchPrimaryInfo(info))
							return info
						})
					})

					return result
				}),
			)
		}),
	)
}

export function patchSurfaces(cleanup: PluginApi['cleanup']) {
	patchMemberList(cleanup)
	patchProfile(cleanup)
}
