import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows, LANGUAGES } from '../../src/utils/theme';
import { getUserData, clearToken } from '../../src/utils/api';

export default function SettingsScreen() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    getUserData().then(setUser);
  }, []);

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => {
        await clearToken();
        router.replace('/');
      }},
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Settings</Text>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarLg}>
            <Text style={styles.avatarText}>{user?.name?.charAt(0)?.toUpperCase() || 'D'}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.name || 'Doctor'}</Text>
            <Text style={styles.profileEmail}>{user?.email || ''}</Text>
            {user?.specialty && <Text style={styles.profileSpecialty}>{user.specialty}</Text>}
          </View>
        </View>

        {/* Sections */}
        <Text style={styles.sectionLabel}>Preferences</Text>
        <View style={styles.section}>
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIcon, { backgroundColor: Colors.primary.main + '15' }]}>
                <Ionicons name="language" size={20} color={Colors.primary.main} />
              </View>
              <View>
                <Text style={styles.menuTitle}>Default Language</Text>
                <Text style={styles.menuSub}>{user?.language_preference?.toUpperCase() || 'EN'}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
          </View>
        </View>

        <Text style={styles.sectionLabel}>Supported Languages</Text>
        <View style={styles.section}>
          <View style={styles.langGrid}>
            {LANGUAGES.filter(l => l.code !== 'auto').map(lang => (
              <View key={lang.code} style={styles.langChip}>
                <Text style={styles.langChipText}>{lang.nativeName}</Text>
                <Text style={styles.langChipCode}>{lang.code.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.sectionLabel}>About</Text>
        <View style={styles.section}>
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIcon, { backgroundColor: Colors.status.info + '15' }]}>
                <Ionicons name="information-circle" size={20} color={Colors.status.info} />
              </View>
              <View>
                <Text style={styles.menuTitle}>MediScribe AI</Text>
                <Text style={styles.menuSub}>Version 1.0.0</Text>
              </View>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <View style={[styles.menuIcon, { backgroundColor: Colors.status.success + '15' }]}>
                <Ionicons name="shield-checkmark" size={20} color={Colors.status.success} />
              </View>
              <View>
                <Text style={styles.menuTitle}>Data Security</Text>
                <Text style={styles.menuSub}>HIPAA Compliant & Encrypted</Text>
              </View>
            </View>
          </View>
        </View>

        <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
          <Ionicons name="log-out-outline" size={20} color={Colors.status.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  title: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary, marginBottom: Spacing.xl },
  profileCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper,
    borderRadius: Radius.xl, padding: Spacing.xl, marginBottom: Spacing.xl,
    ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  avatarLg: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.l },
  avatarText: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.primary.contrast },
  profileInfo: { flex: 1 },
  profileName: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  profileEmail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
  profileSpecialty: { fontSize: FontSizes.sm, color: Colors.primary.main, marginTop: 2 },
  sectionLabel: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.tertiary, marginBottom: Spacing.s, marginTop: Spacing.m },
  section: {
    backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.l,
    marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  menuItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.xs },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  menuIcon: { width: 36, height: 36, borderRadius: Radius.m, justifyContent: 'center', alignItems: 'center' },
  menuTitle: { fontSize: FontSizes.base, fontWeight: '500', color: Colors.text.primary },
  menuSub: { fontSize: FontSizes.xs, color: Colors.text.tertiary },
  divider: { height: 1, backgroundColor: Colors.border.light, marginVertical: Spacing.m },
  langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.s },
  langChip: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.subtle,
    paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, borderRadius: Radius.full, gap: Spacing.xs,
  },
  langChipText: { fontSize: FontSizes.sm, color: Colors.text.primary },
  langChipCode: { fontSize: FontSizes.xs, color: Colors.text.tertiary, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s,
    backgroundColor: Colors.status.error + '10', borderRadius: Radius.l,
    paddingVertical: Spacing.l, marginTop: Spacing.xl,
  },
  logoutText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.status.error },
});
