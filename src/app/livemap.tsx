// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Live world map (opened from Research). Earthquakes, fires and storms, flights and conflict news from free
// public feeds, drawn on one map. Tap a dot for details and the source link. Public data, things not people.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/lib/theme';
import { display } from '@/lib/type';
import { OSINT_ENABLED } from '@/lib/flags';
import { WORLD_PATH } from '@/lib/worldPath';
import { LAYERS, REGIONS, loadLayer, project, type LayerKey, type LayerResult, type MapPoint } from '@/lib/liveMap';

const REFRESH_MS = 120000;

export default function LiveMap() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [on, setOn] = useState<Record<LayerKey, boolean>>({ quakes: true, fires: true, flights: true, news: true });
  const [data, setData] = useState<Partial<Record<LayerKey, LayerResult>>>({});
  const [loading, setLoading] = useState<Record<LayerKey, boolean>>({ quakes: false, fires: false, flights: false, news: false });
  const [region, setRegion] = useState('world');
  const [picked, setPicked] = useState<MapPoint | null>(null);

  const refresh = useCallback((keys: LayerKey[]) => {
    for (const k of keys) {
      setLoading((l) => ({ ...l, [k]: true }));
      loadLayer(k).then((r) => {
        setData((d) => ({ ...d, [k]: r }));
        setLoading((l) => ({ ...l, [k]: false }));
      });
    }
  }, []);

  useEffect(() => {
    if (!OSINT_ENABLED) return;
    const keys = LAYERS.map((l) => l.key);
    const first = setTimeout(() => refresh(keys), 0);
    const t = setInterval(() => refresh(keys), REFRESH_MS);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [refresh]);

  const box = REGIONS.find((r) => r.key === region)!.box;
  // viewBox in world-path space: x = lon+180, y = 90-lat.
  const vx = box[0] + 180;
  const vy = 90 - box[3];
  const vw = box[2] - box[0];
  const vh = box[3] - box[1];
  const mapW = Math.min(width - 36, 900);
  const mapH = mapW * (vh / vw);
  const unit = vw / mapW; // world units per screen px, so dots keep a steady pixel size at any zoom

  const points = useMemo(() => {
    const all: MapPoint[] = [];
    // Flights first so the rarer, more important dots draw on top.
    for (const k of ['flights', 'news', 'fires', 'quakes'] as LayerKey[]) if (on[k]) all.push(...(data[k]?.points ?? []));
    return all.filter((p) => p.lon >= box[0] - 2 && p.lon <= box[2] + 2 && p.lat >= box[1] - 2 && p.lat <= box[3] + 2);
  }, [data, on, box]);

  const color = (k: LayerKey) => LAYERS.find((l) => l.key === k)!.color;

  if (!OSINT_ENABLED) {
    return (
      <Shell theme={theme}>
        <Text style={{ color: theme.soft, fontSize: 15 }}>{'The live map is coming to the iPhone app soon. It\'s on the web version now.'}</Text>
      </Shell>
    );
  }

  return (
    <Shell theme={theme}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {LAYERS.map((l) => (
          <Pressable key={l.key} onPress={() => { setOn((o) => ({ ...o, [l.key]: !o[l.key] })); setPicked(null); }} accessibilityRole="button"
            accessibilityState={{ selected: on[l.key] }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: on[l.key] ? theme.raised : theme.surface, borderWidth: 1, borderColor: on[l.key] ? l.color : theme.border }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: on[l.key] ? l.color : theme.muted }} />
            <Text style={{ color: on[l.key] ? theme.text : theme.muted, fontSize: 13, fontWeight: '600' }}>
              {l.label}{data[l.key] && !data[l.key]!.error ? ` ${data[l.key]!.points.length}` : ''}
            </Text>
            {loading[l.key] ? <ActivityIndicator size="small" color={l.color} /> : null}
          </Pressable>
        ))}
      </ScrollView>

      <View style={{ backgroundColor: theme.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', alignSelf: 'center', width: mapW + 2 }}>
        <Svg width={mapW} height={mapH} viewBox={`${vx} ${vy} ${vw} ${vh}`}>
          <Rect x={vx} y={vy} width={vw} height={vh} fill={theme.bg} onPress={() => setPicked(null)} />
          <Path d={WORLD_PATH} fill={theme.raised} stroke={theme.border} strokeWidth={0.2 * unit * 2} />
          {points.map((p) => {
            const [x, y] = project(p.lon, p.lat);
            const r = (p.layer === 'flights' ? 2 : 3 + (p.weight ?? 0) * 6) * unit;
            return (
              <Circle key={p.id} cx={x} cy={y} r={r} fill={color(p.layer)} fillOpacity={p.layer === 'flights' ? 0.75 : 0.6}
                stroke={picked?.id === p.id ? theme.text : color(p.layer)} strokeWidth={picked?.id === p.id ? 1.5 * unit : 0.8 * unit}
                onPress={() => setPicked(p)} />
            );
          })}
        </Svg>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {REGIONS.map((r) => (
          <Pressable key={r.key} onPress={() => { setRegion(r.key); setPicked(null); }} accessibilityRole="button"
            style={{ paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: region === r.key ? theme.accent : theme.raised }}>
            <Text style={{ color: region === r.key ? theme.onAccent : theme.text, fontSize: 13, fontWeight: '600' }}>{r.label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => refresh(LAYERS.map((l) => l.key))} accessibilityRole="button"
          style={{ paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: theme.raised }}>
          <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>Refresh</Text>
        </Pressable>
      </ScrollView>

      {picked ? (
        <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 6 }}>
          <Text style={{ color: color(picked.layer), fontSize: 12, fontWeight: '700' }}>{LAYERS.find((l) => l.key === picked.layer)!.label.toUpperCase()}</Text>
          <Text selectable style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>{picked.title}</Text>
          {picked.detail ? <Text selectable style={{ color: theme.soft, fontSize: 14, lineHeight: 20 }}>{picked.detail}</Text> : null}
          <Text style={{ color: theme.muted, fontSize: 12 }}>{picked.lat.toFixed(2)}, {picked.lon.toFixed(2)}</Text>
          {picked.href ? <Text onPress={() => Linking.openURL(picked.href!)} style={{ color: theme.accent, fontSize: 14 }}>Open source ↗</Text> : null}
        </View>
      ) : null}

      <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 6 }}>
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>Sources</Text>
        {LAYERS.map((l) => (
          <View key={l.key} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text onPress={() => Linking.openURL(l.sourceHref)} style={{ color: theme.accent, fontSize: 14 }}>{l.source} ↗</Text>
            <Text style={{ color: data[l.key]?.error ? theme.soft : theme.muted, fontSize: 13, flexShrink: 1, textAlign: 'right' }}>
              {data[l.key]?.error ? `Couldn't load (${data[l.key]!.error})` : data[l.key]?.at ? `Updated ${new Date(data[l.key]!.at!).toLocaleTimeString()}` : 'Loading…'}
            </Text>
          </View>
        ))}
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
          Free public data, refreshed every 2 minutes. Flights are thinned so the map stays smooth. Traffic cameras aren&apos;t included: there is no single free worldwide camera feed.
        </Text>
      </View>
    </Shell>
  );
}

function Shell({ theme, children }: { theme: ReturnType<typeof useTheme>['theme']; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 80, gap: 14, maxWidth: 960, width: '100%', alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: theme.text, ...display(30) }}>Live map</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>Quakes · fires · flights · conflict news</Text>
          </View>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={{ color: theme.accent, fontSize: 16, fontWeight: '600' }}>Done</Text></Pressable>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
