// Invest tab: portfolio, long-term goals, holdings and watchlist, with live prices.
// Deep analysis goes through Chat, where Authentic researches with real sources.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { WEB_TAB_INSET } from '@/lib/layout';
import { useTheme, type Theme } from '@/lib/theme';
import { changeColor } from '@/components/LineChart';
import {
  addHolding, addToWatchlist, cleanSymbol, deleteHolding, getInvestProfile, getQuotes, listHoldings, listWatchlist,
  money, pct, removeFromWatchlist, RISK_LEVELS, saveInvestProfile,
  type Holding, type InvestProfile, type Quote,
} from '@/lib/invest';

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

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
      setTicker(''); setShares(''); setCost(''); setAccount(''); setFormMsg(null);
      load();
    } catch (e) {
      setFormMsg(e instanceof Error ? e.message : String(e));
    }
  };

  const askAbout = (q: string) => router.push({ pathname: '/', params: { q } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, paddingTop: WEB_TAB_INSET }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: 120, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={theme.accent} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.text, fontSize: 34, fontFamily: serif }}>Invest</Text>
          <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
            <Text style={{ color: theme.accent, fontSize: 22 }}>☰</Text>
          </Pressable>
        </View>

        {loading ? <ActivityIndicator color={theme.accent} style={{ marginTop: 30 }} /> : null}
        {error ? <Text style={{ color: '#F0A3A3' }}>{`Couldn't load prices. ${error}`}</Text> : null}

        {/* Portfolio */}
        <Card theme={theme}>
          <Text style={{ color: theme.muted, fontSize: 13 }}>Portfolio value</Text>
          <Text style={{ color: theme.text, fontSize: 36, fontWeight: '600', marginTop: 2 }}>{money(value)}</Text>
          <Text style={{ color: changeColor(dayChange), fontSize: 15, marginTop: 2 }}>
            {`${dayChange >= 0 ? '+' : ''}${money(dayChange)} (${pct(dayPct)}) today`}
          </Text>
          {holdings.length > 0 && costKnown ? (
            <Text style={{ color: changeColor(totalGain), fontSize: 14, marginTop: 2 }}>
              {`${totalGain >= 0 ? '+' : ''}${money(totalGain)} (${pct(cost0 ? (totalGain / cost0) * 100 : 0)}) all time`}
            </Text>
          ) : null}
          <Pressable
            onPress={() => askAbout('Give me an in-depth, long-term review of my portfolio: diversification, risk, what is missing, what to add or trim, and a plan for my monthly investing. Use current prices and news.')}
            style={{ marginTop: 14, backgroundColor: theme.accent, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}
          >
            <Text style={{ color: theme.onAccent, fontWeight: '600', fontSize: 15 }}>Review my portfolio</Text>
          </Pressable>
        </Card>

        {/* Long-term goals */}
        <Card theme={theme}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: theme.muted, fontSize: 13 }}>Your long-term plan</Text>
            <Pressable onPress={() => setEditingGoals(!editingGoals)} hitSlop={8}>
              <Text style={{ color: theme.accent, fontWeight: '600' }}>{editingGoals ? 'Close' : profile ? 'Edit' : 'Set up'}</Text>
            </Pressable>
          </View>
          {editingGoals ? (
            <GoalsForm theme={theme} initial={profile} onSaved={(p) => { setProfile(p); setEditingGoals(false); }} />
          ) : profile ? (
            <View style={{ marginTop: 8, gap: 4 }}>
              <Text style={{ color: theme.text, fontSize: 16 }}>{profile.goal || 'No goal set'}</Text>
              <Text style={{ color: theme.soft, fontSize: 14 }}>
                {[profile.horizon, profile.risk, profile.monthly ? `${money(profile.monthly, 0)}/month` : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ) : (
            <Text style={{ color: theme.soft, marginTop: 8, fontSize: 14 }}>
              Add your goal, timeline and risk level so Authentic can tailor its long-term guidance.
            </Text>
          )}
        </Card>

        {/* Holdings */}
        <Section theme={theme} title={`Holdings${holdings.length ? ` · ${holdings.length}` : ''}`}>
          {holdings.length === 0 ? (
            <Text style={{ color: theme.muted, fontSize: 14 }}>Add what you own below to track it here.</Text>
          ) : holdings.map((h) => {
            const q = quotes[h.symbol];
            return (
              <Row key={h.id} theme={theme} onPress={() => router.push(`/stock/${h.symbol}`)}
                left={h.symbol} sub={`${h.shares} sh${h.account ? ` · ${h.account}` : ''}`}
                right={money(q?.price != null ? q.price * h.shares : undefined)} rightSub={pct(q?.changePct)} rightColor={changeColor(q?.changePct)}
                onRemove={async () => { await deleteHolding(h.id); load(); }} />
            );
          })}
        </Section>

        {/* Watchlist */}
        <Section theme={theme} title="Watchlist">
          {watch.length === 0 ? (
            <Text style={{ color: theme.muted, fontSize: 14 }}>{"Watch tickers you're curious about."}</Text>
          ) : watch.map((s) => {
            const q = quotes[s];
            return (
              <Row key={s} theme={theme} onPress={() => router.push(`/stock/${s}`)}
                left={s} sub={q?.name ?? ''} right={money(q?.price)} rightSub={pct(q?.changePct)} rightColor={changeColor(q?.changePct)}
                onRemove={async () => { await removeFromWatchlist(s); load(); }} />
            );
          })}
        </Section>

        {/* Add */}
        <Card theme={theme}>
          <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 8 }}>Add a ticker</Text>
          <Field theme={theme} value={ticker} onChangeText={(t) => setTicker(t.toUpperCase())} placeholder="VOO" autoCapitalize="characters" />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Field theme={theme} value={shares} onChangeText={setShares} placeholder="Shares" keyboardType="decimal-pad" style={{ flex: 1 }} />
            <Field theme={theme} value={cost} onChangeText={setCost} placeholder="Price paid" keyboardType="decimal-pad" style={{ flex: 1 }} />
          </View>
          <Field theme={theme} value={account} onChangeText={setAccount} placeholder="Account (optional), like Roth IRA" style={{ marginTop: 8 }} />
          {formMsg ? <Text style={{ color: '#F0A3A3', marginTop: 8, fontSize: 13 }}>{formMsg}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Pressable onPress={() => add(true)} style={{ flex: 1, backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: theme.accentRing }}>
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Add holding</Text>
            </Pressable>
            <Pressable onPress={() => add(false)} style={{ flex: 1, borderColor: theme.border, borderWidth: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontWeight: '600' }}>Watch</Text>
            </Pressable>
          </View>
        </Card>

        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 17 }}>
          Prices may be delayed. Authentic gives research and education, not financial advice, and cannot place trades. For big decisions, check with a licensed advisor.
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

