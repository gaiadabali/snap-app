import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/theme/text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, type AlertItem, type AlertKind } from '@/api';
import { Icon, type IconName } from '@/components/Icon';
import { Body, Card, Divider, Screen, ScreenHeader, SectionHeader, Small } from '@/components/ui';
import { radius, space, type, usePalette } from '@/theme';

/**
 * The alert feed.
 *
 * Grouped by recency rather than kind, because these are events and "what
 * happened while I was away" is the question. Unread rows carry a dot and a
 * tinted ground; everything is marked read on the way out rather than per row,
 * since scrolling past something is reading it.
 */
const ICONS: Record<AlertKind, IconName> = {
  budget: 'target',
  review: 'search',
  credits: 'wallet',
  recurring: 'repeat',
  system: 'info',
  price: 'chart',
  duplicate: 'copy',
  unusual: 'search',
};

/**
 * The server sends web paths (`/app/documents/<id>`); the phone's routes differ.
 * Anything it does not recognise is not tappable rather than a dead end.
 */
export function mobileHref(href: string | null): string | null {
  if (!href) return null;
  const doc = /^\/app\/documents\/([^/?#]+)/.exec(href);
  if (doc) return `/document/${doc[1]}`;
  const known: Record<string, string> = { '/app/analytics': '/analytics', '/app/connections': '/connections' };
  return known[href] ?? null;
}

export default function AlertsScreen() {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [alerts, setAlerts] = useState<AlertItem[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void api()
        .listAlerts()
        .then((x) => live && setAlerts(x))
        .catch(() => live && setAlerts([]));

      // Marked read on the way OUT, so the unread styling survives the visit
      // that is reading it. Fire-and-forget: a failed mark is a cosmetic
      // problem next launch, not something worth blocking navigation on.
      return () => {
        live = false;
        void api().markAlertsRead().catch(() => {});
      };
    }, []),
  );

  const groups = groupByAge(alerts ?? []);

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space.gutter,
          paddingTop: insets.top + space.md,
          paddingBottom: space.xxl,
          gap: space.xl,
        }}
      >
        <ScreenHeader title="Notifications" onBack={() => router.back()} />

        {alerts !== null && alerts.length === 0 ? (
          <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
            <Icon name="bell" size={28} color={p.inkMuted} />
            <Body strong>Nothing to report</Body>
            <Small style={{ textAlign: 'center' }}>
              Price rises, subscriptions, repeat charges and unusual receipts will appear here.
            </Small>
          </Card>
        ) : null}

        {groups.map(([title, items]) => (
          <View key={title} style={{ gap: space.md }}>
            <SectionHeader title={title} />
            <Card padded={false}>
              {items.map((a, i) => {
                const unread = a.readAt === null;
                return (
                  <View key={a.id}>
                    {i === 0 ? null : <Divider style={{ marginLeft: space.lg + 40 + space.md }} />}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${unread ? 'Unread. ' : ''}${a.title}. ${a.body}`}
                    disabled={!mobileHref(a.href)}
                    onPress={() => {
                      const to = mobileHref(a.href);
                      if (to) router.push(to as never);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: space.md,
                      paddingHorizontal: space.lg,
                      paddingVertical: space.md,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: radius.md,
                        backgroundColor: unread ? p.accentSoft : p.surfaceAlt,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon
                        name={ICONS[a.kind]}
                        size={22}
                        color={unread ? p.accentText : p.inkMuted}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                        <Text style={[type.bodyStrong, { flex: 1, color: p.ink }]} numberOfLines={1}>
                          {a.title}
                        </Text>
                        {unread ? (
                          <View
                            style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.accent }}
                          />
                        ) : null}
                      </View>
                      <Small>{a.body}</Small>
                      <Small style={{ color: p.inkFaint }}>{ago(a.createdAt)}</Small>
                    </View>
                    {mobileHref(a.href) ? <Icon name="chevronRight" size={17} color={p.inkFaint} /> : null}
                  </Pressable>
                  </View>
                );
              })}
            </Card>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

function groupByAge(list: AlertItem[]): Array<[string, AlertItem[]]> {
  const now = Date.now();
  const buckets: Record<string, AlertItem[]> = { Today: [], 'This week': [], Earlier: [] };
  for (const a of [...list].sort((x, y) => y.createdAt.localeCompare(x.createdAt))) {
    const age = now - new Date(a.createdAt).getTime();
    const key = age < 864e5 ? 'Today' : age < 6048e5 ? 'This week' : 'Earlier';
    buckets[key].push(a);
  }
  return Object.entries(buckets).filter(([, v]) => v.length > 0);
}

function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}
