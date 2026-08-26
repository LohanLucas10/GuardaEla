import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../hooks/useTheme';
import { LEGAL_NOTICE, radius, spacing, typography } from '../theme';

export function Notice({ text = LEGAL_NOTICE }: { text?: string }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.wrap, { backgroundColor: colors.bgElevated, borderColor: colors.border }]}>
      <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
  },
  text: { ...typography.caption, textAlign: 'center' },
});
