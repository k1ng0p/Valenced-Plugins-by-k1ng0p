import { View } from 'react-native'
import { resolveColor } from './icon'

const Height = 6

export function ProgressBar({ fraction }: { fraction: number }) {
	const percent = Math.min(Math.max(fraction, 0), 1) * 100

	return (
		<View
			style={{
				height: Height,
				borderRadius: Height / 2,
				overflow: 'hidden',
				backgroundColor: resolveColor('BG_MOD_STRONG', '#4e5058'),
			}}
		>
			<View
				style={{
					width: `${percent}%`,
					height: '100%',
					backgroundColor: resolveColor('BG_BRAND', '#5865f2'),
				}}
			/>
		</View>
	)
}
