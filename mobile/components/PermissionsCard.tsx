import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { PermissionFlag, PermissionsSnapshot, Readiness } from '../hooks/usePermissions';
import { colors, radius, spacing, typography } from '../theme';

type Props = {
  snapshot: PermissionsSnapshot;
  readiness: Readiness;
  onRequest: () => void | Promise<void>;
  busy?: boolean;
};

const labels: Record<keyof PermissionsSnapshot, string> = {
  foregroundLocation: 'Localização (em uso)',
  backgroundLocation: 'Localização (segundo plano)',
  notifications: 'Notificações',
};

function flagTone(flag: PermissionFlag): { color: string; text: string } {
  if (flag === 'granted') return { color: colors.success, text: 'Concedida' };
  if (flag === 'denied') return { color: colors.danger, text: 'Negada' };
  return { color: colors.warning, text: 'Não definida' };
}

export function PermissionsCard({ snapshot, readiness, onRequest, busy = false }: Props) {
  const allGranted =
    snapshot.foregroundLocation === 'granted' &&
    snapshot.backgroundLocation === 'granted' &&
    snapshot.notifications === 'granted';

  if (allGranted) return null;

  const anyDenied =
    snapshot.foregroundLocation === 'denied' ||
    snapshot.backgroundLocation === 'denied' ||
    snapshot.notifications === 'denied';

  return (
    <View style={[styles.card, !readiness.canStart && styles.cardBlocking]}>
      <Text style={styles.title}>
        {readiness.canStart ? 'Permissões recomendadas' : 'Permissões necessárias'}
      </Text>

      {(Object.keys(labels) as Array<keyof PermissionsSnapshot>).map((k) => {
        const tone = flagTone(snapshot[k]);
        return (
          <View key={k} style={styles.row}>
            <Text style={styles.rowLabel}>{labels[k]}</Text>
            <Text style={[styles.rowValue, { color: tone.color }]}>{tone.text}</Text>
          </View>
        );
      })}

      {readiness.blockers.map((b) => (
        <Text key={b} style={styles.blocker}>
          {b}
        </Text>
      ))}
      {readiness.warnings.map((w) => (
        <Text key={w} style={styles.warning}>
          {w}
        </Text>
      ))}

      <Pressable
        style={[styles.cta, busy && styles.disabled]}
        onPress={onRequest}
        disabled={busy}
      >
        <Text style={styles.ctaLabel}>{busy ? 'Solicitando...' : 'Conceder permissões'}</Text>
      </Pressable>

      {anyDenied ? (
        <Pressable style={styles.secondary} onPress={() => Linking.openSettings()}>
          <Text style={styles.secondaryLabel}>
            Já negou antes? Abrir configurações do sistema
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: spacing.sm,
  },
  cardBlocking: { borderColor: colors.danger },
  title: { ...typography.subtitle, color: colors.text },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { ...typography.body, color: colors.textMuted },
  rowValue: { ...typography.caption, fontWeight: '700' },
  blocker: { ...typography.caption, color: colors.danger },
  warning: { ...typography.caption, color: colors.warning },
  cta: {
    marginTop: spacing.sm,
    backgroundColor: colors.danger,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  ctaLabel: { ...typography.subtitle, color: colors.text },
  secondary: { paddingVertical: spacing.sm, alignItems: 'center' },
  secondaryLabel: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'underline' },
  disabled: { opacity: 0.6 },
});
