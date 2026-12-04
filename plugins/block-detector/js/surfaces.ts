import { getModules } from '@valenced/modules/finders'
import { after, instead } from '@valenced/patcher'
import { findInTree } from '@valenced/utils/tree'
import { createElement } from 'react'
import { View } from 'react-native'
import { BlockedBadge } from './BlockedBadge'
import { patchTarget, withExactName } from './finders'
import { safely } from './shared'
import { getUserStore } from './stores'
import type { PluginApi } from '@valenced/plugins/types'

const MemberRowKey = 'BlockDetectorMemberRow'
const ProfileKey = 'BlockDetectorProfile'
const Walk = { walkable: new Set(['props', 'children']) }

const findNode = (tree: any, filter: (node: any) => boolean): any =>
	findInTree(tree, filter, Walk)

const nodeName = (node: any): string | undefined =>
	node?.type?.displayName ??
	node?.type?.name ??
	node?.type?.type?.name ??
	node?.type?.render?.name

function pushBadge(children: unknown, userId: string) {
	if (!Array.isArray(children)) return
	if (children.some(child => child?.key === ProfileKey)) return

	children.push(createElement(BlockedBadge, { key: ProfileKey, userId }))
}

function patchDisplayName(tree: any) {
	const node = findNode(
		tree,
		candidate => candidate?.type?.name === 'DisplayName',
	)
	if (!node) return false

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
	if (!holder) return

	after(holder, 'type', (content: any) => {
		safely(() => patchDisplayName(content))
		return content
	})
}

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

function patchProfile(cleanup: PluginApi['cleanup']) {
	cleanup(
		getModules(withExactName('UserProfileContent'), mod => {
			const target = patchTarget(mod)
			if (!target) return

			cleanup(
				after(target.parent, target.key, (result: any) => {
					safely(() => {
						const primary = findNode(
							result,
							node => node?.type?.name === 'PrimaryInfo',
						)
						if (!primary) return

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
