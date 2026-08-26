import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';

import { useTheme } from '../hooks/useTheme';
import { shadow, spacing, typography } from '../theme';

const HOLD_DURATION_MS = 2000;
const BUTTON_SIZE = 220;

type Props = {
  onActivate: () => void;
  disabled?: boolean;
  hint?: string;
};

export function EmergencyButton({ onActivate, disabled = false, hint }: Props) {
  const { colors, disguise } = useTheme();
  const [held, setHeld] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const pulseAnim = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    pulseAnim.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.07, duration: 2000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 2000, useNativeDriver: true }),
      ]),
    );
    if (!disabled) pulseAnim.current.start();
    return () => {
      pulseAnim.current?.stop();
      holdTimer.current && clearTimeout(holdTimer.current);
      animation.current?.stop();
    };
  }, [disabled, pulse]);

  const startHold = () => {
    if (disabled) return;
    pulseAnim.current?.stop();
    setHeld(true);
    Animated.spring(scale, { toValue: 0.95, useNativeDriver: true, speed: 20 }).start();
    animation.current = Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_DURATION_MS,
      useNativeDriver: false,
    });
    animation.current.start();
    holdTimer.current = setTimeout(() => {
      if (Platform.OS !== 'web') Vibration.vibrate([0, 60, 40, 80]);
      onActivate();
    }, HOLD_DURATION_MS);
  };

  const cancelHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    animation.current?.stop();
    progress.setValue(0);
    setHeld(false);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20 }).start(() => {
      if (!disabled) pulseAnim.current?.start();
    });
  };

  const ringOpacity = progress.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 0.5, 0.5, 0] });
  const ringScale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.4] });

  const btnColor = disguise.buttonColor;

  return (
    <View style={styles.wrap}>
      {/* Outer pulse ring */}
      <Animated.View
        style={[styles.pulseRing, {
          borderColor: btnColor + '30',
          transform: [{ scale: pulse }],
        }]}
        pointerEvents="none"
      />

      {/* Progress ring */}
      <Animated.View
        style={[styles.progressRing, {
          backgroundColor: btnColor + '28',
          opacity: ringOpacity,
          transform: [{ scale: ringScale }],
        }]}
        pointerEvents="none"
      />

      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPressIn={startHold}
          onPressOut={cancelHold}
          disabled={disabled}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${disguise.label}. ${disguise.caption}`}
          style={[styles.button, { backgroundColor: btnColor }, disabled && styles.disabled]}
        >
          {/* Inner glow fill on hold */}
          <View style={[StyleSheet.absoluteFill, styles.innerGlow, {
            backgroundColor: held ? 'rgba(255,255,255,0.08)' : 'transparent',
          }]} />

          <Text style={styles.label}>{disguise.label}</Text>
          <Text style={styles.caption}>
            {held ? disguise.holdCaption : disguise.caption}
          </Text>
        </Pressable>
      </Animated.View>

      {hint ? <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.lg },
  pulseRing: {
    position: 'absolute',
    width: BUTTON_SIZE + 52,
    height: BUTTON_SIZE + 52,
    borderRadius: (BUTTON_SIZE + 52) / 2,
    borderWidth: 1.5,
    top: -26,
    left: -26,
  },
  progressRing: {
    position: 'absolute',
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignSelf: 'center',
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.button,
  },
  innerGlow: {
    borderRadius: BUTTON_SIZE / 2,
  },
  disabled: { opacity: 0.4 },
  label: {
    fontSize: 38,
    fontWeight: '800' as const,
    color: '#fff',
    letterSpacing: 3,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500' as const,
    color: 'rgba(255,255,255,0.70)',
    marginTop: 6,
    letterSpacing: 0.3,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  hint: {
    ...typography.caption,
    textAlign: 'center',
    maxWidth: 300,
    paddingHorizontal: spacing.lg,
  },
});
