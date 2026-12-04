import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { useEffect } from 'react'

const { AlertActionButton, AlertModal } = Design

export type WarningVariant = 'voiceJoin' | 'voiceLeave' | 'group'

interface Warning {
	title: string
	content: string
	confirm: { text: string; variant: 'primary' | 'destructive' }
	cancel: string
}

const Warnings: Record<WarningVariant, Warning> = {
	voiceJoin: {
		title: 'Join voice?',
		content: 'You will be able to hear each other.',
		confirm: { text: 'Join', variant: 'primary' },
		cancel: "Don't join",
	},
	voiceLeave: {
		title: 'Leave voice?',
		content: 'You can both hear each other.',
		confirm: { text: 'Leave', variant: 'destructive' },
		cancel: 'Stay here',
	},
	group: {
		title: 'Leave group?',
		content: 'You can still see each other in this chat.',
		confirm: { text: 'Leave', variant: 'destructive' },
		cancel: 'Stay here',
	},
}

function joinNames(names: string[]) {
	if (names.length < 3) return names.join(' and ')
	return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}

function BlockedWarning({
	variant,
	names,
	onClose,
}: {
	variant: WarningVariant
	names: string[]
	onClose: (confirmed: boolean) => void
}) {
	const { title, content, confirm, cancel } = Warnings[variant]
	const verb = names.length === 1 ? 'has' : 'have'

	useEffect(() => () => onClose(false), [onClose])

	return (
		<AlertModal
			title={title}
			content={`${joinNames(names)} ${verb} blocked you. ${content}`}
			actions={
				<>
					<AlertActionButton
						variant={confirm.variant}
						text={confirm.text}
						onPress={() => onClose(true)}
					/>
					<AlertActionButton
						variant="secondary"
						text={cancel}
						onPress={() => onClose(false)}
					/>
				</>
			}
		/>
	)
}

export function confirmBlockedWarning(
	variant: WarningVariant,
	names: string[],
) {
	return new Promise<boolean>(resolve =>
		AlertActionCreators.openAlert(
			`k1ngop.block-detector.${variant}`,
			<BlockedWarning variant={variant} names={names} onClose={resolve} />,
		),
	)
}
