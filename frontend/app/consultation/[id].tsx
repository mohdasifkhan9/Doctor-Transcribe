import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

const SEVERITY_COLORS: Record<string, { bg: string; text: string; icon: string }> = {
  mild: { bg: '#10b98120', text: '#10b981', icon: 'checkmark-circle' },
  moderate: { bg: '#f59e0b20', text: '#f59e0b', icon: 'alert-circle' },
  severe: { bg: '#ef444420', text: '#ef4444', icon: 'warning' },
  emergency: { bg: '#dc262620', text: '#dc2626', icon: 'flash' },
};

export default function ConsultationDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [consultation, setConsultation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [smartRxResult, setSmartRxResult] = useState<any>(null);
  const [checkingRx, setCheckingRx] = useState(false);

  useEffect(() => { fetchConsultation(); }, [id]);

  const fetchConsultation = async () => {
    try {
      const res = await apiFetch(`/api/consultations/${id}`);
      if (res.ok) setConsultation(await res.json());
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const generatePrescription = async () => {
    try {
      const res = await apiFetch('/api/ai/generate-prescription', {
        method: 'POST',
        body: JSON.stringify({ consultation_id: id }),
      });
      if (res.ok) fetchConsultation();
    } catch (e) { console.error(e); }
  };

  const checkSmartPrescription = async () => {
    if (!consultation?.clinical_record?.prescription?.length) return;
    setCheckingRx(true);
    try {
      const res = await apiFetch('/api/ai/smart-prescription', {
        method: 'POST',
        body: JSON.stringify({
          medications: consultation.clinical_record.prescription,
          patient_id: consultation.patient_id,
        }),
      });
      if (res.ok) setSmartRxResult(await res.json());
    } catch (e) { console.error(e); }
    finally { setCheckingRx(false); }
  };

  if (loading) {
    return <SafeAreaView style={styles.container}><ActivityIndicator size="large" color={Colors.primary.main} style={{ marginTop: 100 }} /></SafeAreaView>;
  }

  if (!consultation) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}><Ionicons name="arrow-back" size={24} color={Colors.text.primary} /></TouchableOpacity>
          <Text style={styles.headerTitle}>Not Found</Text>
          <View style={{ width: 44 }} />
        </View>
      </SafeAreaView>
    );
  }

  const cr = consultation.clinical_record;
  const severity = cr?.severity || null;
  const severityConfig = severity ? (SEVERITY_COLORS[severity] || SEVERITY_COLORS.moderate) : null;
  const redFlags = cr?.red_flags || [];
  const differentials = cr?.differential_diagnoses || [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Consultation</Text>
          <View style={[styles.statusBadge, { backgroundColor: consultation.status === 'completed' ? Colors.status.success + '15' : Colors.status.warning + '15' }]}>
            <Text style={[styles.statusText, { color: consultation.status === 'completed' ? Colors.status.success : Colors.status.warning }]}>
              {consultation.status === 'completed' ? 'Done' : 'Active'}
            </Text>
          </View>
        </View>

        {/* Patient Info Card */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <View style={styles.infoItem}><Text style={styles.infoLabel}>Patient</Text><Text style={styles.infoValue}>{consultation.patient_name || 'Unknown'}</Text></View>
            <View style={styles.infoItem}><Text style={styles.infoLabel}>Date</Text><Text style={styles.infoValue}>{new Date(consultation.created_at).toLocaleDateString()}</Text></View>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoItem}><Text style={styles.infoLabel}>Language</Text><Text style={styles.infoValue}>{consultation.language?.toUpperCase() || 'EN'}</Text></View>
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>Consent</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={consultation.consent_given ? 'checkmark-circle' : 'close-circle'} size={16}
                  color={consultation.consent_given ? Colors.status.success : Colors.status.error} />
                <Text style={styles.infoValue}>{consultation.consent_given ? 'Given' : 'Pending'}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Severity Banner */}
        {severityConfig && (
          <View testID="severity-banner" style={[styles.severityBanner, { backgroundColor: severityConfig.bg }]}>
            <Ionicons name={severityConfig.icon as any} size={22} color={severityConfig.text} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.severityTitle, { color: severityConfig.text }]}>
                Severity: {severity!.charAt(0).toUpperCase() + severity!.slice(1)}
              </Text>
              {cr?.severity_reasoning && <Text style={[styles.severityReason, { color: severityConfig.text }]}>{cr.severity_reasoning}</Text>}
            </View>
          </View>
        )}

        {/* Red Flags */}
        {redFlags.length > 0 && (
          <View testID="red-flags-section" style={styles.redFlagSection}>
            <View style={styles.redFlagHeader}>
              <Ionicons name="warning" size={18} color="#dc2626" />
              <Text style={styles.redFlagTitle}>Red Flag Alerts</Text>
            </View>
            {redFlags.map((flag: any, i: number) => (
              <View key={i} style={styles.redFlagItem}>
                <View style={[styles.urgencyDot, { backgroundColor: flag.urgency === 'immediate' ? '#dc2626' : flag.urgency === 'urgent' ? '#f59e0b' : '#3b82f6' }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.redFlagText}>{flag.flag}</Text>
                  <Text style={styles.urgencyLabel}>{flag.urgency?.toUpperCase()}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Differential Diagnoses */}
        {differentials.length > 0 && (
          <View testID="differential-diagnoses" style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="analytics" size={18} color={Colors.primary.main} />
              <Text style={styles.sectionTitle}>Differential Diagnoses</Text>
            </View>
            {differentials.map((dx: any, i: number) => (
              <View key={i} style={styles.dxCard}>
                <View style={styles.dxRow}>
                  <Text style={styles.dxName}>{dx.condition}</Text>
                  <View style={styles.confBadge}><Text style={styles.confText}>{dx.confidence}%</Text></View>
                </View>
                <Text style={styles.dxReason}>{dx.reasoning}</Text>
                {dx.icd_code && <Text style={styles.icdText}>ICD: {dx.icd_code}</Text>}
                <View style={styles.confBar}><View style={[styles.confFill, { width: `${dx.confidence}%`, backgroundColor: dx.confidence > 70 ? Colors.status.success : dx.confidence > 40 ? Colors.status.warning : Colors.text.tertiary }]} /></View>
              </View>
            ))}
          </View>
        )}

        {/* Transcript */}
        {consultation.transcript && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}><Ionicons name="chatbubble-ellipses" size={18} color={Colors.primary.main} /><Text style={styles.sectionTitle}>Transcript</Text></View>
            <Text style={styles.sectionContent}>{consultation.transcript}</Text>
          </View>
        )}

        {/* Clinical Record Sections */}
        {cr && (
          <>
            <Section icon="alert-circle" title="Chief Complaint" content={cr.chief_complaint} />
            <Section icon="time" title="History of Present Illness" content={cr.history_of_present_illness} />
            <Section icon="folder" title="Past Medical History" content={cr.past_medical_history} />
            <Section icon="search" title="Examination Findings" content={cr.examination_findings} />
            <Section icon="medkit" title="Diagnosis" content={cr.diagnosis} />

            {cr.prescription?.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}><Ionicons name="medical" size={18} color={Colors.primary.main} /><Text style={styles.sectionTitle}>Prescription</Text></View>
                {cr.prescription.map((med: any, i: number) => (
                  <View key={i} style={styles.medItem}>
                    <Text style={styles.medName}>{med.medication || med.name}</Text>
                    <Text style={styles.medDetail}>{med.dosage} | {med.frequency} | {med.duration}</Text>
                  </View>
                ))}
              </View>
            )}

            <Section icon="calendar" title="Follow-up" content={cr.follow_up} />
            <Section icon="reader" title="Additional Notes" content={cr.additional_notes} />
          </>
        )}

        {/* Smart Rx Check */}
        {checkingRx && (
          <View style={styles.processingCard}>
            <ActivityIndicator size="small" color={Colors.primary.main} />
            <Text style={styles.processingText}>Analyzing prescription safety...</Text>
          </View>
        )}

        {smartRxResult && <SmartRxCard result={smartRxResult} />}

        {/* Actions */}
        {cr && (
          <View style={styles.actionsSection}>
            <TouchableOpacity testID="gen-prescription-btn" style={styles.actionBtn} onPress={generatePrescription} activeOpacity={0.7}>
              <Ionicons name="document" size={20} color={Colors.primary.contrast} />
              <Text style={styles.actionBtnText}>Generate Prescription</Text>
            </TouchableOpacity>

            {cr.prescription?.length > 0 && !smartRxResult && (
              <TouchableOpacity testID="smart-rx-check-btn" style={styles.secondaryActionBtn}
                onPress={checkSmartPrescription} disabled={checkingRx} activeOpacity={0.7}>
                <Ionicons name="shield-checkmark" size={20} color={Colors.primary.main} />
                <Text style={styles.secondaryActionText}>Smart Prescription Check</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ icon, title, content }: { icon: string; title: string; content: string }) {
  if (!content) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}><Ionicons name={icon as any} size={18} color={Colors.primary.main} /><Text style={styles.sectionTitle}>{title}</Text></View>
      <Text style={styles.sectionContent}>{content}</Text>
    </View>
  );
}

function SmartRxCard({ result }: { result: any }) {
  return (
    <View testID="smart-rx-card" style={smartStyles.card}>
      <View style={smartStyles.header}>
        <Ionicons name="shield-checkmark" size={18} color={Colors.primary.main} />
        <Text style={smartStyles.headerTitle}>Smart Rx Analysis</Text>
        {result.overall_safety_score !== undefined && (
          <View style={[smartStyles.scoreBadge, { backgroundColor: result.overall_safety_score > 70 ? Colors.status.success + '20' : Colors.status.warning + '20' }]}>
            <Text style={[smartStyles.scoreText, { color: result.overall_safety_score > 70 ? Colors.status.success : Colors.status.warning }]}>{result.overall_safety_score}/100</Text>
          </View>
        )}
      </View>

      {result.drug_interactions?.map((int_: any, i: number) => (
        <View key={`int-${i}`} style={[smartStyles.alert, { borderLeftColor: int_.severity === 'severe' || int_.severity === 'contraindicated' ? '#dc2626' : '#f59e0b' }]}>
          <Text style={smartStyles.alertTitle}>{int_.drug1} + {int_.drug2} ({int_.severity})</Text>
          <Text style={smartStyles.alertDesc}>{int_.description}</Text>
        </View>
      ))}

      {result.allergy_alerts?.map((a: any, i: number) => (
        <View key={`al-${i}`} style={[smartStyles.alert, { borderLeftColor: '#dc2626' }]}>
          <Text style={smartStyles.alertTitle}>Allergy: {a.medication} - {a.allergen}</Text>
          <Text style={smartStyles.alertDesc}>{a.recommendation}</Text>
        </View>
      ))}

      {result.dose_recommendations?.map((d: any, i: number) => (
        <View key={`dose-${i}`} style={[smartStyles.doseItem, { borderLeftColor: d.is_appropriate ? Colors.status.success : Colors.status.warning }]}>
          <View style={smartStyles.doseRow}>
            <Text style={smartStyles.doseMed}>{d.medication}</Text>
            <Ionicons name={d.is_appropriate ? 'checkmark-circle' : 'alert-circle'} size={16} color={d.is_appropriate ? Colors.status.success : Colors.status.warning} />
          </View>
          <Text style={smartStyles.doseText}>Recommended: {d.recommended_dose}</Text>
        </View>
      ))}

      {result.generic_alternatives?.map((g: any, i: number) => (
        <View key={`gen-${i}`} style={smartStyles.genericItem}>
          <Text style={smartStyles.genericBrand}>{g.brand_medication}</Text>
          <Ionicons name="arrow-forward" size={12} color={Colors.text.tertiary} />
          <Text style={smartStyles.genericName}>{g.generic_name}</Text>
          {g.estimated_savings && <Text style={smartStyles.savings}>({g.estimated_savings})</Text>}
        </View>
      ))}
    </View>
  );
}

const smartStyles = StyleSheet.create({
  card: { backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.primary.main + '30' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.m },
  headerTitle: { flex: 1, fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary },
  scoreBadge: { paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.full },
  scoreText: { fontSize: FontSizes.xs, fontWeight: '700' },
  alert: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s, borderLeftWidth: 3 },
  alertTitle: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  alertDesc: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: 2 },
  doseItem: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s, borderLeftWidth: 3 },
  doseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  doseMed: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  doseText: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: 2 },
  genericItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: Colors.status.success + '08', borderRadius: Radius.m, padding: Spacing.s, marginBottom: Spacing.xs },
  genericBrand: { fontSize: FontSizes.xs, color: Colors.text.secondary, textDecorationLine: 'line-through' },
  genericName: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.status.success },
  savings: { fontSize: 10, color: Colors.status.success },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  backBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  statusBadge: { paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full },
  statusText: { fontSize: FontSizes.xs, fontWeight: '600' },
  infoCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.l, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  infoRow: { flexDirection: 'row', marginBottom: Spacing.m },
  infoItem: { flex: 1 },
  infoLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginBottom: 2 },
  infoValue: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  severityBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m },
  severityTitle: { fontSize: FontSizes.sm, fontWeight: '700' },
  severityReason: { fontSize: FontSizes.xs, marginTop: 2, opacity: 0.8 },
  redFlagSection: { backgroundColor: '#dc262608', borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m, borderWidth: 1, borderColor: '#dc262620' },
  redFlagHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.m },
  redFlagTitle: { fontSize: FontSizes.sm, fontWeight: '700', color: '#dc2626' },
  redFlagItem: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.s, marginBottom: Spacing.s },
  urgencyDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  redFlagText: { fontSize: FontSizes.sm, color: Colors.text.primary, fontWeight: '500' },
  urgencyLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginTop: 2 },
  section: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.s },
  sectionTitle: { fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary },
  sectionContent: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 22 },
  dxCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  dxRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dxName: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  confBadge: { backgroundColor: Colors.primary.main + '15', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  confText: { fontSize: FontSizes.xs, fontWeight: '700', color: Colors.primary.main },
  dxReason: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: 4 },
  icdText: { fontSize: 10, color: Colors.text.tertiary, marginTop: 2 },
  confBar: { height: 4, backgroundColor: Colors.border.light, borderRadius: 2, marginTop: Spacing.s },
  confFill: { height: 4, borderRadius: 2 },
  medItem: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  medName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  medDetail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
  processingCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, backgroundColor: Colors.primary.main + '08', borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m },
  processingText: { fontSize: FontSizes.sm, color: Colors.primary.main, fontWeight: '500' },
  actionsSection: { marginTop: Spacing.m, gap: Spacing.s },
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l },
  actionBtnText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.contrast },
  secondaryActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.background.paper, borderRadius: Radius.l, paddingVertical: Spacing.l, borderWidth: 1, borderColor: Colors.border.light },
  secondaryActionText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.main },
});
