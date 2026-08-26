import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import { api, type EmergencyDTO } from '../../services/api';
import { colors, radius, shadow, spacing, typography } from '../../theme';

function formatDuration(start: string, end: string | null): string {
  if (!end) return 'em andamento';
  const ms = new Date(end).getTime() - new Date(start).getTime();
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes > 0 ? ` ${minutes}min` : ''}`;
}

function statusMeta(status: string): { label: string; color: string; bg: string } {
  switch (status) {
    case 'active':
      return { label: 'Ativa', color: colors.warning, bg: colors.warningSurface };
    case 'resolved':
      return { label: 'Encerrada', color: colors.success, bg: colors.successSurface };
    case 'escalated':
      return { label: 'Escalada', color: colors.danger, bg: colors.dangerSurface };
    default:
      return { label: status, color: colors.textMuted, bg: colors.surface };
  }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HistoryScreen() {
  const [items, setItems] = useState<EmergencyDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await api.history());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.danger} size="large" />
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(e) => String(e.id)}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.count}>
            {items.length === 0 ? 'Nenhum registro' : `${items.length} registro${items.length !== 1 ? 's' : ''}`}
          </Text>
          <Text style={styles.notice}>
            Coordenadas GPS são apagadas ao encerrar. Apenas metadados ficam aqui.
          </Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Tudo calmo por aqui</Text>
          <Text style={styles.emptyBody}>Nenhuma emergência registrada ainda.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const s = statusMeta(item.status);
        return (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Text style={styles.date}>{formatDate(item.started_at)}</Text>
              <View style={[styles.badge, { backgroundColor: s.bg }]}>
                <Text style={[styles.badgeLabel, { color: s.color }]}>{s.label}</Text>
              </View>
            </View>

            <View style={styles.stats}>
              <Stat label="Duração" value={formatDuration(item.started_at, item.ended_at)} />
              <Stat label="Intervalo" value={`${item.checkpoint_interval_minutes} min`} />
              <Stat
                label="Falhos"
                value={String(item.missed_checkpoints)}
                highlight={item.missed_checkpoints > 0}
              />
            </View>
          </View>
        );
      }}
    />
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, highlight && styles.statHighlight]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
    backgroundColor: colors.bg,
    flexGrow: 1,
  },

  header: { gap: spacing.xs, marginBottom: spacing.sm },
  count: { ...typography.title, color: colors.text },
  notice: { ...typography.caption, color: colors.textMuted },

  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.sm,
  },
  emptyTitle: { ...typography.subtitle, color: colors.text },
  emptyBody: { ...typography.body, color: colors.textMuted },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadow.card,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: { ...typography.body, color: colors.text, fontWeight: '600' as const, flex: 1 },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  badgeLabel: { ...typography.label, fontWeight: '700' as const },

  stats: {
    flexDirection: 'row',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  stat: { flex: 1, gap: 2 },
  statLabel: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase' as const },
  statValue: { ...typography.subtitle, color: colors.text, fontSize: 15 },
  statHighlight: { color: colors.danger },
});
