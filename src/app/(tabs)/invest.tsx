// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Invest tab: portfolio, long-term goals, holdings and watchlist, with live prices.
// Deep analysis goes through Chat, where Authentic researches with real sources.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { WEB_TAB_INSET } from '@/lib/layout';
import { useTheme, type Theme } from '@/lib/theme';
import { changeColor } from '@/components/LineChart';
import { AddLine, confirm, Label } from '@/components/Calm';
import { display } from '@/lib/type';
import {
  addHolding, addToWatchlist, cleanSymbol, deleteHolding, getInvestProfile, getQuotes, listHoldings, listWatchlist,
  money, pct, removeFromWatchlist, RISK_LEVELS, saveInvestProfile,
  type Holding, type InvestProfile, type Quote,
} from '@/lib/invest';


export default function Invest() {
  const { theme } = useTheme();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [watch, setWatch] = useState<string[]>([]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [profile, setProfile] = useState<InvestProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingGoals, setEditingGoals] = useState(false);

  // Add form
  const [ticker, setTicker] = useState('');
  const [shares, setShares] = useState('');
  const [cost, setCost] = useState('');
  const [account, setAccount] = useState('');
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [own, setOwn] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [h, w, p] = await Promise.all([listHoldings(), listWatchlist(), getInvestProfile()]);
      setHoldings(h); setWatch(w); setProfile(p);
      const symbols = [...new Set([...h.map((x) => x.symbol), ...w])];
      const q = await getQuotes(symbols);
      setQuotes(Object.fromEntries(q.map((x) => [x.symbol, x])));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Portfolio totals
  let value = 0, dayChange = 0, cost0 = 0, costKnown = true;
  for (const h of holdings) {
    const q = quotes[h.symbol];
    if (q?.price != null) {
      value += q.price * h.shares;
      dayChange += (q.change ?? 0) * h.shares;
    }
    if (h.cost_basis == null) costKnown = false; else cost0 += h.cost_basis * h.shares;
  }
  const dayPct = value - dayChange ? (dayChange / (value - dayChange)) * 100 : 0;
  const totalGain = value - cost0;

  const add = async (asHolding: boolean) => {
    const sym = cleanSymbol(ticker);
    if (!sym) return setFormMsg('Enter a ticker, like VOO or AAPL.');
    try {
      const [q] = await getQuotes([sym]);
      if (!q || q.error) return setFormMsg(`Couldn't find ${sym}. Check the ticker.`);
      if (asHolding) {
        const n = Number(shares);
        if (!(n > 0)) return setFormMsg('Enter how many shares you own.');
        const c = cost.trim() ? Number(cost) : null;
        if (c != null && !(c >= 0)) return setFormMsg('Price paid should be a number.');
        await addHolding({ symbol: sym, shares: n, cost_basis: c, account: account.trim() || null });
      } else {
        await addToWatchlist(sym);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTicker(''); setShares(''); setCost(''); setAccount(''); setFormMsg(null); setAdding(false);
      load();
    } catch (e) {
      setFormMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const askAbout = (q: string) => router.push({ pathname: '/', params: { q } });
  const held = new Set(holdings.map((h) => h.symbol));
  const watching = watch.filter((s) => !held.has(s));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 18, paddingBottom: 120, gap: 30, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header + portfolio */}
        <View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: theme.text, ...display(34) }}>Invest</Text>
            <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
              <Text style={{ color: theme.accent, fontSize: 22 }}>☰</Text>
            </Pressable>
          </View>

          {loading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} /> : null}
          {error ? <Text style={{ color: '#F0A3A3', marginTop: 10 }}>{`Couldn't load prices. ${error}`}</Text> : null}

          {holdings.length ? (
            <View style={{ marginTop: 18 }}>
              <Label>Portfolio</Label>
              <Text style={{ color: theme.text, ...display(42), marginTop: 2 }}>{money(value)}</Text>
              <Text style={{ fontSize: 15, marginTop: 4 }}>
                <Text style={{ color: changeColor(dayChange), fontWeight: '600' }}>{`${dayChange >= 0 ? '+' : ''}${money(dayChange)} (${pct(dayPct)})`}</Text>
                <Text style={{ color: theme.muted }}> today</Text>
                {costKnown ? (
                  <>
                    <Text style={{ color: theme.muted }}>{'   ·   '}</Text>
                    <Text style={{ color: changeColor(totalGain), fontWeight: '600' }}>{pct(cost0 ? (totalGain / cost0) * 100 : 0)}</Text>
                    <Text style={{ color: theme.muted }}> all time</Text>
                  </>
                ) : null}
              </Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => askAbout(holdings.length
              ? 'Give me an in-depth, long-term review of my portfolio: diversification, risk, what is missing, what to add or trim, and a plan for my monthly investing. Use current prices and news.'
              : 'Help me start investing for the long term. Ask me what you need to know first.')}
            style={({ pressed }) => ({ marginTop: 18, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: theme.accent, opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ color: theme.accent, fontSize: 13 }}>✦</Text>
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{holdings.length ? 'Ask Authentic about my portfolio' : 'Start investing with Authentic'}</Text>
          </Pressable>
        </View>

        {/* Plan */}
        <View>
          <Label right={editingGoals ? 'Close' : profile ? 'Edit' : 'Set up'} onRight={() => setEditingGoals(!editingGoals)}>Your plan</Label>
          {editingGoals ? (
            <GoalsForm theme={theme} initial={profile} onSaved={(p) => { setProfile(p); setEditingGoals(false); }} />
          ) : profile ? (
            <View style={{ paddingVertical: 6, gap: 3 }}>
              <Text style={{ color: theme.text, fontSize: 17 }}>{profile.goal || 'No goal set'}</Text>
              <Text style={{ color: theme.muted, fontSize: 14 }}>
                {[profile.horizon, profile.risk, profile.monthly ? `${money(profile.monthly, 0)}/month` : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ) : (
            <Text style={{ color: theme.soft, fontSize: 15, paddingVertical: 6 }}>Tell Authentic your goal, timeline and comfort with risk, and every answer about money fits you.</Text>
          )}
        </View>

        {/* Holdings */}
        {holdings.length ? (
          <View>
            <Label right={`${holdings.length}`}>You own</Label>
            {holdings.map((h, i) => {
              const q = quotes[h.symbol];
              return (
                <Row key={h.id} theme={theme} first={i === 0} onPress={() => router.push(`/stock/${h.symbol}`)}
                  left={h.symbol} sub={`${h.shares} shares${h.account ? ` · ${h.account}` : ''}`}
                  right={money(q?.price != null ? q.price * h.shares : undefined)} rightSub={pct(q?.changePct)} rightColor={changeColor(q?.changePct)}
                  onRemove={() => confirm(`Remove ${h.symbol} from what you own?`, 'Remove', async () => { await deleteHolding(h.id); load(); })} />
              );
            })}
          </View>
        ) : null}

        {/* Watching */}
        {watching.length ? (
          <View>
            <Label>Watching</Label>
            {watching.map((s, i) => {
              const q = quotes[s];
              return (
                <Row key={s} theme={theme} first={i === 0} onPress={() => router.push(`/stock/${s}`)}
                  left={s} sub={q?.name ?? ''} right={money(q?.price)} rightSub={pct(q?.changePct)} rightColor={changeColor(q?.changePct)}
                  onRemove={() => confirm(`Stop watching ${s}?`, 'Remove', async () => { await removeFromWatchlist(s); load(); })} />
              );
            })}
          </View>
        ) : null}

        {/* Add */}
        <View>
          {adding ? (
            <View style={{ gap: 12 }}>
              <Label right="Cancel" onRight={() => { setAdding(false); setFormMsg(null); }}>Add a ticker</Label>
              <Field theme={theme} value={ticker} onChangeText={(t) => setTicker(t.toUpperCase())} placeholder="Ticker, like VOO" autoCapitalize="characters" autoFocus />
              <View style={{ flexDirection: 'row', gap: 22 }}>
                {[{ k: true, l: 'I own it' }, { k: false, l: 'Just watch it' }].map((o) => (
                  <Pressable key={o.l} onPress={() => setOwn(o.k)} hitSlop={8} accessibilityRole="radio" accessibilityState={{ checked: own === o.k }}>
                    <Text style={{ color: own === o.k ? theme.accent : theme.muted, fontSize: 15, fontWeight: own === o.k ? '700' : '400' }}>{o.l}</Text>
                  </Pressable>
                ))}
              </View>
              {own ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Field theme={theme} value={shares} onChangeText={setShares} placeholder="Shares" keyboardType="decimal-pad" style={{ flex: 1, minWidth: 0 }} />
                    <Field theme={theme} value={cost} onChangeText={setCost} placeholder="Price paid" keyboardType="decimal-pad" style={{ flex: 1, minWidth: 0 }} />
                  </View>
                  <Field theme={theme} value={account} onChangeText={setAccount} placeholder="Account (optional), like Roth IRA" />
                </>
              ) : null}
              {formMsg ? <Text style={{ color: '#F0A3A3', fontSize: 13 }}>{formMsg}</Text> : null}
              <Pressable onPress={() => add(own)} style={({ pressed }) => ({ backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 13, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}>
                <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 15 }}>{own ? 'Add to what I own' : 'Start watching'}</Text>
              </Pressable>
            </View>
          ) : (
            <AddLine label="Add a ticker" onPress={() => setAdding(true)} />
          )}
        </View>

        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
          {"Tap a stock for details. Press and hold to remove it. Prices may be delayed. Authentic gives research and education, not financial advice, and can't place trades."}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function GoalsForm({ theme, initial, onSaved }: { theme: Theme; initial: InvestProfile | null; onSaved: (p: InvestProfile) => void }) {
  const [goal, setGoal] = useState(initial?.goal ?? '');
  const [horizon, setHorizon] = useState(initial?.horizon ?? '');
  const [risk, setRisk] = useState(initial?.risk ?? 'balanced');
  const [monthly, setMonthly] = useState(initial?.monthly ? String(initial.monthly) : '');
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    const m = monthly.trim() ? Number(monthly) : null;
    if (m != null && !(m >= 0)) return setMsg('Monthly amount should be a number.');
    const p = { goal: goal.trim() || null, horizon: horizon.trim() || null, risk, monthly: m };
    try { await saveInvestProfile(p); onSaved(p); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <View style={{ marginTop: 10, gap: 8 }}>
      <Field theme={theme} value={goal} onChangeText={setGoal} placeholder="Goal, like buy a home in 5 years" />
      <Field theme={theme} value={horizon} onChangeText={setHorizon} placeholder="Timeline, like 10+ years" />
      <Field theme={theme} value={monthly} onChangeText={setMonthly} placeholder="Can invest per month, like 500" keyboardType="decimal-pad" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {RISK_LEVELS.map((r) => (
          <Pressable key={r} onPress={() => setRisk(r)} accessibilityRole="radio" accessibilityState={{ checked: risk === r }}
            style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: risk === r ? theme.accent : theme.border, backgroundColor: risk === r ? theme.accentSoft : 'transparent' }}>
            <Text style={{ color: theme.text, fontSize: 13, textTransform: 'capitalize' }}>{r}</Text>
          </Pressable>
        ))}
      </View>
      {msg ? <Text style={{ color: '#F0A3A3', fontSize: 13 }}>{msg}</Text> : null}
      <Pressable onPress={save} style={{ backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 11, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
        <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Save plan</Text>
      </Pressable>
    </View>
  );
}

function Row(props: { theme: Theme; first?: boolean; left: string; sub: string; right: string; rightSub: string; rightColor?: string; onPress: () => void; onRemove: () => void }) {
  const { theme } = props;
  return (
    <Pressable onPress={props.onPress} onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); props.onRemove(); }}
      accessibilityRole="button" accessibilityLabel={`${props.left}, ${props.right}`} accessibilityHint="Press and hold to remove"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: props.first ? 0 : 1, borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700', letterSpacing: 0.3 }}>{props.left}</Text>
        {props.sub ? <Text numberOfLines={1} style={{ color: theme.muted, fontSize: 13, marginTop: 1 }}>{props.sub}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ color: theme.text, fontSize: 16 }}>{props.right}</Text>
        <Text style={{ color: props.rightColor ?? theme.muted, fontSize: 13, marginTop: 1 }}>{props.rightSub}</Text>
      </View>
    </Pressable>
  );
}

function Field(props: React.ComponentProps<typeof TextInput> & { theme: Theme }) {
  const { theme, style, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      selectionColor={theme.accent}
      {...rest}
      style={[{ backgroundColor: theme.bg, color: theme.text, borderRadius: 12, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 }, style]}
    />
  );
}
