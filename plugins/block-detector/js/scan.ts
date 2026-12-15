import { recordScanFinished } from './blocklist'
import { ensureDetection, isFresh } from './detection'
import { reportError, sleep } from './shared'
import {
	getChannelStore,
	getGuildMemberStore,
	getGuildStore,
	getUserStore,
} from './stores'

export interface ScanProgress {
	running: boolean
	checked: number
	total: number
	blocked: number
	failed: number
}

const ScanDelayMs = 500
const EstimatedMsPerUser = 600

const listeners = new Set<() => void>()
let progress: ScanProgress | undefined
let controller: AbortController | undefined

export function collectScanTargets() {
	const userStore = getUserStore()
	const userIds = new Set<string>()

	for (const channel of getChannelStore().getSortedPrivateChannels())
		for (const userId of channel.recipients ?? []) userIds.add(userId)

	for (const userId of Object.keys(userStore.getUsers())) userIds.add(userId)

	const memberStore = getGuildMemberStore()
	for (const guildId of Object.keys(getGuildStore().getGuilds()))
		for (const userId of memberStore.getMemberIds(guildId)) userIds.add(userId)

	userIds.delete(userStore.getCurrentUser().id)

	return [...userIds].filter(userId => !userStore.getUser(userId)?.bot)
}

export function formatScanDuration(userCount: number) {
	const minutes = Math.max(
		1,
		Math.round((userCount * EstimatedMsPerUser) / 60_000),
	)
	if (minutes < 2) return '1 minute'
	if (minutes < 90) return `${minutes} minutes`

	return `${Math.round(minutes / 6) / 10} hours`
}

export function subscribeScan(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export const getScanProgress = () => progress

function publish(next: ScanProgress) {
	progress = next
	for (const listener of listeners) listener()
}

async function run(userIds: string[], signal: AbortSignal) {
	publish({
		running: true,
		checked: 0,
		total: userIds.length,
		blocked: 0,
		failed: 0,
	})

	for (const userId of userIds) {
		if (signal.aborted) return

		const wasFresh = isFresh(userId)
		const state = await ensureDetection(userId)

		const current = progress as ScanProgress
		publish({
			...current,
			checked: current.checked + 1,
			blocked: current.blocked + (state === 'blockedYou' ? 1 : 0),
			failed: current.failed + (state === 'unknown' ? 1 : 0),
		})

		if (!wasFresh) await sleep(ScanDelayMs)
	}

	recordScanFinished()
}

export function startScan(userIds: string[]) {
	if (controller) return

	const current = new AbortController()
	controller = current

	run(userIds, current.signal)
		.catch(reportError)
		.finally(() => {
			if (controller === current) controller = undefined
			if (progress) publish({ ...progress, running: false })
		})
}

export function stopScan() {
	controller?.abort()
}
