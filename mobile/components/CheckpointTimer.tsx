import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../hooks/useTheme';
import { radius, spacing, typography } from '../theme';

type Props = {
  expectedAt: string | null;
  missedCheckpoints: number;
  onConfirm: () => void;
  confirming?: boolean;
};

function msToClock(ms: number): string {
  if (ms <= 0) return 'agora';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function CheckpointTimer({ expectedAt, missedCheckpoints, onConfirm, confirming = false }: Props) {
  const { colors } = useTheme();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const target = expectedAt ? new Date(expectedAt).getTime() : null;
  const remaining = target ? target - now : 0;
  const overdue = target !== null && remaining < 0;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: overdue ? colors.danger : colors.border },
      ]}
    >
      <Text style={[styles.label, { color: colors.textMuted }]}>Próximo checkpoint</Text>
      <Text style={[styles.timer, { color: colors.text }]}>{target ? msToClock(remaining) : '-'}</Text>
      {missedCheckpoints > 0 ? (
        <Text style={[styles.warn, { color: colors.warning }]}>
          {missedCheckpoints} checkpoint(s) não confirmado(s)
        </Text>
      ) : null}
      <Pressable
        style={[styles.cta, { backgroundColor: colors.success }, confirming && styles.ctaDisabled]}
        onPress={onConfirm}
        disabled={confirming}
        accessibilityRole="button"
      >
        <Text style={styles.ctaLabel}>{confirming ? 'Confirmando...' : 'Estou bem — confirmar'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
  },
  label: { ...typography.caption, textTransform: 'uppercase' as const },
  timer: { ...typography.display },
  warn: { ...typography.caption },
  cta: {
    marginTop: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  ctaDisabled: { opacity: 0.6 },
  ctaLabel: { ...typography.subtitle, color: '#0B0D10' },
});
