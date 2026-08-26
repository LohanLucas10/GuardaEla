import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useTheme } from '../hooks/useTheme';

export function AnimatedBackground() {
  const { colors, themeKey } = useTheme();
  const pos1 = useRef(new Animated.Value(0)).current;
  const pos2 = useRef(new Animated.Value(0)).current;

  const glowColors: Record<string, [string, string]> = {
    dark: ['rgba(225,29,72,0.18)', 'rgba(100,50,180,0.12)'],
    light: ['rgba(225,29,72,0.10)', 'rgba(100,50,180,0.06)'],
    pink: ['rgba(255,45,120,0.22)', 'rgba(180,30,120,0.14)'],
    blue: ['rgba(59,139,255,0.18)', 'rgba(30,80,200,0.14)'],
  };

  const [glow1, glow2] = glowColors[themeKey] ?? glowColors.dark;

  useEffect(() => {
    const anim1 = Animated.loop(
      Animated.sequence([
        Animated.timing(pos1, { toValue: 1, duration: 8000, useNativeDriver: true }),
        Animated.timing(pos1, { toValue: 0, duration: 8000, useNativeDriver: true }),
      ]),
    );
    const anim2 = Animated.loop(
      Animated.sequence([
        Animated.timing(pos2, { toValue: 1, duration: 11000, useNativeDriver: true }),
        Animated.timing(pos2, { toValue: 0, duration: 11000, useNativeDriver: true }),
      ]),
    );
    anim1.start();
    anim2.start();
    return () => { anim1.stop(); anim2.stop(); };
  }, [pos1, pos2]);

  const translateY1 = pos1.interpolate({ inputRange: [0, 1], outputRange: [0, 60] });
  const translateX2 = pos2.interpolate({ inputRange: [0, 1], outputRange: [0, -40] });
  const translateY2 = pos2.interpolate({ inputRange: [0, 1], outputRange: [0, -50] });

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} pointerEvents="none">
      <Animated.View
        style={[styles.glow1, { backgroundColor: glow1, transform: [{ translateY: translateY1 }] }]}
      />
      <Animated.View
        style={[styles.glow2, { backgroundColor: glow2, transform: [{ translateX: translateX2 }, { translateY: translateY2 }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  glow1: {
    position: 'absolute',
    top: -120,
    left: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
  },
  glow2: {
    position: 'absolute',
    bottom: 80,
    right: -100,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
});
