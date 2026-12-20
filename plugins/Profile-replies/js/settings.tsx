import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from '.'

type SettingComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: Settings }>
>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingComponentProps) {
	const { TableRowGroup, TableSwitchRow } = Design
	const { bio, copy, everyone, pickDestination } = storage.use()!

	return (
		<Page>
			<TableRowGroup>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="ReactionIcon" />}
					label="React and reply to bios"
					subLabel="Tap a friend's bio on their profile to react or reply."
					value={bio ?? true}
					onValueChange={bio => storage.set({ bio })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="CopyIcon" />}
					label="Copy status and bio"
					subLabel="Add a Copy option to every user's status and bio menu."
					value={copy ?? true}
					onValueChange={copy => storage.set({ copy })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="GroupIcon" />}
					label="React and reply to everyone"
					subLabel="Remove the friends-only limit on statuses and bios."
					value={everyone ?? true}
					onValueChange={everyone => storage.set({ everyone })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="ArrowAngleRightUpIcon" />}
					label="Choose where to send"
					subLabel="Pick their DM, a server channel or a group DM. Off sends to their DM."
					value={pickDestination ?? true}
					onValueChange={pickDestination => storage.set({ pickDestination })}
				/>
			</TableRowGroup>
		</Page>
	)
}
