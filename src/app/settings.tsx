// Settings: theme choice (3 options), sign out.
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { supabase } from '@/lib/supabase';
import { buildTheme, THEME_CHOICES, useTheme } from '@/lib/theme';

export default function Settings() {
  const { theme, setTheme } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 }}>
        <Text style={{ color: theme.text, fontSize: 20, fontWeight: '600' }}>Settings</Text>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Text style={{ color: theme.muted, fontSize: 13, marginLeft: 4 }}>Theme</Text>
        {THEME_CHOICES.map((c) => {
          const t = buildTheme(c.id);
          const on = c.id === theme.id;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => { Haptics.selectionAsync().catch(() => {}); setTheme(c.id); }}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 16,
                backgroundColor: theme.surface, borderWidth: on ? 2 : 1, borderColor: on ? theme.accent : theme.border,
              }}
            >
              <View style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.accent, borderWidth: 1, borderColor: t.accentRing }} />
              </View>
              <Text style={{ flex: 1, color: theme.text, fontSize: 16 }}>{c.label}</Text>
              {on && <Text style={{ color: theme.accent, fontSize: 18, fontWeight: '700' }}>✓</Text>}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => supabase.auth.signOut()}
          style={{ marginTop: 24, padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}
        >
          <Text style={{ color: theme.soft, fontSize: 16 }}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
