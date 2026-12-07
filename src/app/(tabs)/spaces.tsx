// Spaces: pick an area of life. Chat and Today then focus on it.
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WEB_TAB_INSET } from '@/lib/layout';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { SPACES } from '@/lib/spaces';
import { useSpace } from '@/lib/spaceContext';
import { useTheme } from '@/lib/theme';

export default function Spaces() {
  const { theme } = useTheme();
  const { space, setSpace } = useSpace();
  const { width } = useWindowDimensions();
  const cols = width >= 700 ? 3 : 2;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.text, fontSize: 32, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), marginBottom: 4 }}>Spaces</Text>
        <Text style={{ color: theme.muted, fontSize: 15, marginBottom: 20 }}>Pick one and Chat and Today focus on it.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {SPACES.map((s) => {
            const on = s.key === space;
            return (
              <Pressable
                key={s.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSpace(s.key);
                  router.navigate('/');
                }}
                style={({ pressed }) => ({
                  width: `${100 / cols - 3}%` as `${number}%`, flexGrow: 1, minHeight: 128,
                  backgroundColor: on ? theme.accentSoft : theme.surface,
                  borderRadius: 20, padding: 16, justifyContent: 'space-between',
                  borderWidth: on ? 2 : 1, borderColor: on ? theme.accent : theme.border,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
                  <Text style={{ color: theme.onAccent, fontSize: 18 }}>{s.icon}</Text>
                </View>
                <View>
                  <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{s.name}</Text>
                  <Text style={{ color: theme.muted, fontSize: 13, marginTop: 2 }}>{s.blurb}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
