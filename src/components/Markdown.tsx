// Small markdown renderer for answers: headings, bullets, numbered lists, **bold**, `code`, links.
import { Linking, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

function Inline({ text, color }: { text: string; color: string }) {
  const { theme } = useTheme();
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).filter(Boolean);
  return (
    <Text style={{ color }}>
      {parts.map((p, i) => {
        if (p.startsWith('**')) return <Text key={i} style={{ fontWeight: '600' }}>{p.slice(2, -2)}</Text>;
        if (p.startsWith('`'))
          return <Text key={i} style={{ fontFamily: 'Menlo', backgroundColor: theme.raised }}>{p.slice(1, -1)}</Text>;
        const link = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link)
          return (
            <Text key={i} style={{ color: theme.accent, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(link[2])}>
              {link[1]}
            </Text>
          );
        return p;
      })}
    </Text>
  );
}

export function Markdown({ text }: { text: string }) {
  const { theme } = useTheme();
  const lines = text.split('\n');
  return (
    <View style={{ gap: 6 }}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const h = line.match(/^(#{1,3})\s+(.*)/);
        if (h)
          return (
            <Text key={i} style={{ color: theme.text, fontSize: h[1].length === 1 ? 20 : 17, fontWeight: '600', marginTop: 6 }}>
              {h[2]}
            </Text>
          );
        const bullet = line.match(/^\s*[-*•]\s+(.*)/);
        const num = line.match(/^\s*(\d+)[.)]\s+(.*)/);
        if (bullet || num)
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
              <Text style={{ color: theme.muted, fontSize: 16, lineHeight: 24 }}>{bullet ? '•' : `${num![1]}.`}</Text>
              <Text style={{ flex: 1, fontSize: 16, lineHeight: 24 }}>
                <Inline text={bullet ? bullet[1] : num![2]} color={theme.soft} />
              </Text>
            </View>
          );
        return (
          <Text key={i} style={{ fontSize: 16, lineHeight: 24 }}>
            <Inline text={line} color={theme.soft} />
          </Text>
        );
      })}
    </View>
  );
}