function Card({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  return <View style={{ backgroundColor: theme.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16 }}>{children}</View>;
}

function Section({ theme, title, children }: { theme: Theme; title: string; children: React.ReactNode }) {
  return (
    <Card theme={theme}>
      <Text style={{ color: theme.muted, fontSize: 13, marginBottom: 6 }}>{title}</Text>
      {children}
    </Card>
  );
}

function Row(props: { theme: Theme; left: string; sub: string; right: string; rightSub: string; rightColor?: string; onPress: () => void; onRemove: () => void }) {
  const { theme } = props;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.border }}>
      <Pressable onPress={props.onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button" accessibilityLabel={`${props.left}, ${props.right}`}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{props.left}</Text>
          {props.sub ? <Text numberOfLines={1} style={{ color: theme.muted, fontSize: 13 }}>{props.sub}</Text> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: theme.text, fontSize: 16 }}>{props.right}</Text>
          <Text style={{ color: props.rightColor ?? theme.muted, fontSize: 13 }}>{props.rightSub}</Text>
        </View>
      </Pressable>
      <Pressable onPress={props.onRemove} hitSlop={10} accessibilityLabel={`Remove ${props.left}`} style={{ paddingLeft: 14 }}>
        <Text style={{ color: theme.muted, fontSize: 18 }}>×</Text>
      </Pressable>
    </View>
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
