import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Notice } from '../../components/Notice';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../services/api';
import { radius, shadow, spacing, typography } from '../../theme';
import {
  DISGUISE_LABELS,
  DISGUISES,
  THEME_LABELS,
  THEMES,
  type DisguiseKey,
  type ThemeKey,
} from '../../themes';
import { confirmAction } from '../../utils/notify';

const THEME_ACCENTS: Record<ThemeKey, string> = {
  dark: '#E11D48',
  light: '#E11D48',
  pink: '#FF2D78',
  blue: '#3B8BFF',
};

const THEME_PREVIEWS: Record<ThemeKey, { bg: string; dot: string }> = {
  dark: { bg: '#0A0A0F', dot: '#E11D48' },
  light: { bg: '#F5F5F7', dot: '#E11D48' },
  pink: { bg: '#130A10', dot: '#FF2D78' },
  blue: { bg: '#060C1A', dot: '#3B8BFF' },
};

export default function SettingsScreen() {
  const { user, signOut } = useAuth();
  const { colors, themeKey, disguiseKey, setTheme, setDisguise } = useTheme();

  const onSignOut = async () => {
    const ok = await confirmAction('Sair', 'Tem certeza que deseja sair?', {
      confirmLabel: 'Sair',
      destructive: true,
    });
    if (ok) signOut();
  };

  const s = makeStyles(colors);

  return (
    <ScrollView contentContainerStyle={s.container} showsVerticalScrollIndicator={false}>

      {/* Profile */}
      <View style={s.profileCard}>
        <View style={s.avatar}>
          <Text style={s.avatarInitial}>{user?.name?.charAt(0)?.toUpperCase() ?? '?'}</Text>
        </View>
        <View style={s.profileInfo}>
          <Text style={s.profileName}>{user?.name}</Text>
          <Text style={s.profileEmail}>{user?.email}</Text>
        </View>
      </View>

      {/* Theme picker */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>APARÊNCIA</Text>
        <View style={s.sectionCard}>
          <View style={s.pickerGrid}>
            {(Object.keys(THEMES) as ThemeKey[]).map((key) => {
              const active = themeKey === key;
              const preview = THEME_PREVIEWS[key];
              return (
                <Pressable
                  key={key}
                  style={[s.themeOption, active && { borderColor: THEME_ACCENTS[key], borderWidth: 2 }]}
                  onPress={() => setTheme(key)}
                >
                  <View style={[s.themePreview, { backgroundColor: preview.bg }]}>
                    <View style={[s.themeDot, { backgroundColor: preview.dot }]} />
                  </View>
                  <Text style={[s.themeLabel, active && { color: THEME_ACCENTS[key] }]}>
                    {THEME_LABELS[key]}
                  </Text>
                  {active ? <View style={[s.themeCheck, { backgroundColor: THEME_ACCENTS[key] }]} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Disguise picker */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>MODO DISFARCE</Text>
        <Text style={s.sectionNote}>
          Exibe o botão como pedido de entrega para maior segurança em locais de risco.
        </Text>
        <View style={s.sectionCard}>
          {(Object.keys(DISGUISES) as DisguiseKey[]).map((key) => {
            const active = disguiseKey === key;
            const d = DISGUISES[key];
            return (
              <Pressable
                key={key}
                style={[s.disguiseRow, active && { backgroundColor: colors.surfacePressed }]}
                onPress={() => setDisguise(key)}
              >
                <View style={[s.disguiseDot, { backgroundColor: d.buttonColor + '22', borderColor: d.buttonColor + '60' }]}>
                  <View style={[s.disguiseDotInner, { backgroundColor: d.buttonColor }]} />
                </View>
                <View style={s.disguiseInfo}>
                  <Text style={s.disguiseLabel}>{DISGUISE_LABELS[key]}</Text>
                  {key !== 'sos' ? (
                    <Text style={s.disguiseSub}>{d.caption}</Text>
                  ) : null}
                </View>
                {active ? (
                  <View style={[s.check, { backgroundColor: colors.success }]}>
                    <Text style={s.checkMark}>✓</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Info */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>PRIVACIDADE</Text>
        <View style={s.sectionCard}>
          <View style={s.row}>
            <Text style={s.rowLabel}>Localização</Text>
            <Text style={s.rowValue}>GPS enviado apenas com emergência ativa. Apagado ao encerrar.</Text>
          </View>
          <View style={[s.divider]} />
          <View style={s.row}>
            <Text style={s.rowLabel}>Servidor</Text>
            <Text style={[s.rowValue, { fontFamily: 'Menlo', fontSize: 12 }]}>{api.baseUrl}</Text>
          </View>
        </View>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>EMERGÊNCIAS</Text>
        <View style={s.sectionCard}>
          <View style={s.row}>
            <Text style={s.rowLabel}>Ligue 190</Text>
            <Text style={s.rowValue}>Polícia Militar</Text>
          </View>
          <View style={s.divider} />
          <View style={s.row}>
            <Text style={s.rowLabel}>Ligue 180</Text>
            <Text style={s.rowValue}>Central da Mulher</Text>
          </View>
        </View>
      </View>

      <Pressable style={s.signOutBtn} onPress={onSignOut}>
        <Text style={s.signOutLabel}>Sair da conta</Text>
      </Pressable>

      <Notice />
    </ScrollView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    container: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
      paddingBottom: 60,
      gap: spacing.xl,
      backgroundColor: colors.bg,
      flexGrow: 1,
    },
    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.xl,
      ...shadow.card,
    },
    avatar: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: colors.dangerSurface,
      borderWidth: 1.5,
      borderColor: colors.danger + '50',
      alignItems: 'center', justifyContent: 'center',
    },
    avatarInitial: { fontSize: 24, fontWeight: '700' as const, color: colors.danger },
    profileInfo: { flex: 1, gap: 3 },
    profileName: { ...typography.subtitle, color: colors.text },
    profileEmail: { ...typography.caption, color: colors.textMuted },

    section: { gap: spacing.sm },
    sectionTitle: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase' as const, paddingHorizontal: spacing.xs },
    sectionNote: { ...typography.caption, color: colors.textMuted, paddingHorizontal: spacing.xs, marginTop: -spacing.xs },
    sectionCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      ...shadow.card,
    },

    pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.md, gap: spacing.md },
    themeOption: {
      flex: 1,
      minWidth: 70,
      alignItems: 'center',
      gap: 6,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    themePreview: {
      width: 44, height: 30, borderRadius: radius.sm,
      alignItems: 'center', justifyContent: 'center',
    },
    themeDot: { width: 10, height: 10, borderRadius: 5 },
    themeLabel: { ...typography.label, color: colors.textMuted },
    themeCheck: {
      position: 'absolute',
      top: 4, right: 4,
      width: 8, height: 8, borderRadius: 4,
    },

    disguiseRow: {
      flexDirection: 'row', alignItems: 'center',
      paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    disguiseDot: {
      width: 36, height: 36, borderRadius: 18,
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 1,
    },
    disguiseDotInner: { width: 14, height: 14, borderRadius: 7 },
    disguiseInfo: { flex: 1, gap: 2 },
    disguiseLabel: { ...typography.body, color: colors.text, fontWeight: '500' as const },
    disguiseSub: { ...typography.caption, color: colors.textMuted },
    check: {
      width: 22, height: 22, borderRadius: 11,
      alignItems: 'center', justifyContent: 'center',
    },
    checkMark: { fontSize: 12, color: '#fff', fontWeight: '700' as const },

    row: { padding: spacing.lg, gap: spacing.xs },
    rowLabel: { ...typography.caption, color: colors.textMuted },
    rowValue: { ...typography.body, color: colors.text, lineHeight: 22 },
    divider: { height: 1, backgroundColor: colors.border, marginHorizontal: spacing.lg },

    signOutBtn: {
      backgroundColor: colors.dangerSurface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.danger + '40',
      paddingVertical: 15,
      alignItems: 'center',
    },
    signOutLabel: { ...typography.subtitle, color: colors.danger, fontWeight: '700' as const },
  });
}
