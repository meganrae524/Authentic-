// One message. Yours: accent bubble on the right (with any photos/files you attached).
// Authentic's: open text on the left (like Claude), streaming in as it's written,
// with a small label and tappable sources underneath.
import { useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { knowledgeLabel, type AuthenticReply } from '@/lib/ask';
import { useTheme } from '@/lib/theme';
import { Markdown } from './Markdown';
import { Aura } from './Aura';

export type MessageFile = { name: string; type: string; uri?: string };

export type Message =
  | { id: string; role: 'user'; content: string; files?: MessageFile[] }
  | { id: string; role: 'assistant'; content: string; reply?: AuthenticReply; error?: boolean; streaming?: boolean; status?: string; depth?: number };

export function MessageView({ m }: { m: Message }) {
  const { theme } = useTheme();

  if (m.role === 'user') {
    return (
      <View style={{ alignItems: 'flex-end', marginVertical: 8, gap: 6 }}>
        {m.files?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end', maxWidth: '85%' }}>
            {m.files.map((f, i) => f.type.startsWith('image/') && f.uri ? (
              <Image key={i} source={{ uri: f.uri }} style={{ width: 120, height: 120, borderRadius: 14 }} />
            ) : (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: theme.surface, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: theme.border }}>
                <Text style={{ fontSize: 16 }}>📄</Text>
                <Text numberOfLines={1} style={{ color: theme.text, fontSize: 13, maxWidth: 160 }}>{f.name}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {m.content ? (
          <View
            style={{
              backgroundColor: theme.accent, borderRadius: 20, borderBottomRightRadius: 6,
              paddingHorizontal: 14, paddingVertical: 10, maxWidth: '85%',
              borderWidth: 1, borderColor: theme.accentRing,
            }}
          >
            <Text selectable style={{ color: theme.onAccent, fontSize: 16, lineHeight: 22 }}>{m.content}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  const r = m.reply;
  return (
    <View style={{ marginVertical: 10, paddingRight: 8 }}>
      {m.error ? (
        <Text style={{ color: '#F0A3A3', fontSize: 15 }}>{m.content}</Text>
      ) : m.content ? (
        <Markdown text={m.content + (m.streaming ? ' ▍' : '')} />
      ) : (
        // While it thinks: a living glow that pulses harder the deeper it's going.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10 }}>
          <Aura size={48} level={m.depth ?? 0} active={!!m.streaming} />
          <Text style={{ color: theme.soft, fontSize: 15 }}>{m.status || 'Thinking…'}</Text>
        </View>
      )}
      {m.streaming && m.content && m.status && m.status !== 'Thinking…' ? (
        <Text style={{ color: theme.muted, fontSize: 12, marginTop: 6 }}>{m.status}</Text>
      ) : null}
      {r && !m.streaming && (
        <View style={{ marginTop: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <CopyButton text={m.content} />
            <Text style={{ color: theme.muted, fontSize: 12, flex: 1 }}>{knowledgeLabel(r)}</Text>
          </View>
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

function CopyButton({ text }: { text: string }) {
  const { theme } = useTheme();
  const [done, setDone] = useState(false);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel="Copy answer" hitSlop={8}
      onPress={() => Clipboard.setStringAsync(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
      style={({ pressed }) => ({ paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: theme.border, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: done ? theme.accent : theme.muted, fontSize: 12, fontWeight: '600' }}>{done ? 'Copied' : 'Copy'}</Text>
    </Pressable>
  );
}
