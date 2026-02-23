import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

export default function PatientDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [patient, setPatient] = useState<any>(null);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        apiFetch(`/api/patients/${id}`),
        apiFetch(`/api/consultations?patient_id=${id}`),
      ]);
      if (pRes.ok) setPatient(await pRes.json());
      if (cRes.ok) {
        const data = await cRes.json();
        // Handle both old array format and new paginated format
        setConsultations(Array.isArray(data) ? data : (data.data || []));
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color={Colors.primary.main} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  if (!patient) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Patient Not Found</Text>
          <View style={{ width: 44 }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Patient Details</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Profile */}
        <View style={styles.profileCard}>
          <View style={styles.avatarLg}>
            <Text style={styles.avatarText}>{patient.name.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.profileName}>{patient.name}</Text>
          <Text style={styles.profileSub}>{patient.age} years | {patient.gender}</Text>

          <View style={styles.detailsGrid}>
            {patient.phone && (
              <View style={styles.detailItem}>
                <Ionicons name="call" size={16} color={Colors.primary.main} />
                <Text style={styles.detailText}>{patient.phone}</Text>
              </View>
            )}
            {patient.email && (
              <View style={styles.detailItem}>
                <Ionicons name="mail" size={16} color={Colors.primary.main} />
                <Text style={styles.detailText}>{patient.email}</Text>
              </View>
            )}
            {patient.blood_group && (
              <View style={styles.detailItem}>
                <Ionicons name="water" size={16} color={Colors.status.error} />
                <Text style={styles.detailText}>Blood Group: {patient.blood_group}</Text>
              </View>
            )}
          </View>

          {patient.allergies?.length > 0 && (
            <View style={styles.allergiesSection}>
              <Text style={styles.allergyLabel}>Allergies</Text>
              <View style={styles.allergyChips}>
                {patient.allergies.map((a: string, i: number) => (
                  <View key={i} style={styles.allergyChip}>
                    <Text style={styles.allergyChipText}>{a}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {patient.medical_history_notes && (
            <View style={styles.notesSection}>
              <Text style={styles.notesLabel}>Medical History Notes</Text>
              <Text style={styles.notesText}>{patient.medical_history_notes}</Text>
            </View>
          )}
        </View>

        {/* Consultation History */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Consultation History ({consultations.length})</Text>
        </View>

        {consultations.length > 0 ? (
          consultations.map((c, i) => (
            <TouchableOpacity
              key={i}
              testID={`patient-consultation-${i}`}
              style={styles.consultCard}
              onPress={() => router.push(`/consultation/${c.consultation_id}`)}
              activeOpacity={0.7}
            >
              <View style={styles.consultLeft}>
                <View style={[styles.statusDot, { backgroundColor: c.status === 'completed' ? Colors.status.success : Colors.status.warning }]} />
                <View>
                  <Text style={styles.consultDate}>{new Date(c.created_at).toLocaleDateString()}</Text>
                  {c.clinical_record?.chief_complaint && (
                    <Text style={styles.consultComplaint} numberOfLines={1}>{c.clinical_record.chief_complaint}</Text>
                  )}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.text.tertiary} />
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyConsult}>
            <Text style={styles.emptyText}>No consultations yet</Text>
          </View>
        )}

        {/* New Consultation */}
        <TouchableOpacity
          testID="new-consult-for-patient-btn"
          style={styles.newConsultBtn}
          onPress={() => router.push('/consultation/new')}
          activeOpacity={0.7}
        >
          <Ionicons name="mic" size={20} color={Colors.primary.contrast} />
          <Text style={styles.newConsultBtnText}>New Consultation</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  backBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  profileCard: {
    backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.xl,
    alignItems: 'center', marginBottom: Spacing.xl, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  avatarLg: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.m },
  avatarText: { fontSize: FontSizes.xxxl, fontWeight: '700', color: Colors.primary.contrast },
  profileName: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary },
  profileSub: { fontSize: FontSizes.base, color: Colors.text.secondary, marginTop: 4 },
  detailsGrid: { width: '100%', marginTop: Spacing.l, gap: Spacing.s },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  detailText: { fontSize: FontSizes.sm, color: Colors.text.secondary },
  allergiesSection: { width: '100%', marginTop: Spacing.l },
  allergyLabel: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  allergyChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  allergyChip: { backgroundColor: Colors.status.error + '10', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full },
  allergyChipText: { fontSize: FontSizes.xs, color: Colors.status.error, fontWeight: '500' },
  notesSection: { width: '100%', marginTop: Spacing.l },
  notesLabel: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.xs },
  notesText: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 20 },
  sectionHeader: { marginBottom: Spacing.m },
  sectionTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  consultCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l,
    marginBottom: Spacing.s, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  consultLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, flex: 1 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  consultDate: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  consultComplaint: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
  emptyConsult: { alignItems: 'center', padding: Spacing.xl },
  emptyText: { fontSize: FontSizes.sm, color: Colors.text.tertiary },
  newConsultBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s,
    backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l, marginTop: Spacing.l,
  },
  newConsultBtnText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.contrast },
});
