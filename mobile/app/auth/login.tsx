import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Notice } from '../../components/Notice';
import { useAuth } from '../../hooks/useAuth';
import { colors, radius, shadow, spacing, typography } from '../../theme';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    if (!email.trim() || !password) {
      setError('Informe e-mail e senha.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Brand */}
        <View style={styles.brand}>
          <View style={styles.logoMark}>
            <Text style={styles.logoGlyph}>G</Text>
          </View>
          <Text style={styles.appName}>GuardaEla</Text>
          <Text style={styles.tagline}>Segurança que você pode confiar.</Text>
        </View>

        {/* Form card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Entrar</Text>

          <View style={styles.fieldGroup}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>E-MAIL</Text>
              <TextInput
                style={styles.input}
                placeholder="seu@email.com"
                placeholderTextColor={colors.textDim}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                returnKeyType="next"
                value={email}
                onChangeText={(v) => { setEmail(v); if (error) setError(null); }}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>SENHA</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor={colors.textDim}
                secureTextEntry
                autoComplete="password"
                returnKeyType="go"
                onSubmitEditing={onSubmit}
                value={password}
                onChangeText={(v) => { setPassword(v); if (error) setError(null); }}
              />
            </View>
          </View>

          {error ? (
            <View style={styles.errorBadge}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            style={[styles.primary, busy && styles.disabled]}
            onPress={onSubmit}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.primaryLabel}>Entrar</Text>
            }
          </Pressable>

          <Link href="/auth/register" asChild>
            <Pressable style={styles.linkBtn}>
              <Text style={styles.linkText}>
                Não tem conta? <Text style={styles.linkHighlight}>Criar conta</Text>
              </Text>
            </Pressable>
          </Link>
        </View>

        <Notice />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xxl,
    gap: spacing.xxl,
    justifyContent: 'center',
    minHeight: '100%',
  },

  brand: { alignItems: 'center', gap: spacing.sm },
  logoMark: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.button,
  },
  logoGlyph: { fontSize: 36, fontWeight: '800' as const, color: '#fff', letterSpacing: -1 },
  appName: { ...typography.title, color: colors.text, letterSpacing: -0.5 },
  tagline: { ...typography.body, color: colors.textMuted },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadow.card,
  },
  cardTitle: { ...typography.title, color: colors.text },

  fieldGroup: { gap: spacing.md },
  field: { gap: spacing.xs },
  fieldLabel: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase' as const,
  },
  input: {
    backgroundColor: colors.bgElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 16,
  },

  errorBadge: {
    backgroundColor: colors.dangerSurface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(225,29,72,0.25)',
  },
  errorText: { ...typography.caption, color: colors.danger },

  primary: {
    backgroundColor: colors.danger,
    paddingVertical: 15,
    borderRadius: radius.md,
    alignItems: 'center',
    ...shadow.button,
  },
  primaryLabel: { ...typography.subtitle, color: '#fff', fontWeight: '700' as const },
  disabled: { opacity: 0.5 },

  linkBtn: { paddingVertical: spacing.sm, alignItems: 'center' },
  linkText: { ...typography.body, color: colors.textMuted },
  linkHighlight: { color: colors.danger, fontWeight: '600' as const },
});
