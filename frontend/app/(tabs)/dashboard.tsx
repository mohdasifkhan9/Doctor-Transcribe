import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch, getUserData } from '../../src/utils/api';

export default function DashboardScreen() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const userData = await getUserData();
      setUser(userData);
      const res = await apiFetch('/api/dashboard/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchData(); };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={Colors.primary.main} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  const statCards = [
    { icon: 'people', label: 'Total Patients', value: stats?.total_patients || 0, color: Colors.primary.main },
    { icon: 'document-text', label: 'Consultations', value: stats?.total_consultations || 0, color: Colors.status.info },
    { icon: 'today', label: "Today's Visits", value: stats?.today_consultations || 0, color: Colors.status.success },
    { icon: 'medical', label: 'Prescriptions', value: stats?.total_prescriptions || 0, color: Colors.status.warning },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary.main} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Welcome back,</Text>
            <Text style={styles.doctorName}>Dr. {user?.name || 'Doctor'}</Text>
            {user?.specialty && <Text style={styles.specialty}>{user.specialty}</Text>}
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity testID="notifications-btn" style={styles.iconBtn}>
              <Ionicons name="notifications-outline" size={24} color={Colors.text.secondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Action */}
        <TouchableOpacity
          testID="new-consultation-btn"
          style={styles.newConsultationBtn}
          onPress={() => router.push('/consultation/new')}
          activeOpacity={0.7}
        >
          <View style={styles.newConsultationLeft}>
            <View style={styles.micIconContainer}>
              <Ionicons name="mic" size={28} color={Colors.primary.contrast} />
            </View>
            <View>
              <Text style={styles.newConsultationTitle}>New Consultation</Text>
              <Text style={styles.newConsultationSub}>Record & transcribe with AI</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={24} color={Colors.primary.contrast} />
        </TouchableOpacity>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          {statCards.map((card, i) => (
            <View key={i} style={styles.statCard}>
              <View style={[styles.statIconContainer, { backgroundColor: card.color + '15' }]}>
                <Ionicons name={card.icon as any} size={22} color={card.color} />
              </View>
              <Text style={styles.statValue}>{card.value}</Text>
              <Text style={styles.statLabel}>{card.label}</Text>
            </View>
          ))}
        </View>

        {/* Quick Actions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
        </View>
        <View style={styles.quickActions}>
          <TouchableOpacity testID="add-patient-action" style={styles.actionCard} onPress={() => router.push('/patient/new')} activeOpacity={0.7}>
            <View style={[styles.actionIcon, { backgroundColor: Colors.status.success + '15' }]}>
              <Ionicons name="person-add" size={22} color={Colors.status.success} />
            </View>
            <Text style={styles.actionText}>Add Patient</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="view-patients-action" style={styles.actionCard} onPress={() => router.push('/(tabs)/patients')} activeOpacity={0.7}>
            <View style={[styles.actionIcon, { backgroundColor: Colors.primary.main + '15' }]}>
              <Ionicons name="people" size={22} color={Colors.primary.main} />
            </View>
            <Text style={styles.actionText}>View Patients</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="view-consults-action" style={styles.actionCard} onPress={() => router.push('/(tabs)/consultations')} activeOpacity={0.7}>
            <View style={[styles.actionIcon, { backgroundColor: Colors.status.info + '15' }]}>
              <Ionicons name="clipboard" size={22} color={Colors.status.info} />
            </View>
            <Text style={styles.actionText}>Consult History</Text>
          </TouchableOpacity>
        </View>

        {/* Recent Consultations */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Consultations</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/consultations')}>
            <Text style={styles.seeAll}>See All</Text>
          </TouchableOpacity>
        </View>
        {stats?.recent_consultations?.length > 0 ? (
          stats.recent_consultations.map((c: any, i: number) => (
            <TouchableOpacity
              key={i}
              testID={`recent-consultation-${i}`}
              style={styles.consultCard}
              onPress={() => router.push(`/consultation/${c.consultation_id}`)}
              activeOpacity={0.7}
            >
              <View style={styles.consultCardLeft}>
                <View style={[styles.statusDot, { backgroundColor: c.status === 'completed' ? Colors.status.success : Colors.status.warning }]} />
                <View>
                  <Text style={styles.consultPatient}>{c.patient_name || 'Patient'}</Text>
                  <Text style={styles.consultDate}>{new Date(c.created_at).toLocaleDateString()}</Text>
                </View>
              </View>
              <View style={styles.consultCardRight}>
                <Text style={[styles.consultStatus, { color: c.status === 'completed' ? Colors.status.success : Colors.status.warning }]}>
                  {c.status === 'completed' ? 'Completed' : 'In Progress'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.text.tertiary} />
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color={Colors.text.tertiary} />
            <Text style={styles.emptyText}>No consultations yet</Text>
            <Text style={styles.emptySubText}>Start your first consultation</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  scrollContent: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.xl },
  greeting: { fontSize: FontSizes.sm, color: Colors.text.tertiary },
  doctorName: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary },
  specialty: { fontSize: FontSizes.sm, color: Colors.primary.main, marginTop: 2 },
  headerRight: { flexDirection: 'row', gap: Spacing.s },
  iconBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  newConsultationBtn: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.primary.main, borderRadius: Radius.xl, padding: Spacing.l,
    marginBottom: Spacing.xl, ...Shadows.md,
  },
  newConsultationLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  micIconContainer: { width: 48, height: 48, borderRadius: Radius.l, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  newConsultationTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.primary.contrast },
  newConsultationSub: { fontSize: FontSizes.xs, color: 'rgba(255,255,255,0.8)' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.m, marginBottom: Spacing.xl },
  statCard: {
    width: '47%', backgroundColor: Colors.background.paper, borderRadius: Radius.xl,
    padding: Spacing.l, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  statIconContainer: { width: 40, height: 40, borderRadius: Radius.m, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.s },
  statValue: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary },
  statLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.m },
  sectionTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  seeAll: { fontSize: FontSizes.sm, color: Colors.primary.main, fontWeight: '600' },
  quickActions: { flexDirection: 'row', gap: Spacing.m, marginBottom: Spacing.xl },
  actionCard: {
    flex: 1, backgroundColor: Colors.background.paper, borderRadius: Radius.xl,
    padding: Spacing.l, alignItems: 'center', ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  actionIcon: { width: 44, height: 44, borderRadius: Radius.m, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.s },
  actionText: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.secondary, textAlign: 'center' },
  consultCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l,
    marginBottom: Spacing.s, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  consultCardLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  consultPatient: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  consultDate: { fontSize: FontSizes.xs, color: Colors.text.tertiary },
  consultCardRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  consultStatus: { fontSize: FontSizes.xs, fontWeight: '600' },
  emptyState: { alignItems: 'center', padding: Spacing.xxxl },
  emptyText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.secondary, marginTop: Spacing.m },
  emptySubText: { fontSize: FontSizes.sm, color: Colors.text.tertiary },
});
