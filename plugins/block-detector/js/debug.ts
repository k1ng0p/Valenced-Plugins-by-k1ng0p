const DEBUG: boolean = false

interface Trace {
	counts: Record<string, number>
	last: Record<string, string>
}

export function trace(key: string, detail = '') {
	if (!DEBUG) return

	const store = ((globalThis as { __blockDetector?: Trace }).__blockDetector ??=
		{
			counts: {},
			last: {},
		})
	store.counts[key] = (store.counts[key] ?? 0) + 1
	store.last[key] = detail
}
