// The "Authentic" wordmark: big, bold, with the accent spark so it stands out on every screen.
import { Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { SANS } from '@/lib/type';

export function Wordmark({ size = 26, center = false }: { size?: number; center?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.22, alignSelf: center ? 'center' : 'flex-start' }}>
      <Text style={{ color: theme.accent, fontSize: size * 0.8, lineHeight: size * 1.1, fontWeight: '700' }}>✦</Text>
      <Text
        accessibilityRole="header"
        style={{ color: theme.text, fontFamily: SANS, fontSize: size, lineHeight: size * 1.15, fontWeight: '800', letterSpacing: -size * 0.04 }}>
        Authentic
      </Text>
    </View>
  );
}
