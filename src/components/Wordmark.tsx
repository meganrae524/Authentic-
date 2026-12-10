// The "Authentic" logo, drawn the same way as the app icon:
// spaced-out serif capitals in the accent color with a short rounded line underneath.
import { Platform, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

const SERIF = Platform.select({
  web: 'PlayfairDisplay_700Bold, "Playfair Display", Didot, "Bodoni 72", Georgia, serif',
  default: 'PlayfairDisplay_700Bold',
});

export function Wordmark({ size = 26, center = false }: { size?: number; center?: boolean }) {
  const { theme } = useTheme();
  const letters = size * 0.72;
  return (
    <View style={{ alignItems: 'center', alignSelf: center ? 'center' : 'flex-start' }}>
      <Text
        accessibilityRole="header"
        accessibilityLabel="Authentic"
        style={{
          color: theme.accent,
          fontFamily: SERIF,
          fontSize: letters,
          lineHeight: letters * 1.2,
          letterSpacing: letters * 0.16,
          // letterSpacing adds space after the last letter too; this keeps it visually centered.
          marginRight: -letters * 0.16,
          // A soft glow so the gold reads like it's lit.
          textShadowColor: theme.accentSoft,
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: letters * 0.35,
        }}>
        AUTHENTIC
      </Text>
      <View
        style={{
          marginTop: letters * 0.28,
          width: letters * 2.9,
          height: Math.max(2, letters * 0.1),
          borderRadius: 999,
          backgroundColor: theme.logoLine,
        }}
      />
    </View>
  );
}
