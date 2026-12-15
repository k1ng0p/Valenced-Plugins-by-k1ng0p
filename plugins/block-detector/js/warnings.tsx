import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

const { AlertActionButton, AlertModal, Button, Text } = Design

const ScanAlertKey = 'k1ngop.block-detector.scan'
const RiskTimerSeconds = 8

type WarningVariant = 'voiceJoin' | 'voiceLeave' | 'group'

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

interface ConfirmAlertProps {
	title: string
	content: string
	confirm: { text: string; variant: 'primary' | 'destructive' }
	cancel: string
	onClose: (confirmed: boolean) => void
}

function ConfirmAlert({
	title,
	content,
	confirm,
	cancel,
	onClose,
}: ConfirmAlertProps) {
	useEffect(() => () => onClose(false), [onClose])

	return (
		<AlertModal
			title={title}
			content={content}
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

function ScanRiskAlert({
	people,
	duration,
	onClose,
}: {
	people: number
	duration: string
	onClose: (confirmed: boolean) => void
}) {
	const [remaining, setRemaining] = useState(RiskTimerSeconds)

	useEffect(() => {
		const timer = setInterval(
			() => setRemaining(value => Math.max(0, value - 1)),
			1000,
		)
		return () => clearInterval(timer)
	}, [])

	useEffect(() => () => onClose(false), [onClose])

	const close = (confirmed: boolean) => {
		onClose(confirmed)
		AlertActionCreators.dismissAlert(ScanAlertKey)
	}

	return (
		<AlertModal
			title="Block scan: read before you start"
			content={
				<Text>
					{`This checks about ${people} people one at a time and can take a very long time (about ${duration}). Checking this many people is risky. Discord may limit or ban your account. Keep the app open until it finishes. You use this at your own risk.`}
				</Text>
			}
			actions={
				<View style={{ gap: 8 }}>
					<Button
						text={
							remaining > 0
								? `I accept the risk (${remaining}s)`
								: 'I accept the risk'
						}
						variant="destructive"
						disabled={remaining > 0}
						onPress={() => close(true)}
					/>
					<Button
						text="Cancel"
						variant="secondary"
						onPress={() => close(false)}
					/>
				</View>
			}
		/>
	)
}

function confirmAlert(key: string, props: Omit<ConfirmAlertProps, 'onClose'>) {
	return new Promise<boolean>(resolve =>
		AlertActionCreators.openAlert(
			`k1ngop.block-detector.${key}`,
			<ConfirmAlert {...props} onClose={resolve} />,
		),
	)
}

export function confirmBlockedWarning(
	variant: WarningVariant,
	names: string[],
) {
	const warning = Warnings[variant]
	const verb = names.length === 1 ? 'has' : 'have'

	return confirmAlert(variant, {
		title: warning.title,
		content: `${joinNames(names)} ${verb} blocked you. ${warning.content}`,
		confirm: warning.confirm,
		cancel: warning.cancel,
	})
}

export function confirmScan(people: number, duration: string) {
	return new Promise<boolean>(resolve =>
		AlertActionCreators.openAlert(
			ScanAlertKey,
			<ScanRiskAlert people={people} duration={duration} onClose={resolve} />,
			undefined,
			{ dismissable: false },
		),
	)
}
