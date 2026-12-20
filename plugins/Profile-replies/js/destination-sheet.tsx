import { Design } from '@valenced/discord/design'
import { useState } from 'react'

export interface Entry {
	id: string
	name: string
}

interface DestinationSheetProps {
	guilds(): Entry[]
	groups(): Entry[]
	channels(guildId: string): Entry[]
	onPick(channelId?: string): void
}

type Step =
	| { list: 'root' }
	| { list: 'guilds' }
	| { list: 'groups' }
	| { list: 'channels'; guild: Entry }

interface Row {
	key: string
	label: string
	arrow?: boolean
	onPress?(): void
}

export default function DestinationSheet({
	guilds,
	groups,
	channels,
	onPick,
}: DestinationSheetProps) {
	const [step, setStep] = useState<Step>({ list: 'root' })
	const { ActionSheet, BottomSheetTitleHeader, TableRow, TableRowGroup } =
		Design

	const toRows = (entries: Entry[], onPress: (entry: Entry) => void): Row[] =>
		entries.map(entry => ({
			key: entry.id,
			label: entry.name,
			onPress: () => onPress(entry),
		}))

	let title = 'Send to'
	let rows: Row[] = []

	switch (step.list) {
		case 'root':
			rows = [
				{ key: 'dm', label: 'Direct message', onPress: () => onPick() },
				{
					key: 'guilds',
					label: 'Servers',
					arrow: true,
					onPress: () => setStep({ list: 'guilds' }),
				},
				{
					key: 'groups',
					label: 'Group DMs',
					arrow: true,
					onPress: () => setStep({ list: 'groups' }),
				},
			]
			break
		case 'guilds':
			title = 'Choose a server'
			rows = toRows(guilds(), guild => setStep({ list: 'channels', guild }))
			break
		case 'groups':
			title = 'Choose a group DM'
			rows = toRows(groups(), group => onPick(group.id))
			break
		case 'channels':
			title = `Choose a channel in ${step.guild.name}`
			rows = toRows(channels(step.guild.id), channel => onPick(channel.id))
			break
	}

	const goBack = () =>
		setStep(step.list === 'channels' ? { list: 'guilds' } : { list: 'root' })

	return (
		<ActionSheet header={<BottomSheetTitleHeader title={title} />}>
			<TableRowGroup>
				{step.list !== 'root' && <TableRow label="Back" onPress={goBack} />}
				{rows.length ? (
					rows.map(({ key, ...row }) => <TableRow key={key} {...row} />)
				) : (
					<TableRow label="Nothing to show" />
				)}
			</TableRowGroup>
		</ActionSheet>
	)
}
