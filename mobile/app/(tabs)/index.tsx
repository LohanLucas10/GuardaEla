import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { AnimatedBackground } from '../../components/AnimatedBackground';
import { EmergencyButton } from '../../components/EmergencyButton';
import { HeroCard } from '../../components/HeroCard';
import { Notice } from '../../components/Notice';
import { PermissionsCard } from '../../components/PermissionsCard';
import { useAuth } from '../../hooks/useAuth';
import { useEmergency } from '../../hooks/useEmergency';
import { usePermissions } from '../../hooks/usePermissions';
import { useTheme } from '../../hooks/useTheme';
import { api, type Contact } from '../../services/api';
import { radius, shadow, spacing, typography } from '../../theme';
import { notify } from '../../utils/notify';

type Interval = 5 | 10 | 15;

function useStaggerIn(count: number, delay = 80) {
  const anims = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  useEffect(() => {
    const animations = anims.map((a, i) =>
      Animated.timing(a, {
        toValue: 1,
        duration: 400,
        delay: i * delay,
        useNativeDriver: true,
      }),
    );
    Animated.stagger(delay, animations).start();
  }, []);
  return anims;
}

function QuickTile({ icon, label, onPress, colors }: { icon: React.ReactNode; label: string; onPress?: () => void; colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <Pressable style={[styles.quickTile, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={onPress}>
      <View style={[styles.quickIcon, { backgroundColor: colors.surfaceAlt }]}>{icon}</View>
      <Text style={[styles.quickLabel, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { event, start, loading, error } = useEmergency();
  const { snapshot, readiness, requestAll } = usePermissions();
  const { colors, disguise } = useTheme();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [interval, setInterval] = useState<Interval>(10);
  const [requestingPerms, setRequestingPerms] = useState(false);

  const stagger = useStaggerIn(5, 70);

  useEffect(() => {
    api.listContacts().then(setContacts).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (event && event.status !== 'resolved' && !event.ended_at) {
      router.replace('/emergency/active');
    }
  }, [event, router]);

  const contactsReady = contacts.length > 0;
  const canActivate = readiness.canStart && contactsReady;

  const blockedReason = !readiness.canStart
    ? (readiness.blockers[0] ?? 'Conceda as permissões para ativar.')
    : !contactsReady
      ? 'Cadastre ao menos 1 contato de confiança.'
      : null;

  const onActivate = () => {
    if (!contactsReady) { notify('Cadastre um contato', 'Você precisa de ao menos 1 contato de confiança.'); return; }
    if (!readiness.canStart) { notify('Permissão necessária', readiness.blockers[0] ?? 'Conceda as permissões.'); return; }
    setPickerOpen(true);
  };

  const onConfirmStart = async () => {
    if (pin.length < 4) { notify('PIN muito curto', 'Use 4 a 8 dígitos.'); return; }
    try {
      await start({ pin, intervalMinutes: interval });
      setPickerOpen(false);
      setPin('');
      router.replace('/emergency/active');
    } catch { /* handled */ }
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const firstName = user?.name.split(' ')[0] ?? '';
  const isDisguised = disguise.isActive;

  const anim = (i: number, children: React.ReactNode) => (
    <Animated.View key={i} style={{
      opacity: stagger[i],
      transform: [{ translateY: stagger[i].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <AnimatedBackground />
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Greeting */}
        {anim(0,
          <View style={styles.greetingWrap}>
            <Text style={[styles.greetingLight, { color: colors.textMuted }]}>{greeting},</Text>
            <Text style={[styles.greetingBold, { color: colors.text }]}>{firstName || 'você'}.</Text>
            <Text style={[styles.greetingSub, { color: colors.textMuted }]}>
              {isDisguised ? disguise.greetingSub : (canActivate ? 'Tudo pronto. O botão está disponível.' : 'Configure abaixo para ativar.')}
            </Text>
          </View>
        )}

        {/* Hero card */}
        {anim(1,
          <HeroCard
            contactCount={contacts.length}
            permissionsOk={readiness.canStart}
            canActivate={canActivate}
            disguised={isDisguised}
          />
        )}

        {/* Quick tiles */}
        {anim(2,
          <View style={styles.quickRow}>
            <QuickTile
              colors={colors}
              label={isDisguised ? disguise.tile1 : 'Contatos'}
              onPress={() => !isDisguised && router.push('/(tabs)/contacts')}
              icon={<Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Circle cx={9} cy={7} r={3} stroke={isDisguised ? disguise.buttonColor : colors.danger} strokeWidth={1.8} />
                <Path d="M3 20c0-3.3 2.7-6 6-6" stroke={isDisguised ? disguise.buttonColor : colors.danger} strokeWidth={1.8} strokeLinecap="round" />
                <Circle cx={17} cy={9} r={2.5} stroke={colors.accent} strokeWidth={1.8} />
                <Path d="M13 20c0-2.8 1.8-5 4-5s4 2.2 4 5" stroke={colors.accent} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>}
            />
            <QuickTile
              colors={colors}
              label={isDisguised ? disguise.tile2 : 'Evidências'}
              onPress={() => !isDisguised && router.push('/(tabs)/evidence')}
              icon={<Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" stroke={colors.accent} strokeWidth={1.8} strokeLinejoin="round" />
                <Path d="M14 2v6h6M8 13h8M8 17h5" stroke={colors.accent} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>}
            />
            <QuickTile
              colors={colors}
              label={isDisguised ? disguise.tile3 : 'Histórico'}
              onPress={() => !isDisguised && router.push('/(tabs)/history')}
              icon={<Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Circle cx={12} cy={12} r={9} stroke={colors.accent} strokeWidth={1.8} />
                <Path d="M12 7v5l3.5 3.5" stroke={colors.accent} strokeWidth={1.8} strokeLinecap="round" />
              </Svg>}
            />
          </View>
        )}

        {/* SOS Button */}
        {anim(3,
          <View style={styles.buttonArea}>
            <EmergencyButton onActivate={onActivate} disabled={loading} />
            {blockedReason ? (
              <View style={[styles.blockedBadge, { backgroundColor: colors.warningSurface, borderColor: 'rgba(255,159,10,0.25)' }]}>
                <Text style={[styles.blockedText, { color: colors.warning }]}>{blockedReason}</Text>
              </View>
            ) : null}
          </View>
        )}

        {/* Permissions card — hidden when disguised */}
        {anim(4,
          <View style={{ gap: spacing.md }}>
            {!isDisguised ? (
              <PermissionsCard
                snapshot={snapshot}
                readiness={readiness}
                onRequest={async () => { setRequestingPerms(true); try { await requestAll(); } finally { setRequestingPerms(false); } }}
                busy={requestingPerms}
              />
            ) : null}
            {!isDisguised && error ? (
              <View style={[styles.errorCard, { backgroundColor: colors.dangerSurface, borderColor: 'rgba(225,29,72,0.25)' }]}>
                <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
              </View>
            ) : null}
            {!isDisguised ? <Notice /> : null}
          </View>
        )}
      </ScrollView>

      <Modal animationType="slide" transparent visible={pickerOpen} onRequestClose={() => setPickerOpen(false)}>
        <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
          <View style={[styles.sheet, { backgroundColor: colors.bgSheet, borderColor: colors.borderStrong }]}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{disguise.sheetTitle}</Text>
            <Text style={[styles.sheetCaption, { color: colors.textMuted }]}>{disguise.sheetCaption}</Text>

            <View style={styles.fieldWrap}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{disguise.pinLabel}</Text>
              <TextInput
                placeholder="4 a 8 dígitos"
                placeholderTextColor={colors.textDim}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={8}
                value={pin}
                onChangeText={setPin}
                style={[styles.input, { backgroundColor: colors.bgElevated, borderColor: colors.border, color: colors.text }]}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{disguise.intervalLabel}</Text>
              <View style={styles.intervalRow}>
                {([5, 10, 15] as Interval[]).map((opt) => (
                  <Pressable
                    key={opt}
                    onPress={() => setInterval(opt)}
                    style={[styles.chip, {
                      backgroundColor: interval === opt ? disguise.buttonColor : colors.surfaceAlt,
                      borderColor: interval === opt ? disguise.buttonColor : colors.border,
                    }]}
                  >
                    <Text style={[styles.chipLabel, { color: interval === opt ? '#fff' : colors.textMuted }]}>{opt} min</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Pressable
              style={[styles.primaryBtn, { backgroundColor: disguise.buttonColor }, loading && styles.disabled]}
              onPress={onConfirmStart}
              disabled={loading}
            >
              <Text style={styles.primaryLabel}>{loading ? '...' : disguise.activateLabel}</Text>
            </Pressable>
            <Pressable style={styles.cancelBtn} onPress={() => setPickerOpen(false)}>
              <Text style={[styles.cancelLabel, { color: colors.textMuted }]}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: 60,
    gap: spacing.lg,
  },

  greetingWrap: { gap: 2, paddingTop: spacing.sm },
  greetingLight: { fontSize: 28, fontWeight: '300' as const, letterSpacing: -0.3 },
  greetingBold: { fontSize: 40, fontWeight: '800' as const, letterSpacing: -1.5, marginTop: -6 },
  greetingSub: { ...typography.body, marginTop: spacing.sm },

  quickRow: { flexDirection: 'row', gap: spacing.sm },
  quickTile: {
    flex: 1, alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    ...shadow.card,
  },
  quickIcon: {
    width: 42, height: 42, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: { ...typography.label, textAlign: 'center' },

  buttonArea: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xl },
  blockedBadge: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    borderRadius: radius.pill, borderWidth: 1, maxWidth: 300,
  },
  blockedText: { ...typography.caption, textAlign: 'center' },

  errorCard: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  errorText: { ...typography.caption, textAlign: 'center' },

  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    paddingHorizontal: spacing.xl, paddingBottom: 48, paddingTop: spacing.lg,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    borderWidth: 1, borderBottomWidth: 0,
    gap: spacing.lg,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.sm },
  sheetTitle: { ...typography.title },
  sheetCaption: { ...typography.body, marginTop: -spacing.sm },
  fieldWrap: { gap: spacing.sm },
  fieldLabel: { ...typography.label, textTransform: 'uppercase' as const },
  input: {
    borderRadius: radius.md, paddingHorizontal: spacing.lg,
    paddingVertical: 15, borderWidth: 1,
    fontSize: 20, fontWeight: '700' as const, letterSpacing: 6,
  },
  intervalRow: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    flex: 1, paddingVertical: spacing.md, borderRadius: radius.md,
    borderWidth: 1, alignItems: 'center',
  },
  chipLabel: { ...typography.subtitle },
  primaryBtn: {
    paddingVertical: 15, borderRadius: radius.md,
    alignItems: 'center', ...shadow.button,
  },
  primaryLabel: { ...typography.subtitle, color: '#fff', fontWeight: '700' as const },
  cancelBtn: { paddingVertical: spacing.md, alignItems: 'center' },
  cancelLabel: { ...typography.body },
  disabled: { opacity: 0.5 },
});
