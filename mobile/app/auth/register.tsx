import { useRouter } from 'expo-router';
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

export default function RegisterScreen() {
  const { register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clear = () => { if (error) setError(null); };

  const onSubmit = async () => {
    if (!name.trim() || !email.trim() || !password) {
      setError('Preencha nome, e-mail e senha.');
      return;
    }
    if (password.length < 8) {
      setError('Use pelo menos 8 caracteres na senha.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await register(name.trim(), email.trim(), password);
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
        <View style={styles.header}>
          <Text style={styles.title}>Criar conta</Text>
          <Text style={styles.subtitle}>
            Seus dados são usados apenas para acionar seus contatos em emergências.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.fieldGroup}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>NOME COMPLETO</Text>
              <TextInput
                style={styles.input}
                placeholder="Como quer ser chamada"
                placeholderTextColor={colors.textDim}
                autoComplete="name"
                returnKeyType="next"
                value={name}
                onChangeText={(v) => { setName(v); clear(); }}
              />
            </View>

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
                onChangeText={(v) => { setEmail(v); clear(); }}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>SENHA</Text>
              <TextInput
                style={styles.input}
                placeholder="Mínimo 8 caracteres"
                placeholderTextColor={colors.textDim}
                secureTextEntry
                autoComplete="new-password"
                returnKeyType="go"
                onSubmitEditing={onSubmit}
                value={password}
                onChangeText={(v) => { setPassword(v); clear(); }}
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
              : <Text style={styles.primaryLabel}>Criar conta</Text>
            }
          </Pressable>

          <Pressable style={styles.linkBtn} onPress={() => router.back()}>
            <Text style={styles.linkText}>
              Já tenho conta <Text style={styles.linkHighlight}>Entrar</Text>
            </Text>
          </Pressable>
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

  header: { gap: spacing.sm },
  title: { ...typography.display, color: colors.text },
  subtitle: { ...typography.body, color: colors.textMuted, lineHeight: 22 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadow.card,
  },

  fieldGroup: { gap: spacing.md },
  field: { gap: spacing.xs },
  fieldLabel: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase' as const },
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
