// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Settings → Your plan: current plan, allowance used this month, and upgrade buttons.
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { canManage, canUpgrade, loadPlan, manage, PLAN_INFO, sellingPlans, upgrade, type Tier } from '@/lib/plan';
import type { Theme } from '@/lib/theme';

const ALLOWANCE_USD: Record<Tier, number> = { free: 1.5, go: 3.5, plus: 10, max: 55, owner: Infinity };

export function PlanCard({ theme }: { theme: Theme }) {
  const [tier, setTier] = useState<Tier>('free');
  const [spent, setSpent] = useState(0);

  useFocusEffect(useCallback(() => {
    loadPlan().then((p) => { setTier(p.tier); setSpent(p.spentUsd); }).catch(() => {});
  }, []));

  const info = PLAN_INFO[tier];
  const cap = ALLOWANCE_USD[tier];
  const pct = Number.isFinite(cap) ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
  const offers = (['go', 'plus', 'max'] as const).filter((t) => canUpgrade(t) && rank(t) > rank(tier));

  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
      <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{info.name}</Text>
      <Text style={{ color: theme.soft, fontSize: 14 }}>{info.perks}</Text>

      {sellingPlans && Number.isFinite(cap) && (
        <View style={{ gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.raised, overflow: 'hidden' }}>
            <View style={{ width: `${pct}%`, height: 6, backgroundColor: theme.accent }} />
          </View>
          <Text style={{ color: theme.muted, fontSize: 12 }}>{`${pct}% of this month's answers used · resets on the 1st`}</Text>
        </View>
      )}

      {offers.map((t) => (
        <Pressable key={t} accessibilityRole="button"
          onPress={() => { Haptics.selectionAsync().catch(() => {}); upgrade(t); }}
          style={({ pressed }) => ({ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: pressed ? theme.raised : theme.accent })}>
          <Text style={{ color: theme.bg, fontSize: 16, fontWeight: '700' }}>Get {PLAN_INFO[t].name} · {PLAN_INFO[t].price}</Text>
          <Text style={{ color: theme.bg, fontSize: 12, opacity: 0.85, marginTop: 2 }}>{PLAN_INFO[t].perks}</Text>
        </Pressable>
      ))}

      {tier === 'owner' && (
        <Pressable accessibilityRole="button" onPress={() => { router.back(); router.push('/leads'); }}
          style={({ pressed }) => ({ padding: 14, borderRadius: 14, alignItems: 'center', backgroundColor: pressed ? theme.raised : theme.accent })}>
          <Text style={{ color: theme.bg, fontSize: 16, fontWeight: '700' }}>Lead agents</Text>
          <Text style={{ color: theme.bg, fontSize: 12, opacity: 0.85, marginTop: 2 }}>Find businesses · write emails · track replies</Text>
        </Pressable>
      )}

      {(tier === 'go' || tier === 'plus' || tier === 'max') && canManage() && (
        <Pressable accessibilityRole="button" onPress={manage} style={{ padding: 10, alignItems: 'center' }}>
          <Text style={{ color: theme.soft, fontSize: 14 }}>Manage or cancel subscription</Text>
        </Pressable>
      )}
    </View>
  );
}

const rank = (t: Tier) => ({ free: 0, go: 1, plus: 2, max: 3, owner: 4 })[t];
