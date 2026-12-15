import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useSyncExternalStore } from 'react'
import { Image, Linking, ScrollView } from 'react-native'
import { getAvatarUrl } from './avatar'
import { clearBlockedUsers } from './blocklist'
import { ProgressBar } from './ProgressBar'
import {
	collectScanTargets,
	formatScanDuration,
	getScanProgress,
	startScan,
	stopScan,
	subscribeScan,
} from './scan'
import { DefaultSettings, reportError } from './shared'
import { getUserStore } from './stores'
import { confirmScan } from './warnings'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { ScanProgress } from './scan'
import type { Settings } from './shared'

const { TableRow, TableRowGroup } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

async function requestScan() {
	try {
		const userIds = collectScanTargets()
		const confirmed = await confirmScan(
			userIds.length,
			formatScanDuration(userIds.length),
		)

		if (confirmed) startScan(userIds)
	} catch (error) {
		reportError(error)
	}
}

function describeScan(progress: ScanProgress | undefined, lastScan?: number) {
	if (progress?.running)
		return `Checked ${progress.checked} of ${progress.total}. Found ${progress.blocked}.`

	if (progress)
		return `Last scan checked ${progress.checked} of ${progress.total}. Found ${progress.blocked}.`

	if (lastScan) return `Last scan: ${new Date(lastScan).toLocaleString()}`
	return 'Check everyone from your servers and DMs.'
}

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: Props) {
	const settings = { ...DefaultSettings, ...storage.use() }
	const progress = useSyncExternalStore(subscribeScan, getScanProgress)

	return (
		<ScrollView
			style={{ flex: 1 }}
			contentContainerStyle={{ paddingBottom: 24 }}
		>
			<Page>
				<TableRowGroup title="Scan">
					{progress?.running ? (
						<TableRow
							label="Stop scan"
							subLabel={describeScan(progress)}
							onPress={stopScan}
						/>
					) : (
						<TableRow
							label="Scan servers for blocks"
							subLabel={describeScan(progress, settings.lastScan)}
							onPress={requestScan}
						/>
					)}
					{progress?.running && (
						<TableRow
							label={
								<ProgressBar
									fraction={progress.checked / Math.max(progress.total, 1)}
								/>
							}
							subLabel={`${Math.round((progress.checked / Math.max(progress.total, 1)) * 100)}%`}
						/>
					)}
				</TableRowGroup>
				<TableRowGroup title={`Blocked you (${settings.blockedBy.length})`}>
					{settings.blockedBy.length ? (
						settings.blockedBy.map(({ id, name, avatar }) => (
							<TableRow
								key={id}
								label={name}
								subLabel={id}
								icon={
									<Image
										source={{
											uri: getAvatarUrl(
												id,
												avatar ?? getUserStore().getUser(id)?.avatar,
											),
										}}
										style={{ width: 32, height: 32, borderRadius: 16 }}
									/>
								}
								arrow
								onPress={() =>
									Linking.openURL(`https://discord.com/users/${id}`).catch(
										reportError,
									)
								}
							/>
						))
					) : (
						<TableRow label="Nobody found yet" />
					)}
					{settings.blockedBy.length > 0 && (
						<TableRow label="Clear list" onPress={clearBlockedUsers} />
					)}
				</TableRowGroup>
			</Page>
		</ScrollView>
	)
}
