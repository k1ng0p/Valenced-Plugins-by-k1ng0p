import { createFilterGenerator } from '@valenced/modules/finders/filters'
import type {
	Filter,
	FilterGenerator,
	FilterScopes,
} from '@valenced/modules/finders/filters'

type WithExactName = FilterGenerator<
	(name: string) => Filter<{
		Result: any
		Scopes: [typeof FilterScopes.Initialized]
	}>
>

interface PatchTarget {
	parent: any
	key: string
}

const getName = (mod: any): string | undefined =>
	mod?.name ||
	mod?.default?.name ||
	mod?.type?.name ||
	mod?.default?.type?.name ||
	mod?.render?.name ||
	mod?.default?.render?.name

export const withExactName = createFilterGenerator(
	([name]: [string], _id, exports) => getName(exports) === name,
	([name]) => `withExactName(${name})`,
) as WithExactName

export function patchTarget(mod: any): PatchTarget | undefined {
	if (typeof mod?.default === 'function') return { parent: mod, key: 'default' }
	if (typeof mod?.default?.type === 'function')
		return { parent: mod.default, key: 'type' }
	if (typeof mod?.default?.render === 'function')
		return { parent: mod.default, key: 'render' }
	if (typeof mod?.type === 'function') return { parent: mod, key: 'type' }
	if (typeof mod?.render === 'function') return { parent: mod, key: 'render' }
}
