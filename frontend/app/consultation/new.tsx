import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert,
  ActivityIndicator, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import { Colors, Spacing, FontSizes, Radius, Shadows, LANGUAGES } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

const SEVERITY_COLORS: Record<string, { bg: string; text: string; icon: string }> = {
  mild: { bg: '#10b98120', text: '#10b981', icon: 'checkmark-circle' },
  moderate: { bg: '#f59e0b20', text: '#f59e0b', icon: 'alert-circle' },
  severe: { bg: '#ef444420', text: '#ef4444', icon: 'warning' },
  emergency: { bg: '#dc262620', text: '#dc2626', icon: 'flash' },
};

export default function NewConsultationScreen() {
  const router = useRouter();
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [selectedLang, setSelectedLang] = useState('en');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [transcribing, setTranscribing] = useState(false);
  const [clinicalRecord, setClinicalRecord] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [consultationId, setConsultationId] = useState<string | null>(null);
  const [step, setStep] = useState<'setup' | 'record' | 'review'>('setup');
  const [selectedDiagnosis, setSelectedDiagnosis] = useState<number>(0);
  const [smartRxResult, setSmartRxResult] = useState<any>(null);
  const [checkingRx, setCheckingRx] = useState(false);
  const durationInterval = useRef<any>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  useEffect(() => {
    fetchPatients();
    return () => {
      if (durationInterval.current) clearInterval(durationInterval.current);
    };
  }, []);

  useEffect(() => {
    if (recorderState.isRecording) {
      setRecordingDuration(Math.round(recorderState.durationMillis / 1000));
    }
  }, [recorderState.durationMillis, recorderState.isRecording]);

  const fetchPatients = async () => {
    try {
      const res = await apiFetch('/api/patients');
      if (res.ok) {
        const data = await res.json();
        // Handle both old array format and new paginated format
        setPatients(Array.isArray(data) ? data : (data.data || []));
      }
    } catch (e) { console.error(e); }
  };

  const startConsultation = async () => {
    if (!selectedPatient) { Alert.alert('Error', 'Please select a patient'); return; }
    if (!consentGiven) { Alert.alert('Consent Required', 'Patient consent is required to proceed'); return; }
    try {
      const res = await apiFetch('/api/consultations', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: selectedPatient.patient_id,
          language: selectedLang,
          consent_given: consentGiven,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setConsultationId(data.consultation_id);
        setStep('record');
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Required', 'Microphone access is needed');
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
      setRecordingDuration(0);
    } catch (e) {
      Alert.alert('Error', 'Failed to start recording');
      console.error(e);
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      setIsRecording(false);
      const uri = recorder.uri;
      if (uri) await transcribeAudio(uri);
    } catch (e) {
      console.error('Stop recording error:', e);
      setIsRecording(false);
    }
  };

  const transcribeAudio = async (uri: string) => {
    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append('audio', { uri, type: 'audio/m4a', name: 'recording.m4a' } as any);
      formData.append('language', selectedLang === 'auto' ? 'en' : selectedLang);
      const res = await apiFetch('/api/ai/transcribe', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        setTranscript(prev => prev ? `${prev}\n${data.transcript}` : data.transcript);
        if (consultationId) {
          await apiFetch(`/api/consultations/${consultationId}`, {
            method: 'PUT',
            body: JSON.stringify({ transcript: transcript ? `${transcript}\n${data.transcript}` : data.transcript }),
          });
        }
      } else {
        const err = await res.json();
        Alert.alert('Transcription Error', err.detail || 'Failed');
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setTranscribing(false); }
  };

  const generateClinicalRecord = async () => {
    if (!transcript) { Alert.alert('Error', 'No transcript available'); return; }
    setGenerating(true);
    try {
      const res = await apiFetch('/api/ai/generate-clinical-record', {
        method: 'POST',
        body: JSON.stringify({ transcript, language: selectedLang, patient_info: selectedPatient }),
      });
      if (res.ok) {
        const data = await res.json();
        setClinicalRecord(data.clinical_record);
        if (consultationId) {
          await apiFetch(`/api/consultations/${consultationId}`, {
            method: 'PUT',
            body: JSON.stringify({ transcript, clinical_record: data.clinical_record, status: 'completed' }),
          });
        }
        setStep('review');
        // Auto-check smart prescription if medications exist
        if (data.clinical_record?.prescription?.length > 0) {
          checkSmartPrescription(data.clinical_record.prescription);
        }
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setGenerating(false); }
  };

  const checkSmartPrescription = async (medications: any[]) => {
    setCheckingRx(true);
    try {
      const res = await apiFetch('/api/ai/smart-prescription', {
        method: 'POST',
        body: JSON.stringify({
          medications,
          patient_id: selectedPatient?.patient_id,
          patient_info: selectedPatient,
        }),
      });
      if (res.ok) setSmartRxResult(await res.json());
    } catch (e) { console.error(e); }
    finally { setCheckingRx(false); }
  };

  const generatePrescription = async () => {
    if (!consultationId) return;
    try {
      const res = await apiFetch('/api/ai/generate-prescription', {
        method: 'POST',
        body: JSON.stringify({ consultation_id: consultationId }),
      });
      if (res.ok) {
        Alert.alert('Success', 'Prescription generated');
        router.push(`/consultation/${consultationId}`);
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const formatDuration = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
  const langName = LANGUAGES.find(l => l.code === selectedLang)?.nativeName || 'English';

  // ========= SETUP STEP =========
  if (step === 'setup') {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="close" size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>New Consultation</Text>
            <View style={{ width: 44 }} />
          </View>

          <Text style={styles.label}>Select Patient</Text>
          <TouchableOpacity testID="select-patient-btn" style={styles.pickerBtn} onPress={() => setShowPatientPicker(!showPatientPicker)} activeOpacity={0.7}>
            <Ionicons name="person" size={20} color={selectedPatient ? Colors.primary.main : Colors.text.tertiary} />
            <Text style={[styles.pickerText, selectedPatient && styles.pickerTextSelected]}>{selectedPatient ? selectedPatient.name : 'Choose a patient...'}</Text>
            <Ionicons name={showPatientPicker ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.text.tertiary} />
          </TouchableOpacity>
          {showPatientPicker && (
            <View style={styles.pickerDropdown}>
              {patients.length === 0 ? (
                <TouchableOpacity style={styles.pickerItem} onPress={() => router.push('/patient/new')}>
                  <Ionicons name="add-circle" size={20} color={Colors.primary.main} />
                  <Text style={[styles.pickerItemText, { color: Colors.primary.main }]}>Add New Patient</Text>
                </TouchableOpacity>
              ) : (
                patients.map(p => (
                  <TouchableOpacity key={p.patient_id} style={[styles.pickerItem, selectedPatient?.patient_id === p.patient_id && styles.pickerItemSelected]}
                    onPress={() => { setSelectedPatient(p); setShowPatientPicker(false); }}>
                    <Text style={styles.pickerItemText}>{p.name} - {p.age}y, {p.gender}</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          <Text style={[styles.label, { marginTop: Spacing.xl }]}>Conversation Language</Text>
          <TouchableOpacity testID="select-language-btn" style={styles.pickerBtn} onPress={() => setShowLangPicker(!showLangPicker)} activeOpacity={0.7}>
            <Ionicons name="language" size={20} color={Colors.primary.main} />
            <Text style={[styles.pickerText, styles.pickerTextSelected]}>{langName}</Text>
            <Ionicons name={showLangPicker ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.text.tertiary} />
          </TouchableOpacity>
          {showLangPicker && (
            <View style={styles.pickerDropdown}>
              {LANGUAGES.map(l => (
                <TouchableOpacity key={l.code} style={[styles.pickerItem, selectedLang === l.code && styles.pickerItemSelected]}
                  onPress={() => { setSelectedLang(l.code); setShowLangPicker(false); }}>
                  <Text style={styles.pickerItemText}>{l.nativeName} ({l.name})</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.consentCard}>
            <TouchableOpacity testID="consent-checkbox" style={styles.consentRow} onPress={() => setConsentGiven(!consentGiven)} activeOpacity={0.7}>
              <View style={[styles.checkbox, consentGiven && styles.checkboxChecked]}>
                {consentGiven && <Ionicons name="checkmark" size={16} color={Colors.primary.contrast} />}
              </View>
              <Text style={styles.consentText}>Patient has given consent for recording and AI analysis</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity testID="start-consultation-btn" style={[styles.startBtn, (!selectedPatient || !consentGiven) && styles.startBtnDisabled]}
            onPress={startConsultation} disabled={!selectedPatient || !consentGiven} activeOpacity={0.7}>
            <Ionicons name="mic" size={24} color={Colors.primary.contrast} />
            <Text style={styles.startBtnText}>Start Consultation</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ========= RECORD STEP =========
  if (step === 'record') {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <TouchableOpacity testID="back-from-record" onPress={() => { if (transcript) setStep('review'); else router.back(); }} style={styles.backBtn}>
              <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Recording</Text>
            <Text style={styles.langBadgeText}>{langName}</Text>
          </View>

          <View style={styles.patientInfo}>
            <Text style={styles.patientLabel}>Patient:</Text>
            <Text style={styles.patientName}>{selectedPatient?.name}</Text>
          </View>

          <View style={styles.recordingSection}>
            <View style={[styles.micCircle, isRecording && styles.micCircleActive]}>
              <TouchableOpacity testID={isRecording ? 'stop-recording-btn' : 'start-recording-btn'}
                style={[styles.micButton, isRecording && styles.micButtonActive]}
                onPress={isRecording ? stopRecording : startRecording} activeOpacity={0.7}>
                <Ionicons name={isRecording ? 'stop' : 'mic'} size={40} color={Colors.primary.contrast} />
              </TouchableOpacity>
            </View>
            <Text style={styles.durationText}>{formatDuration(recordingDuration)}</Text>
            <Text style={styles.recordingHint}>{isRecording ? 'Recording... Tap to stop' : 'Tap to start recording'}</Text>
          </View>

          {transcribing && (
            <View style={styles.processingCard}>
              <ActivityIndicator size="small" color={Colors.primary.main} />
              <Text style={styles.processingText}>Transcribing audio with AI...</Text>
            </View>
          )}

          {transcript ? (
            <View style={styles.transcriptCard}>
              <View style={styles.transcriptHeader}>
                <Text style={styles.transcriptTitle}>Transcript</Text>
                <Ionicons name="document-text" size={18} color={Colors.primary.main} />
              </View>
              <Text style={styles.transcriptText}>{transcript}</Text>
            </View>
          ) : null}

          {transcript && !isRecording && (
            <View style={styles.actionRow}>
              <TouchableOpacity testID="record-more-btn" style={styles.secondaryBtn} onPress={startRecording} activeOpacity={0.7}>
                <Ionicons name="mic" size={20} color={Colors.primary.main} />
                <Text style={styles.secondaryBtnText}>Record More</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="generate-record-btn" style={styles.primaryBtn} onPress={generateClinicalRecord} disabled={generating} activeOpacity={0.7}>
                {generating ? <ActivityIndicator size="small" color={Colors.primary.contrast} /> : (
                  <><Ionicons name="sparkles" size={20} color={Colors.primary.contrast} /><Text style={styles.primaryBtnText}>Generate Record</Text></>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ========= REVIEW STEP =========
  const severity = clinicalRecord?.severity || 'moderate';
  const severityConfig = SEVERITY_COLORS[severity] || SEVERITY_COLORS.moderate;
  const redFlags = clinicalRecord?.red_flags || [];
  const differentials = clinicalRecord?.differential_diagnoses || [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-from-review" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>AI Analysis</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Severity Banner */}
        <View testID="severity-banner" style={[styles.severityBanner, { backgroundColor: severityConfig.bg }]}>
          <Ionicons name={severityConfig.icon as any} size={24} color={severityConfig.text} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.severityTitle, { color: severityConfig.text }]}>
              Severity: {severity.charAt(0).toUpperCase() + severity.slice(1)}
            </Text>
            {clinicalRecord?.severity_reasoning && (
              <Text style={[styles.severityReason, { color: severityConfig.text }]}>{clinicalRecord.severity_reasoning}</Text>
            )}
          </View>
        </View>

        {/* Red Flag Alerts */}
        {redFlags.length > 0 && (
          <View testID="red-flags-section" style={styles.redFlagSection}>
            <View style={styles.redFlagHeader}>
              <Ionicons name="warning" size={20} color="#dc2626" />
              <Text style={styles.redFlagTitle}>Red Flag Alerts ({redFlags.length})</Text>
            </View>
            {redFlags.map((flag: any, i: number) => (
              <View key={i} style={styles.redFlagItem}>
                <View style={[styles.urgencyDot, { backgroundColor: flag.urgency === 'immediate' ? '#dc2626' : flag.urgency === 'urgent' ? '#f59e0b' : '#3b82f6' }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.redFlagText}>{flag.flag}</Text>
                  <Text style={styles.urgencyLabel}>{flag.urgency?.toUpperCase()} {flag.action ? `• ${flag.action}` : ''}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Differential Diagnoses */}
        {differentials.length > 0 && (
          <View testID="differential-diagnoses-section" style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <Ionicons name="analytics" size={18} color={Colors.primary.main} />
              <Text style={styles.sectionTitleText}>Differential Diagnoses</Text>
            </View>
            <Text style={styles.sectionSubtext}>Select the most likely diagnosis:</Text>
            {differentials.map((dx: any, i: number) => (
              <TouchableOpacity key={i} testID={`differential-${i}`}
                style={[styles.dxCard, selectedDiagnosis === i && styles.dxCardSelected]}
                onPress={() => setSelectedDiagnosis(i)} activeOpacity={0.7}>
                <View style={styles.dxHeader}>
                  <View style={[styles.radioBtn, selectedDiagnosis === i && styles.radioBtnSelected]}>
                    {selectedDiagnosis === i && <View style={styles.radioDot} />}
                  </View>
                  <Text style={[styles.dxName, selectedDiagnosis === i && styles.dxNameSelected]}>{dx.condition}</Text>
                  <View style={styles.confidenceBadge}>
                    <Text style={styles.confidenceText}>{dx.confidence}%</Text>
                  </View>
                </View>
                <Text style={styles.dxReasoning}>{dx.reasoning}</Text>
                {dx.icd_code && <Text style={styles.icdCode}>ICD: {dx.icd_code}</Text>}
                {/* Confidence bar */}
                <View style={styles.confidenceBar}>
                  <View style={[styles.confidenceFill, { width: `${dx.confidence}%`, backgroundColor: dx.confidence > 70 ? Colors.status.success : dx.confidence > 40 ? Colors.status.warning : Colors.text.tertiary }]} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Chief Complaint & Clinical Sections */}
        {clinicalRecord && (
          <>
            <RecordSection icon="alert-circle" title="Chief Complaint" content={clinicalRecord.chief_complaint} />
            <RecordSection icon="time" title="History of Present Illness" content={clinicalRecord.history_of_present_illness} />
            <RecordSection icon="folder" title="Past Medical History" content={clinicalRecord.past_medical_history} />
            <RecordSection icon="search" title="Examination Findings" content={clinicalRecord.examination_findings} />
            <RecordSection icon="medkit" title="Primary Diagnosis" content={clinicalRecord.diagnosis} />

            {/* Prescription with Smart Rx */}
            {clinicalRecord.prescription?.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Ionicons name="medical" size={18} color={Colors.primary.main} />
                  <Text style={styles.sectionTitleText}>Prescription</Text>
                </View>
                {clinicalRecord.prescription.map((med: any, i: number) => (
                  <View key={i} style={styles.medCard}>
                    <Text style={styles.medName}>{med.medication || med.name}</Text>
                    <Text style={styles.medDetail}>{med.dosage} | {med.frequency} | {med.duration}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Smart Rx Analysis */}
            {checkingRx && (
              <View style={styles.processingCard}>
                <ActivityIndicator size="small" color={Colors.primary.main} />
                <Text style={styles.processingText}>Checking drug interactions & safety...</Text>
              </View>
            )}

            {smartRxResult && <SmartRxResults result={smartRxResult} />}

            <RecordSection icon="calendar" title="Follow-up" content={clinicalRecord.follow_up} />
            <RecordSection icon="reader" title="Additional Notes" content={clinicalRecord.additional_notes} />
          </>
        )}

        {/* Actions */}
        <View style={styles.actionRow}>
          <TouchableOpacity testID="generate-prescription-btn" style={styles.primaryBtn} onPress={generatePrescription} activeOpacity={0.7}>
            <Ionicons name="document" size={20} color={Colors.primary.contrast} />
            <Text style={styles.primaryBtnText}>Generate Prescription</Text>
          </TouchableOpacity>
        </View>

        {!smartRxResult && clinicalRecord?.prescription?.length > 0 && (
          <TouchableOpacity testID="check-smart-rx-btn" style={styles.secondaryBtn}
            onPress={() => checkSmartPrescription(clinicalRecord.prescription)} disabled={checkingRx} activeOpacity={0.7}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.primary.main} />
            <Text style={styles.secondaryBtnText}>Run Smart Prescription Check</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity testID="view-consultation-btn" style={[styles.secondaryBtn, { marginTop: Spacing.s }]}
          onPress={() => consultationId && router.push(`/consultation/${consultationId}`)} activeOpacity={0.7}>
          <Text style={styles.secondaryBtnText}>View Full Consultation</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function SmartRxResults({ result }: { result: any }) {
  const hasInteractions = result.drug_interactions?.length > 0;
  const hasAllergyAlerts = result.allergy_alerts?.length > 0;
  const hasDoseRecs = result.dose_recommendations?.length > 0;
  const hasGenerics = result.generic_alternatives?.length > 0;

  return (
    <View testID="smart-rx-results" style={rxStyles.container}>
      <View style={rxStyles.header}>
        <Ionicons name="shield-checkmark" size={20} color={Colors.primary.main} />
        <Text style={rxStyles.headerTitle}>Smart Prescription Analysis</Text>
        {result.overall_safety_score !== undefined && (
          <View style={[rxStyles.scoreBadge, { backgroundColor: result.overall_safety_score > 70 ? Colors.status.success + '20' : result.overall_safety_score > 40 ? Colors.status.warning + '20' : Colors.status.error + '20' }]}>
            <Text style={[rxStyles.scoreText, { color: result.overall_safety_score > 70 ? Colors.status.success : result.overall_safety_score > 40 ? Colors.status.warning : Colors.status.error }]}>
              {result.overall_safety_score}/100
            </Text>
          </View>
        )}
      </View>

      {/* Drug Interactions */}
      {hasInteractions && (
        <View style={rxStyles.section}>
          <View style={rxStyles.sectionHeader}>
            <Ionicons name="git-compare" size={16} color={Colors.status.error} />
            <Text style={rxStyles.sectionTitle}>Drug Interactions ({result.drug_interactions.length})</Text>
          </View>
          {result.drug_interactions.map((int_: any, i: number) => (
            <View key={i} style={[rxStyles.alertCard, { borderLeftColor: int_.severity === 'contraindicated' || int_.severity === 'severe' ? '#dc2626' : int_.severity === 'moderate' ? '#f59e0b' : '#3b82f6' }]}>
              <Text style={rxStyles.alertTitle}>{int_.drug1} + {int_.drug2}</Text>
              <View style={[rxStyles.severityTag, { backgroundColor: int_.severity === 'contraindicated' || int_.severity === 'severe' ? '#dc262615' : '#f59e0b15' }]}>
                <Text style={[rxStyles.severityTagText, { color: int_.severity === 'contraindicated' || int_.severity === 'severe' ? '#dc2626' : '#f59e0b' }]}>{int_.severity?.toUpperCase()}</Text>
              </View>
              <Text style={rxStyles.alertDesc}>{int_.description}</Text>
              {int_.recommendation && <Text style={rxStyles.alertRec}>Recommendation: {int_.recommendation}</Text>}
            </View>
          ))}
        </View>
      )}

      {/* Allergy Alerts */}
      {hasAllergyAlerts && (
        <View style={rxStyles.section}>
          <View style={rxStyles.sectionHeader}>
            <Ionicons name="alert-circle" size={16} color="#dc2626" />
            <Text style={[rxStyles.sectionTitle, { color: '#dc2626' }]}>Allergy Alerts ({result.allergy_alerts.length})</Text>
          </View>
          {result.allergy_alerts.map((alert: any, i: number) => (
            <View key={i} style={[rxStyles.alertCard, { borderLeftColor: '#dc2626' }]}>
              <Text style={rxStyles.alertTitle}>{alert.medication}</Text>
              <Text style={rxStyles.alertDesc}>Matches allergen: {alert.allergen} ({alert.severity})</Text>
              {alert.recommendation && <Text style={rxStyles.alertRec}>{alert.recommendation}</Text>}
            </View>
          ))}
        </View>
      )}

      {/* Dose Recommendations */}
      {hasDoseRecs && (
        <View style={rxStyles.section}>
          <View style={rxStyles.sectionHeader}>
            <Ionicons name="flask" size={16} color={Colors.primary.main} />
            <Text style={rxStyles.sectionTitle}>Dose Recommendations</Text>
          </View>
          {result.dose_recommendations.map((rec: any, i: number) => (
            <View key={i} style={[rxStyles.doseCard, { borderLeftColor: rec.is_appropriate ? Colors.status.success : Colors.status.warning }]}>
              <View style={rxStyles.doseHeader}>
                <Text style={rxStyles.doseMed}>{rec.medication}</Text>
                <Ionicons name={rec.is_appropriate ? 'checkmark-circle' : 'alert-circle'} size={18}
                  color={rec.is_appropriate ? Colors.status.success : Colors.status.warning} />
              </View>
              <Text style={rxStyles.doseText}>Current: {rec.current_dose}</Text>
              <Text style={rxStyles.doseText}>Recommended: {rec.recommended_dose}</Text>
              {rec.adjustment_reason && <Text style={rxStyles.doseReason}>{rec.adjustment_reason}</Text>}
            </View>
          ))}
        </View>
      )}

      {/* Generic Alternatives */}
      {hasGenerics && (
        <View style={rxStyles.section}>
          <View style={rxStyles.sectionHeader}>
            <Ionicons name="swap-horizontal" size={16} color={Colors.status.success} />
            <Text style={rxStyles.sectionTitle}>Generic Alternatives</Text>
          </View>
          {result.generic_alternatives.map((alt: any, i: number) => (
            <View key={i} style={rxStyles.genericCard}>
              <View style={rxStyles.genericRow}>
                <Text style={rxStyles.genericBrand}>{alt.brand_medication}</Text>
                <Ionicons name="arrow-forward" size={14} color={Colors.text.tertiary} />
                <Text style={rxStyles.genericName}>{alt.generic_name}</Text>
              </View>
              {alt.estimated_savings && <Text style={rxStyles.savingsText}>Savings: {alt.estimated_savings}</Text>}
            </View>
          ))}
        </View>
      )}

      {/* Warnings */}
      {result.warnings?.length > 0 && (
        <View style={rxStyles.warnings}>
          {result.warnings.map((w: string, i: number) => (
            <Text key={i} style={rxStyles.warningText}>Warning: {w}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

function RecordSection({ icon, title, content }: { icon: string; title: string; content: string }) {
  if (!content) return null;
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeaderRow}>
        <Ionicons name={icon as any} size={18} color={Colors.primary.main} />
        <Text style={styles.sectionTitleText}>{title}</Text>
      </View>
      <Text style={styles.sectionContent}>{content}</Text>
    </View>
  );
}

const rxStyles = StyleSheet.create({
  container: { backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.primary.main + '30' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.l },
  headerTitle: { flex: 1, fontSize: FontSizes.base, fontWeight: '700', color: Colors.text.primary },
  scoreBadge: { paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full },
  scoreText: { fontSize: FontSizes.sm, fontWeight: '700' },
  section: { marginBottom: Spacing.l },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginBottom: Spacing.s },
  sectionTitle: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  alertCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s, borderLeftWidth: 3 },
  alertTitle: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  alertDesc: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: 4 },
  alertRec: { fontSize: FontSizes.xs, color: Colors.primary.main, marginTop: 4, fontWeight: '500' },
  severityTag: { alignSelf: 'flex-start', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s, marginTop: 4 },
  severityTagText: { fontSize: 10, fontWeight: '700' },
  doseCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s, borderLeftWidth: 3 },
  doseHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  doseMed: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  doseText: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: 2 },
  doseReason: { fontSize: FontSizes.xs, color: Colors.status.warning, marginTop: 4, fontStyle: 'italic' },
  genericCard: { backgroundColor: Colors.status.success + '08', borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  genericRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  genericBrand: { fontSize: FontSizes.sm, color: Colors.text.secondary, textDecorationLine: 'line-through' },
  genericName: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.status.success },
  savingsText: { fontSize: FontSizes.xs, color: Colors.status.success, marginTop: 4 },
  warnings: { marginTop: Spacing.s },
  warningText: { fontSize: FontSizes.xs, color: Colors.status.warning, marginBottom: 4 },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  backBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  label: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  pickerBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, borderWidth: 1, borderColor: Colors.border.light, gap: Spacing.s, ...Shadows.sm },
  pickerText: { flex: 1, fontSize: FontSizes.base, color: Colors.text.tertiary },
  pickerTextSelected: { color: Colors.text.primary, fontWeight: '500' },
  pickerDropdown: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, marginTop: Spacing.xs, borderWidth: 1, borderColor: Colors.border.light, ...Shadows.md, overflow: 'hidden' },
  pickerItem: { paddingHorizontal: Spacing.l, paddingVertical: Spacing.m, flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  pickerItemSelected: { backgroundColor: Colors.primary.main + '10' },
  pickerItemText: { fontSize: FontSizes.base, color: Colors.text.primary },
  consentCard: { backgroundColor: Colors.status.info + '08', borderRadius: Radius.l, padding: Spacing.l, marginTop: Spacing.xl, borderWidth: 1, borderColor: Colors.status.info + '20' },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.m },
  checkbox: { width: 24, height: 24, borderRadius: Radius.s, borderWidth: 2, borderColor: Colors.border.medium, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  checkboxChecked: { backgroundColor: Colors.primary.main, borderColor: Colors.primary.main },
  consentText: { flex: 1, fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 20 },
  startBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l, marginTop: Spacing.xl },
  startBtnDisabled: { opacity: 0.5 },
  startBtnText: { fontSize: FontSizes.lg, fontWeight: '600', color: Colors.primary.contrast },
  langBadgeText: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.primary.main, backgroundColor: Colors.primary.main + '10', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, overflow: 'hidden' },
  patientInfo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.xl },
  patientLabel: { fontSize: FontSizes.sm, color: Colors.text.tertiary },
  patientName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  recordingSection: { alignItems: 'center', paddingVertical: Spacing.xxl },
  micCircle: { width: 140, height: 140, borderRadius: 70, backgroundColor: Colors.primary.main + '10', justifyContent: 'center', alignItems: 'center' },
  micCircleActive: { backgroundColor: Colors.status.error + '15' },
  micButton: { width: 96, height: 96, borderRadius: 48, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', ...Shadows.md },
  micButtonActive: { backgroundColor: Colors.status.error },
  durationText: { fontSize: FontSizes.xxxl, fontWeight: '700', color: Colors.text.primary, marginTop: Spacing.l },
  recordingHint: { fontSize: FontSizes.sm, color: Colors.text.tertiary, marginTop: Spacing.s },
  processingCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, backgroundColor: Colors.primary.main + '08', borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m },
  processingText: { fontSize: FontSizes.sm, color: Colors.primary.main, fontWeight: '500' },
  transcriptCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.l, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  transcriptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.s },
  transcriptTitle: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  transcriptText: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 22 },
  actionRow: { flexDirection: 'row', gap: Spacing.m, marginTop: Spacing.l, marginBottom: Spacing.m },
  primaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l },
  primaryBtnText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.contrast },
  secondaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.background.paper, borderRadius: Radius.l, paddingVertical: Spacing.l, borderWidth: 1, borderColor: Colors.border.light },
  secondaryBtnText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.main },
  severityBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m },
  severityTitle: { fontSize: FontSizes.base, fontWeight: '700' },
  severityReason: { fontSize: FontSizes.xs, marginTop: 2, opacity: 0.8 },
  redFlagSection: { backgroundColor: '#dc262608', borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m, borderWidth: 1, borderColor: '#dc262620' },
  redFlagHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.m },
  redFlagTitle: { fontSize: FontSizes.base, fontWeight: '700', color: '#dc2626' },
  redFlagItem: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.s, marginBottom: Spacing.s },
  urgencyDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  redFlagText: { fontSize: FontSizes.sm, color: Colors.text.primary, fontWeight: '500' },
  urgencyLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginTop: 2 },
  sectionCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.s },
  sectionTitleText: { fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary },
  sectionSubtext: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginBottom: Spacing.m },
  sectionContent: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 22 },
  dxCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.l, padding: Spacing.m, marginBottom: Spacing.s, borderWidth: 2, borderColor: 'transparent' },
  dxCardSelected: { borderColor: Colors.primary.main, backgroundColor: Colors.primary.main + '08' },
  dxHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  radioBtn: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: Colors.border.medium, justifyContent: 'center', alignItems: 'center' },
  radioBtnSelected: { borderColor: Colors.primary.main },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary.main },
  dxName: { flex: 1, fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  dxNameSelected: { color: Colors.primary.main },
  confidenceBadge: { backgroundColor: Colors.primary.main + '15', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  confidenceText: { fontSize: FontSizes.xs, fontWeight: '700', color: Colors.primary.main },
  dxReasoning: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: Spacing.xs, marginLeft: 28 },
  icdCode: { fontSize: 10, color: Colors.text.tertiary, marginTop: 2, marginLeft: 28 },
  confidenceBar: { height: 4, backgroundColor: Colors.border.light, borderRadius: 2, marginTop: Spacing.s, marginLeft: 28 },
  confidenceFill: { height: 4, borderRadius: 2 },
  medCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  medName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  medDetail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
});
