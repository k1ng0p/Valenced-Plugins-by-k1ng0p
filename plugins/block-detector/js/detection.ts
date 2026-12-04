import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { trace } from './debug'
import { reportError } from './shared'

export type BlockState = 'unknown' | 'blockedYou' | 'clear'

interface DetectionRecord {
	state: BlockState
	checkedAt: number
}

interface QueuedTask {
	run(): void
	cancel(): void
}

interface HttpModule {
	HTTP: {
		get(options: {
			url: string
			query?: object
			oldFormErrors?: boolean
		}): Promise<{ body?: { user_profile?: unknown } }>
		del(options: { url: string; query?: object }): Promise<unknown>
	}
}

const TtlMs: Record<BlockState, number> = {
	unknown: 15_000,
	clear: 20_000,
	blockedYou: 60_000,
}
const MaxConcurrentRequests = 4

const cache = new Map<string, DetectionRecord>()
const inflight = new Map<string, Promise<BlockState>>()
const queue: QueuedTask[] = []
const changeListeners = new Set<(userId: string) => void>()

let http: HttpModule | undefined
let activeRequests = 0
let generation = 0

export function getHttp() {
	http ??= lookupModule(withProps('HTTP', 'post'))[0] as HttpModule | undefined
	if (!http) throw new Error('HTTP module not found')

	return http.HTTP
}

export function onBlockChange(listener: (userId: string) => void) {
	changeListeners.add(listener)
	return () => changeListeners.delete(listener)
}

export function getKnownState(userId: string) {
	return cache.get(userId)?.state
}

export function isFresh(userId: string) {
	const record = cache.get(userId)
	return !!record && Date.now() - record.checkedAt < TtlMs[record.state]
}

function dequeue() {
	while (activeRequests < MaxConcurrentRequests) {
		const next = queue.shift()
		if (!next) return

		activeRequests++
		next.run()
	}
}

function runQueued(task: () => Promise<BlockState>) {
	return new Promise<BlockState>((resolve, reject) => {
		queue.push({
			run: () =>
				task()
					.then(resolve, reject)
					.finally(() => {
						activeRequests--
						dequeue()
					}),
			cancel: () => resolve('unknown'),
		})
		dequeue()
	})
}

async function fetchState(userId: string): Promise<BlockState> {
	try {
		const { body } = await getHttp().get({
			url: `/users/${userId}/profile`,
			query: { with_mutual_guilds: false, with_mutual_friends_count: false },
			oldFormErrors: true,
		})

		return body?.user_profile == null ? 'blockedYou' : 'clear'
	} catch (error) {
		if ((error as { status?: number } | undefined)?.status !== 404)
			reportError(error)

		return 'unknown'
	}
}

function storeState(userId: string, state: BlockState) {
	const previous = cache.get(userId)?.state
	trace('detection', `${userId}:${state}`)
	const resolved = state === 'unknown' && previous ? previous : state
	cache.set(userId, { state: resolved, checkedAt: Date.now() })

	if ((previous === 'blockedYou') !== (resolved === 'blockedYou'))
		for (const listener of changeListeners) listener(userId)

	return resolved
}

export function ensureDetection(userId: string) {
	if (isFresh(userId))
		return Promise.resolve(getKnownState(userId) as BlockState)

	const pending = inflight.get(userId)
	if (pending) return pending

	const startedIn = generation
	const request = runQueued(() => fetchState(userId))
		.then(state => {
			if (startedIn !== generation) return 'unknown'

			return storeState(userId, state)
		})
		.finally(() => {
			if (inflight.get(userId) === request) inflight.delete(userId)
		})

	inflight.set(userId, request)
	return request
}

export async function detectBlockedUsers(userIds: string[]) {
	const uniqueIds = [...new Set(userIds)].filter(Boolean)
	const states = await Promise.all(uniqueIds.map(ensureDetection))

	return uniqueIds.filter((_, index) => states[index] === 'blockedYou')
}

export function resetDetection() {
	generation++
	for (const task of queue) task.cancel()
	queue.length = 0
	cache.clear()
	inflight.clear()
	changeListeners.clear()
}
