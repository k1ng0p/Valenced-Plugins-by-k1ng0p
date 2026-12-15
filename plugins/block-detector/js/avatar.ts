export function getAvatarUrl(userId: string, avatar?: string | null) {
	if (avatar)
		return `https://cdn.discordapp.com/avatars/${userId}/${avatar}.png?size=64`

	const defaultIndex = Number((BigInt(userId) >> 22n) % 6n)
	return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`
}
