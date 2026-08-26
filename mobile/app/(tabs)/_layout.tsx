import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';

import { useTheme } from '../../hooks/useTheme';

function HomeIcon({ focused, activeColor, inactiveColor }: { focused: boolean; activeColor: string; inactiveColor: string }) {
  const c = focused ? activeColor : inactiveColor;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M3 12L12 4l9 8v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8z" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M9 21V12h6v9" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

function ContactsIcon({ focused, activeColor, inactiveColor }: { focused: boolean; activeColor: string; inactiveColor: string }) {
  const c = focused ? activeColor : inactiveColor;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={9} cy={7} r={3} stroke={c} strokeWidth={1.8} />
      <Path d="M3 20c0-3.3 2.7-6 6-6" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={17} cy={9} r={2.5} stroke={c} strokeWidth={1.8} />
      <Path d="M13 20c0-2.8 1.8-5 4-5s4 2.2 4 5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function EvidenceIcon({ focused, activeColor, inactiveColor }: { focused: boolean; activeColor: string; inactiveColor: string }) {
  const c = focused ? activeColor : inactiveColor;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" stroke={c} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d="M14 2v6h6M8 13h8M8 17h5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function HistoryIcon({ focused, activeColor, inactiveColor }: { focused: boolean; activeColor: string; inactiveColor: string }) {
  const c = focused ? activeColor : inactiveColor;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={1.8} />
      <Path d="M12 7v5l3.5 3.5" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

function SettingsIcon({ focused, activeColor, inactiveColor }: { focused: boolean; activeColor: string; inactiveColor: string }) {
  const c = focused ? activeColor : inactiveColor;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={3} stroke={c} strokeWidth={1.8} />
      <Path
        d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"
        stroke={c} strokeWidth={1.8} strokeLinecap="round"
      />
    </Svg>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: colors.bgElevated,
          borderTopWidth: 0.5,
          borderTopColor: colors.border,
          height: Platform.OS === 'ios' ? 82 : 64,
          paddingBottom: Platform.OS === 'ios' ? 28 : 10,
          paddingTop: 10,
        },
        tabBarActiveTintColor: colors.danger,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
          marginTop: 2,
        },
        headerStyle: { backgroundColor: colors.bgElevated, borderBottomWidth: 0 },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700', fontSize: 17, letterSpacing: -0.3 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Início', tabBarIcon: ({ focused }) => <HomeIcon focused={focused} activeColor={colors.danger} inactiveColor={colors.textMuted} /> }}
      />
      <Tabs.Screen
        name="contacts"
        options={{ title: 'Contatos', tabBarIcon: ({ focused }) => <ContactsIcon focused={focused} activeColor={colors.danger} inactiveColor={colors.textMuted} /> }}
      />
      <Tabs.Screen
        name="evidence"
        options={{ title: 'Evidências', tabBarIcon: ({ focused }) => <EvidenceIcon focused={focused} activeColor={colors.danger} inactiveColor={colors.textMuted} /> }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'Histórico', tabBarIcon: ({ focused }) => <HistoryIcon focused={focused} activeColor={colors.danger} inactiveColor={colors.textMuted} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Ajustes', tabBarIcon: ({ focused }) => <SettingsIcon focused={focused} activeColor={colors.danger} inactiveColor={colors.textMuted} /> }}
      />
    </Tabs>
  );
}
