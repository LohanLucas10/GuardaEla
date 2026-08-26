import { useMemo } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { useEmergency } from '../../hooks/useEmergency';
import { useTheme } from '../../hooks/useTheme';
import { radius, spacing, typography } from '../../theme';

type RowStatus = 'pending' | 'confirmed' | 'missed';

function rowStatus(
  confirmedAt: string | null,
  escalated: boolean,
  expectedAt: string,
): RowStatus {
  if (confirmedAt) return 'confirmed';
  if (escalated) return 'missed';
  return new Date(expectedAt).getTime() < Date.now() ? 'missed' : 'pending';
}

export default function CheckpointsScreen() {
  const { event } = useEmergency();
  const { colors } = useTheme();

  const items = useMemo(
    () =>
      (event?.checkpoints ?? [])
        .slice()
        .sort((a, b) => b.expected_at.localeCompare(a.expected_at)),
    [event],
  );

  if (!event) {
    return (
      <View style={[styles.empty, { backgroundColor: colors.bg }]}>
        <Text style={[styles.emptyText, { color: colors.textMuted }]}>Nenhuma emergência ativa.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(c) => String(c.id)}
      contentContainerStyle={[styles.list, { backgroundColor: colors.bg }]}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Checkpoints</Text>
          <Text style={[styles.helper, { color: colors.textMuted }]}>
            Intervalo: {event.checkpoint_interval_minutes} min
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const status = rowStatus(item.confirmed_at, item.escalated, item.expected_at);
        const borderColor =
          status === 'missed'
            ? colors.danger
            : status === 'confirmed'
              ? colors.success
              : colors.border;

        return (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor }]}>
            <Text style={[styles.time, { color: colors.text }]}>
              {new Date(item.expected_at).toLocaleTimeString('pt-BR')}
            </Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {status === 'confirmed'
                ? `Confirmado ${item.confirmed_at ? new Date(item.confirmed_at).toLocaleTimeString('pt-BR') : ''}`
                : status === 'missed'
                  ? 'Não confirmado'
                  : 'Agendado'}
            </Text>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: {},
  list: { padding: spacing.xl, gap: spacing.sm, flexGrow: 1 },
  header: { marginBottom: spacing.md },
  title: { ...typography.title },
  helper: { ...typography.caption, marginTop: spacing.xs },
  card: {
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  time: { ...typography.subtitle },
  meta: { ...typography.caption, marginTop: spacing.xs },
});
