// One message. Yours: accent bubble on the right. Authentic's: open text on the left (like Claude),
// with a small label and tappable sources underneath.
import { Linking, Pressable, Text, View } from 'react-native';
import { knowledgeLabel, type AuthenticReply } from '@/lib/ask';
import { useTheme } from '@/lib/theme';
import { Markdown } from './Markdown';

export type Message =
  | { id: string; role: 'user'; content: string }
  | { id: string; role: 'assistant'; content: string; reply?: AuthenticReply; error?: boolean };

export function MessageView({ m }: { m: Message }) {
  const { theme } = useTheme();

  if (m.role === 'user') {
    return (
      <View style={{ alignItems: 'flex-end', marginVertical: 8 }}>
        <View
          style={{
            backgroundColor: theme.accent, borderRadius: 20, borderBottomRightRadius: 6,
            paddingHorizontal: 14, paddingVertical: 10, maxWidth: '85%',
            borderWidth: 1, borderColor: theme.accentRing,
          }}
        >
          <Text style={{ color: theme.onAccent, fontSize: 16, lineHeight: 22 }}>{m.content}</Text>
        </View>
      </View>
    );
  }

  const r = m.reply;
  return (
    <View style={{ marginVertical: 10, paddingRight: 8 }}>
      {m.error ? (
        <Text style={{ color: '#F0A3A3', fontSize: 15 }}>{m.content}</Text>
      ) : (
        <Markdown text={m.content} />
      )}
      {r && (
        <View style={{ marginTop: 10, gap: 6 }}>
          <Text style={{ color: theme.muted, fontSize: 12 }}>{knowledgeLabel(r)}</Text>
          {r.sources.filter((s) => s.cited).slice(0, 4).map((s) => (
            <Pressable key={s.url} onPress={() => Linking.openURL(s.url)}>
              <Text numberOfLines={1} style={{ color: theme.accent, fontSize: 13, textDecorationLine: 'underline' }}>
                {s.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
