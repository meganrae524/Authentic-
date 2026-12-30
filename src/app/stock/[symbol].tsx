// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// One stock: price, chart, what you own, and deep long-term analysis through Chat.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/lib/theme';
import { changeColor, LineChart } from '@/components/LineChart';
import {
  addToWatchlist, cleanSymbol, getHistory, listHoldings, listWatchlist, money, pct, removeFromWatchlist,
  type History, type Holding, type Range,
} from '@/lib/invest';

const RANGES: Range[] = ['1mo', '6mo', '1y', '5y'];
const LABEL: Record<Range, string> = { '1mo': '1M', '6mo': '6M', '1y': '1Y', '5y': '5Y' };

export default function Stock() {
  const { theme } = useTheme();
  const { symbol: raw } = useLocalSearchParams<{ symbol: string }>();
  const symbol = cleanSymbol(String(raw ?? ''));
  const [range, setRange] = useState<Range>('1y');
  // Results are tagged with the symbol + range they belong to, so a new choice shows loading
  // until its own data arrives (no state reset needed).
  const [data, setData] = useState<{ key: string; hist?: History; error?: string } | null>(null);
  const key = `${symbol}|${range}`;
  const hist = data?.key === key ? data.hist ?? null : null;
  const error = data?.key === key ? data.error ?? null : null;
  const [owned, setOwned] = useState<Holding[]>([]);
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    let live = true;
    const k = `${symbol}|${range}`;
    getHistory(symbol, range)
      .then((h) => { if (live) setData({ key: k, hist: h }); })
      .catch((e) => { if (live) setData({ key: k, error: String(e?.message ?? e) }); });
    return () => { live = false; };
  }, [symbol, range]);

  const loadMine = useCallback(async () => {
    const [h, w] = await Promise.all([listHoldings(), listWatchlist()]);
    setOwned(h.filter((x) => x.symbol === symbol));
    setWatching(w.includes(symbol));
  }, [symbol]);
  useFocusEffect(useCallback(() => { loadMine().catch(() => {}); }, [loadMine]));

  const first = hist?.points[0]?.c;
  const rangeChange = hist && first ? ((hist.price - first) / first) * 100 : undefined;
  const dayPct = hist && hist.prevClose ? ((hist.price - hist.prevClose) / hist.prevClose) * 100 : undefined;
  const shares = owned.reduce((s, h) => s + h.shares, 0);

  const ask = (q: string) => router.push({ pathname: '/', params: { q } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/invest'))} hitSlop={10}>
          <Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>‹ Back</Text>
        </Pressable>
        <Pressable
          onPress={async () => { if (watching) await removeFromWatchlist(symbol); else await addToWatchlist(symbol); loadMine(); }}
          hitSlop={10}
        >
          <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '600' }}>{watching ? 'Watching ✓' : '+ Watch'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <View>
          <Text style={{ color: theme.muted, fontSize: 14 }}>{hist?.name ?? symbol}</Text>
          <Text style={{ color: theme.text, fontSize: 32, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) }}>{symbol}</Text>
          <Text style={{ color: theme.text, fontSize: 34, fontWeight: '600', marginTop: 4 }}>{money(hist?.price)}</Text>
          <Text style={{ color: changeColor(dayPct), fontSize: 15 }}>{`${pct(dayPct)} today`}</Text>
        </View>

        <View style={{ backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 12 }}>
          {error ? (
            <Text style={{ color: '#F0A3A3', padding: 20 }}>{`Couldn't load ${symbol}. ${error}`}</Text>
          ) : hist ? (
            <LineChart points={hist.points} />
          ) : (
            <View style={{ height: 200, justifyContent: 'center' }}><ActivityIndicator color={theme.accent} /></View>
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {RANGES.map((r) => (
                <Pressable key={r} onPress={() => setRange(r)} accessibilityRole="radio" accessibilityState={{ checked: r === range }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: r === range ? theme.accent : 'transparent', borderWidth: r === range ? 1 : 0, borderColor: theme.accentRing }}>
                  <Text style={{ color: r === range ? theme.onAccent : theme.soft, fontWeight: '600', fontSize: 13 }}>{LABEL[r]}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: changeColor(rangeChange), fontSize: 13 }}>{pct(rangeChange)}</Text>
          </View>
        </View>

        {shares > 0 && hist ? (
          <View style={{ backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16 }}>
            <Text style={{ color: theme.muted, fontSize: 13 }}>You own</Text>
            <Text style={{ color: theme.text, fontSize: 18, marginTop: 4 }}>{`${shares} shares · ${money(shares * hist.price)}`}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => ask(`Give me a deep, long-term analysis of ${symbol}: what the business does and how it makes money, growth, valuation versus its history and peers, balance sheet, moat, the bull and bear case, key risks, and whether and how it fits my goals and current holdings. Use current prices, earnings and news.`)}
          style={{ backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}
        >
          <Text style={{ color: theme.onAccent, fontWeight: '600', fontSize: 16 }}>Deep long-term analysis</Text>
        </Pressable>
        <Pressable
          onPress={() => ask(`Should I buy, hold, add to, or trim ${symbol} given my long-term plan and what I already own? Explain the reasoning, how much would be a sensible position size, and what would change your view.`)}
          style={{ borderColor: theme.border, borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}
        >
          <Text style={{ color: theme.text, fontWeight: '600', fontSize: 16 }}>Is it right for me?</Text>
        </Pressable>

        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
          Prices may be delayed. Research and education, not financial advice. Authentic cannot place trades.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
