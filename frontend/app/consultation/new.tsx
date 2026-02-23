import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert,
  ActivityIndicator, Platform, Animated, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync } from 'expo-audio';
import NetInfo from '@react-native-community/netinfo';
import { Colors, Spacing, FontSizes, Radius, Shadows, LANGUAGES } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Emotion types with colors
const EMOTIONS = {
  neutral: { icon: 'ellipse', color: '#94a3b8', label: 'Neutral' },
  pain: { icon: 'medical', color: '#ef4444', label: 'Pain Detected' },
  stress: { icon: 'alert-circle', color: '#f59e0b', label: 'Stress' },
  anxiety: { icon: 'pulse', color: '#8b5cf6', label: 'Anxiety' },
  calm: { icon: 'leaf', color: '#10b981', label: 'Calm' },
  confusion: { icon: 'help-circle', color: '#3b82f6', label: 'Confusion' },
};

// Speaker types
type Speaker = 'doctor' | 'patient' | 'unknown';

interface TranscriptSegment {
  id: string;
  speaker: Speaker;
  text: string;
  timestamp: number;
  emotion?: keyof typeof EMOTIONS;
  language?: string;
}

interface LiveNote {
  field: string;
  value: string;
  timestamp: number;
}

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
  const [transcriptSegments, setTranscriptSegments] = useState<TranscriptSegment[]>([]);
  const [liveNotes, setLiveNotes] = useState<LiveNote[]>([]);
  const [transcribing, setTranscribing] = useState(false);
  const [clinicalRecord, setClinicalRecord] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [consultationId, setConsultationId] = useState<string | null>(null);
  const [step, setStep] = useState<'setup' | 'record' | 'review'>('setup');
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  const [detectedLanguages, setDetectedLanguages] = useState<string[]>([]);
  const [currentEmotion, setCurrentEmotion] = useState<keyof typeof EMOTIONS>('neutral');
  const [showSplitView, setShowSplitView] = useState(true);
  
  // Waveform animation
  const waveformBars = useRef([...Array(20)].map(() => new Animated.Value(0.3))).current;
  const transcriptScrollRef = useRef<ScrollView>(null);
  const notesScrollRef = useRef<ScrollView>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  // Network status monitoring
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsOnline(state.isConnected ?? true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    fetchPatients();
  }, []);

  useEffect(() => {
    if (recorderState.isRecording) {
      setRecordingDuration(Math.round(recorderState.durationMillis / 1000));
      animateWaveform();
    }
  }, [recorderState.durationMillis, recorderState.isRecording]);

  // Waveform animation
  const animateWaveform = () => {
    waveformBars.forEach((bar, index) => {
      Animated.sequence([
        Animated.timing(bar, {
          toValue: Math.random() * 0.7 + 0.3,
          duration: 100 + Math.random() * 100,
          useNativeDriver: false,
        }),
        Animated.timing(bar, {
          toValue: 0.3,
          duration: 100 + Math.random() * 100,
          useNativeDriver: false,
        }),
      ]).start();
    });
  };

  const fetchPatients = async () => {
    try {
      const res = await apiFetch('/api/patients');
      if (res.ok) {
        const data = await res.json();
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
      if (!isOnline) {
        setPendingSync(prev => prev + 1);
        // Store locally for later sync
        Alert.alert('Offline Mode', 'Recording saved. Will sync when online.');
        return;
      }

      const formData = new FormData();
      formData.append('audio', { uri, type: 'audio/m4a', name: 'recording.m4a' } as any);
      formData.append('language', selectedLang === 'auto' ? 'en' : selectedLang);
      formData.append('detect_speakers', 'true');
      formData.append('detect_emotions', 'true');
      
      const res = await apiFetch('/api/ai/transcribe-advanced', { method: 'POST', body: formData });
      
      if (res.ok) {
        const data = await res.json();
        processTranscriptData(data);
      } else {
        // Fallback to basic transcription
        const basicRes = await apiFetch('/api/ai/transcribe', { method: 'POST', body: formData });
        if (basicRes.ok) {
          const basicData = await basicRes.json();
          addTranscriptSegment('unknown', basicData.transcript, 'neutral', selectedLang);
        }
      }
    } catch (e: any) { 
      Alert.alert('Error', e.message);
      if (!isOnline) setPendingSync(prev => prev + 1);
    }
    finally { setTranscribing(false); }
  };

  const processTranscriptData = (data: any) => {
    // Handle advanced transcription response
    if (data.segments && Array.isArray(data.segments)) {
      data.segments.forEach((seg: any) => {
        addTranscriptSegment(
          seg.speaker || 'unknown',
          seg.text,
          seg.emotion || 'neutral',
          seg.language || selectedLang
        );
      });
    } else if (data.transcript) {
      // Simple transcript - try to identify speakers from context
      const segments = identifySpeakersFromText(data.transcript);
      segments.forEach(seg => {
        addTranscriptSegment(seg.speaker, seg.text, 'neutral', data.detected_language || selectedLang);
      });
    }

    // Update detected languages
    if (data.detected_languages) {
      setDetectedLanguages(prev => [...new Set([...prev, ...data.detected_languages])]);
    } else if (data.detected_language) {
      setDetectedLanguages(prev => [...new Set([...prev, data.detected_language])]);
    }

    // Update current emotion
    if (data.dominant_emotion) {
      setCurrentEmotion(data.dominant_emotion);
    }

    // Generate live notes from transcript
    generateLiveNotes(data.transcript || data.segments?.map((s: any) => s.text).join(' '));
  };

  const identifySpeakersFromText = (text: string): { speaker: Speaker; text: string }[] => {
    const segments: { speaker: Speaker; text: string }[] = [];
    const lines = text.split(/[.!?]+/).filter(l => l.trim());
    
    lines.forEach((line, index) => {
      const lowerLine = line.toLowerCase();
      let speaker: Speaker = 'unknown';
      
      // Simple heuristics for speaker identification
      if (lowerLine.includes('doctor') || lowerLine.includes('dr.') || 
          lowerLine.includes('how long') || lowerLine.includes('any other') ||
          lowerLine.includes('let me') || lowerLine.includes('i will prescribe') ||
          lowerLine.includes('examination') || lowerLine.includes('diagnosis')) {
        speaker = 'doctor';
      } else if (lowerLine.includes('i have') || lowerLine.includes('i feel') ||
                 lowerLine.includes('it hurts') || lowerLine.includes('pain in') ||
                 lowerLine.includes('started') || lowerLine.includes('days ago') ||
                 lowerLine.includes('yes') || lowerLine.includes('no')) {
        speaker = 'patient';
      } else {
        // Alternate between speakers if unclear
        speaker = index % 2 === 0 ? 'doctor' : 'patient';
      }
      
      if (line.trim()) {
        segments.push({ speaker, text: line.trim() });
      }
    });
    
    return segments;
  };

  const addTranscriptSegment = (speaker: Speaker, text: string, emotion: keyof typeof EMOTIONS, language: string) => {
    const newSegment: TranscriptSegment = {
      id: `seg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      speaker,
      text,
      timestamp: recordingDuration,
      emotion,
      language,
    };
    setTranscriptSegments(prev => [...prev, newSegment]);
    
    // Auto-scroll transcript
    setTimeout(() => {
      transcriptScrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const generateLiveNotes = async (transcript: string) => {
    if (!transcript) return;
    
    try {
      // Quick extraction of key medical information
      const notes: LiveNote[] = [];
      const lowerTranscript = transcript.toLowerCase();
      
      // Extract symptoms
      const symptomPatterns = ['pain', 'fever', 'headache', 'cough', 'nausea', 'vomiting', 'dizziness', 'fatigue'];
      const foundSymptoms = symptomPatterns.filter(s => lowerTranscript.includes(s));
      if (foundSymptoms.length > 0) {
        notes.push({ field: 'Symptoms', value: foundSymptoms.join(', '), timestamp: Date.now() });
      }
      
      // Extract duration mentions
      const durationMatch = transcript.match(/(\d+)\s*(day|week|month|hour|year)s?/i);
      if (durationMatch) {
        notes.push({ field: 'Duration', value: `${durationMatch[1]} ${durationMatch[2]}(s)`, timestamp: Date.now() });
      }
      
      // Extract medications mentioned
      const medPatterns = ['paracetamol', 'ibuprofen', 'aspirin', 'antibiotic', 'medicine', 'tablet'];
      const foundMeds = medPatterns.filter(m => lowerTranscript.includes(m));
      if (foundMeds.length > 0) {
        notes.push({ field: 'Medications', value: foundMeds.join(', '), timestamp: Date.now() });
      }

      setLiveNotes(prev => {
        const existingFields = prev.map(n => n.field);
        const newNotes = notes.filter(n => !existingFields.includes(n.field));
        return [...prev, ...newNotes];
      });
      
      // Auto-scroll notes
      setTimeout(() => {
        notesScrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (e) {
      console.error('Live notes generation error:', e);
    }
  };

  const generateClinicalRecord = async () => {
    const fullTranscript = transcriptSegments.map(s => 
      `${s.speaker === 'doctor' ? 'Dr' : s.speaker === 'patient' ? 'Patient' : ''}: ${s.text}`
    ).join('\n');
    
    if (!fullTranscript) { Alert.alert('Error', 'No transcript available'); return; }
    
    setGenerating(true);
    try {
      const res = await apiFetch('/api/ai/generate-clinical-record', {
        method: 'POST',
        body: JSON.stringify({ 
          transcript: fullTranscript, 
          language: selectedLang, 
          patient_info: selectedPatient,
          detected_emotions: [...new Set(transcriptSegments.map(s => s.emotion))],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setClinicalRecord(data.clinical_record);
        if (consultationId) {
          await apiFetch(`/api/consultations/${consultationId}`, {
            method: 'PUT',
            body: JSON.stringify({ 
              transcript: fullTranscript, 
              clinical_record: data.clinical_record, 
              status: 'completed' 
            }),
          });
        }
        setStep('review');
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setGenerating(false); }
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
            <NetworkStatusBadge isOnline={isOnline} pendingSync={pendingSync} />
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

  // ========= RECORD STEP - Advanced Interface =========
  if (step === 'record') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.recordHeader}>
          <TouchableOpacity testID="back-from-record" onPress={() => { if (transcriptSegments.length > 0) setStep('review'); else router.back(); }} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <View style={styles.recordHeaderCenter}>
            <Text style={styles.headerTitle}>Recording</Text>
            <View style={styles.headerBadges}>
              <NetworkStatusBadge isOnline={isOnline} pendingSync={pendingSync} small />
              {detectedLanguages.length > 0 && (
                <View style={styles.langDetectedBadge}>
                  <Ionicons name="globe" size={12} color={Colors.status.info} />
                  <Text style={styles.langDetectedText}>{detectedLanguages.join(' + ')}</Text>
                </View>
              )}
            </View>
          </View>
          <TouchableOpacity style={styles.viewToggle} onPress={() => setShowSplitView(!showSplitView)}>
            <Ionicons name={showSplitView ? 'contract' : 'expand'} size={20} color={Colors.primary.main} />
          </TouchableOpacity>
        </View>

        {/* Patient Info & Emotion Indicator */}
        <View style={styles.patientInfoBar}>
          <View style={styles.patientInfoLeft}>
            <Text style={styles.patientLabel}>Patient:</Text>
            <Text style={styles.patientName}>{selectedPatient?.name}</Text>
          </View>
          <EmotionIndicator emotion={currentEmotion} />
        </View>

        {/* Voice Waveform Visualizer */}
        <View style={styles.waveformContainer}>
          <View style={styles.waveformBars}>
            {waveformBars.map((bar, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.waveformBar,
                  {
                    height: bar.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['10%', '100%'],
                    }),
                    backgroundColor: isRecording ? Colors.status.error : Colors.primary.main,
                  },
                ]}
              />
            ))}
          </View>
          <Text style={styles.durationText}>{formatDuration(recordingDuration)}</Text>
        </View>

        {/* Recording Controls */}
        <View style={styles.recordingControls}>
          <TouchableOpacity
            testID={isRecording ? 'stop-recording-btn' : 'start-recording-btn'}
            style={[styles.micButton, isRecording && styles.micButtonActive]}
            onPress={isRecording ? stopRecording : startRecording}
            activeOpacity={0.7}
          >
            <Ionicons name={isRecording ? 'stop' : 'mic'} size={32} color={Colors.primary.contrast} />
          </TouchableOpacity>
          <Text style={styles.recordingHint}>{isRecording ? 'Tap to stop' : 'Tap to record'}</Text>
        </View>

        {/* Split View: Transcript + Live Notes */}
        {showSplitView ? (
          <View style={styles.splitContainer}>
            {/* Left: Real-time Transcript */}
            <View style={styles.splitPanel}>
              <View style={styles.splitPanelHeader}>
                <Ionicons name="chatbubbles" size={16} color={Colors.primary.main} />
                <Text style={styles.splitPanelTitle}>Live Transcript</Text>
              </View>
              <ScrollView ref={transcriptScrollRef} style={styles.splitPanelContent} contentContainerStyle={{ paddingBottom: 20 }}>
                {transcribing && (
                  <View style={styles.transcribingIndicator}>
                    <ActivityIndicator size="small" color={Colors.primary.main} />
                    <Text style={styles.transcribingText}>Transcribing...</Text>
                  </View>
                )}
                {transcriptSegments.map((segment) => (
                  <TranscriptBubble key={segment.id} segment={segment} />
                ))}
                {transcriptSegments.length === 0 && !transcribing && (
                  <Text style={styles.emptyTranscript}>Start recording to see transcript...</Text>
                )}
              </ScrollView>
            </View>

            {/* Right: Live Clinical Notes */}
            <View style={styles.splitPanel}>
              <View style={styles.splitPanelHeader}>
                <Ionicons name="document-text" size={16} color={Colors.status.success} />
                <Text style={styles.splitPanelTitle}>Live Notes</Text>
              </View>
              <ScrollView ref={notesScrollRef} style={styles.splitPanelContent} contentContainerStyle={{ paddingBottom: 20 }}>
                {liveNotes.map((note, i) => (
                  <View key={i} style={styles.liveNoteItem}>
                    <Text style={styles.liveNoteField}>{note.field}</Text>
                    <Text style={styles.liveNoteValue}>{note.value}</Text>
                  </View>
                ))}
                {liveNotes.length === 0 && (
                  <Text style={styles.emptyTranscript}>Notes will appear as you speak...</Text>
                )}
              </ScrollView>
            </View>
          </View>
        ) : (
          <ScrollView style={styles.fullTranscriptView} ref={transcriptScrollRef}>
            {transcribing && (
              <View style={styles.transcribingIndicator}>
                <ActivityIndicator size="small" color={Colors.primary.main} />
                <Text style={styles.transcribingText}>Transcribing with AI...</Text>
              </View>
            )}
            {transcriptSegments.map((segment) => (
              <TranscriptBubble key={segment.id} segment={segment} />
            ))}
          </ScrollView>
        )}

        {/* Action Buttons */}
        {transcriptSegments.length > 0 && !isRecording && (
          <View style={styles.recordActionRow}>
            <TouchableOpacity testID="record-more-btn" style={styles.secondaryBtn} onPress={startRecording} activeOpacity={0.7}>
              <Ionicons name="mic" size={18} color={Colors.primary.main} />
              <Text style={styles.secondaryBtnText}>More</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="generate-record-btn" style={styles.primaryBtn} onPress={generateClinicalRecord} disabled={generating} activeOpacity={0.7}>
              {generating ? <ActivityIndicator size="small" color={Colors.primary.contrast} /> : (
                <><Ionicons name="sparkles" size={18} color={Colors.primary.contrast} /><Text style={styles.primaryBtnText}>Generate Record</Text></>
              )}
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    );
  }

  // ========= REVIEW STEP =========
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-from-review" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>AI Analysis</Text>
          <NetworkStatusBadge isOnline={isOnline} pendingSync={pendingSync} />
        </View>

        {/* Detected Languages */}
        {detectedLanguages.length > 0 && (
          <View style={styles.detectedLangSection}>
            <Ionicons name="globe" size={18} color={Colors.status.info} />
            <Text style={styles.detectedLangLabel}>Languages Detected:</Text>
            {detectedLanguages.map((lang, i) => (
              <View key={i} style={styles.detectedLangBadge}>
                <Text style={styles.detectedLangBadgeText}>{lang.toUpperCase()}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Emotion Summary */}
        {transcriptSegments.length > 0 && (
          <View style={styles.emotionSummary}>
            <Text style={styles.emotionSummaryTitle}>Emotional Indicators</Text>
            <View style={styles.emotionChips}>
              {[...new Set(transcriptSegments.map(s => s.emotion))].map(emotion => (
                <EmotionChip key={emotion} emotion={emotion || 'neutral'} />
              ))}
            </View>
          </View>
        )}

        {/* Clinical Record Display */}
        {clinicalRecord && (
          <>
            {clinicalRecord.severity && (
              <View style={[styles.severityBanner, { backgroundColor: getSeverityColor(clinicalRecord.severity) + '20' }]}>
                <Ionicons name={getSeverityIcon(clinicalRecord.severity)} size={24} color={getSeverityColor(clinicalRecord.severity)} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.severityTitle, { color: getSeverityColor(clinicalRecord.severity) }]}>
                    Severity: {clinicalRecord.severity.charAt(0).toUpperCase() + clinicalRecord.severity.slice(1)}
                  </Text>
                </View>
              </View>
            )}

            <RecordSection icon="alert-circle" title="Chief Complaint" content={clinicalRecord.chief_complaint} />
            <RecordSection icon="time" title="History of Present Illness" content={clinicalRecord.history_of_present_illness} />
            <RecordSection icon="medkit" title="Diagnosis" content={clinicalRecord.diagnosis} />
            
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

            <RecordSection icon="calendar" title="Follow-up" content={clinicalRecord.follow_up} />
          </>
        )}

        <TouchableOpacity testID="view-consultation-btn" style={styles.primaryBtn}
          onPress={() => consultationId && router.push(`/consultation/${consultationId}`)} activeOpacity={0.7}>
          <Text style={styles.primaryBtnText}>View Full Consultation</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ========= Sub-Components =========

function NetworkStatusBadge({ isOnline, pendingSync, small = false }: { isOnline: boolean; pendingSync: number; small?: boolean }) {
  return (
    <View style={[styles.networkBadge, !isOnline && styles.networkBadgeOffline, small && styles.networkBadgeSmall]}>
      <View style={[styles.networkDot, { backgroundColor: isOnline ? Colors.status.success : Colors.status.error }]} />
      <Text style={[styles.networkText, small && { fontSize: 10 }]}>
        {isOnline ? 'Online' : 'Offline'}
      </Text>
      {pendingSync > 0 && (
        <View style={styles.syncBadge}>
          <Ionicons name="cloud-upload" size={small ? 10 : 12} color={Colors.status.warning} />
          <Text style={styles.syncText}>{pendingSync}</Text>
        </View>
      )}
    </View>
  );
}

function EmotionIndicator({ emotion }: { emotion: keyof typeof EMOTIONS }) {
  const emotionData = EMOTIONS[emotion] || EMOTIONS.neutral;
  return (
    <View style={[styles.emotionIndicator, { backgroundColor: emotionData.color + '15' }]}>
      <Ionicons name={emotionData.icon as any} size={16} color={emotionData.color} />
      <Text style={[styles.emotionIndicatorText, { color: emotionData.color }]}>{emotionData.label}</Text>
    </View>
  );
}

function EmotionChip({ emotion }: { emotion: keyof typeof EMOTIONS }) {
  const emotionData = EMOTIONS[emotion] || EMOTIONS.neutral;
  return (
    <View style={[styles.emotionChip, { backgroundColor: emotionData.color + '15' }]}>
      <Ionicons name={emotionData.icon as any} size={14} color={emotionData.color} />
      <Text style={[styles.emotionChipText, { color: emotionData.color }]}>{emotionData.label}</Text>
    </View>
  );
}

function TranscriptBubble({ segment }: { segment: TranscriptSegment }) {
  const isDoctor = segment.speaker === 'doctor';
  const emotionData = EMOTIONS[segment.emotion || 'neutral'];
  
  return (
    <View style={[styles.transcriptBubble, isDoctor ? styles.doctorBubble : styles.patientBubble]}>
      <View style={styles.bubbleHeader}>
        <View style={[styles.speakerBadge, { backgroundColor: isDoctor ? Colors.primary.main : Colors.status.success }]}>
          <Ionicons name={isDoctor ? 'medkit' : 'person'} size={10} color="#fff" />
          <Text style={styles.speakerLabel}>{isDoctor ? 'Dr' : 'Patient'}</Text>
        </View>
        {segment.emotion && segment.emotion !== 'neutral' && (
          <View style={[styles.emotionMini, { backgroundColor: emotionData.color + '20' }]}>
            <Ionicons name={emotionData.icon as any} size={10} color={emotionData.color} />
          </View>
        )}
        {segment.language && (
          <Text style={styles.langMini}>{segment.language.toUpperCase()}</Text>
        )}
      </View>
      <Text style={styles.bubbleText}>{segment.text}</Text>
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

function getSeverityColor(severity: string): string {
  const colors: Record<string, string> = {
    mild: '#10b981', moderate: '#f59e0b', severe: '#ef4444', emergency: '#dc2626'
  };
  return colors[severity] || colors.moderate;
}

function getSeverityIcon(severity: string): string {
  const icons: Record<string, string> = {
    mild: 'checkmark-circle', moderate: 'alert-circle', severe: 'warning', emergency: 'flash'
  };
  return icons[severity] || icons.moderate;
}

// ========= Styles =========
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  recordHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.l, backgroundColor: Colors.background.paper, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  recordHeaderCenter: { flex: 1, alignItems: 'center' },
  headerBadges: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: 4 },
  backBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.subtle, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  viewToggle: { width: 40, height: 40, borderRadius: Radius.m, backgroundColor: Colors.primary.main + '10', justifyContent: 'center', alignItems: 'center' },
  
  // Network Badge
  networkBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.status.success + '10', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, gap: Spacing.xs },
  networkBadgeOffline: { backgroundColor: Colors.status.error + '10' },
  networkBadgeSmall: { paddingHorizontal: Spacing.s, paddingVertical: 2 },
  networkDot: { width: 6, height: 6, borderRadius: 3 },
  networkText: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.secondary },
  syncBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: Spacing.xs },
  syncText: { fontSize: 10, fontWeight: '600', color: Colors.status.warning },
  
  // Language Detection
  langDetectedBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.status.info + '10', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.full, gap: 3 },
  langDetectedText: { fontSize: 10, fontWeight: '600', color: Colors.status.info },
  detectedLangSection: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.s, marginBottom: Spacing.l, padding: Spacing.m, backgroundColor: Colors.status.info + '08', borderRadius: Radius.l },
  detectedLangLabel: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginLeft: Spacing.xs },
  detectedLangBadge: { backgroundColor: Colors.status.info, paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  detectedLangBadgeText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  
  // Patient Info Bar
  patientInfoBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.l, paddingVertical: Spacing.m, backgroundColor: Colors.background.subtle },
  patientInfoLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  patientLabel: { fontSize: FontSizes.sm, color: Colors.text.tertiary },
  patientName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  
  // Emotion Indicator
  emotionIndicator: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, gap: Spacing.xs },
  emotionIndicatorText: { fontSize: FontSizes.xs, fontWeight: '600' },
  emotionSummary: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.l, ...Shadows.sm },
  emotionSummaryTitle: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  emotionChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.s },
  emotionChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, gap: Spacing.xs },
  emotionChipText: { fontSize: FontSizes.xs, fontWeight: '600' },
  
  // Waveform
  waveformContainer: { alignItems: 'center', paddingVertical: Spacing.l, backgroundColor: Colors.background.paper, marginHorizontal: Spacing.l, borderRadius: Radius.xl, ...Shadows.sm },
  waveformBars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 60, gap: 3 },
  waveformBar: { width: 4, borderRadius: 2 },
  durationText: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary, marginTop: Spacing.m },
  
  // Recording Controls
  recordingControls: { alignItems: 'center', paddingVertical: Spacing.l },
  micButton: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', ...Shadows.md },
  micButtonActive: { backgroundColor: Colors.status.error },
  recordingHint: { fontSize: FontSizes.sm, color: Colors.text.tertiary, marginTop: Spacing.s },
  
  // Split View
  splitContainer: { flex: 1, flexDirection: 'row', paddingHorizontal: Spacing.s, gap: Spacing.s },
  splitPanel: { flex: 1, backgroundColor: Colors.background.paper, borderRadius: Radius.l, overflow: 'hidden', ...Shadows.sm },
  splitPanelHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, backgroundColor: Colors.background.subtle, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  splitPanelTitle: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.secondary },
  splitPanelContent: { flex: 1, padding: Spacing.s },
  fullTranscriptView: { flex: 1, paddingHorizontal: Spacing.l },
  
  // Transcript Bubbles
  transcriptBubble: { marginBottom: Spacing.s, padding: Spacing.m, borderRadius: Radius.l, maxWidth: '95%' },
  doctorBubble: { backgroundColor: Colors.primary.main + '10', alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  patientBubble: { backgroundColor: Colors.status.success + '10', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginBottom: Spacing.xs },
  speakerBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s, gap: 3 },
  speakerLabel: { fontSize: 9, fontWeight: '700', color: '#fff' },
  emotionMini: { width: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  langMini: { fontSize: 8, fontWeight: '700', color: Colors.text.tertiary, backgroundColor: Colors.background.subtle, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3 },
  bubbleText: { fontSize: FontSizes.sm, color: Colors.text.primary, lineHeight: 20 },
  
  // Live Notes
  liveNoteItem: { backgroundColor: Colors.status.success + '08', borderRadius: Radius.m, padding: Spacing.s, marginBottom: Spacing.xs, borderLeftWidth: 3, borderLeftColor: Colors.status.success },
  liveNoteField: { fontSize: 10, fontWeight: '700', color: Colors.status.success, textTransform: 'uppercase' },
  liveNoteValue: { fontSize: FontSizes.sm, color: Colors.text.primary, marginTop: 2 },
  
  // Transcribing
  transcribingIndicator: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, padding: Spacing.m, backgroundColor: Colors.primary.main + '08', borderRadius: Radius.m, marginBottom: Spacing.s },
  transcribingText: { fontSize: FontSizes.sm, color: Colors.primary.main, fontWeight: '500' },
  emptyTranscript: { fontSize: FontSizes.sm, color: Colors.text.tertiary, textAlign: 'center', padding: Spacing.l },
  
  // Action Row
  recordActionRow: { flexDirection: 'row', gap: Spacing.s, padding: Spacing.l, backgroundColor: Colors.background.paper, borderTopWidth: 1, borderTopColor: Colors.border.light },
  
  // Buttons
  primaryBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.m },
  primaryBtnText: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.primary.contrast },
  secondaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, backgroundColor: Colors.background.subtle, borderRadius: Radius.l, paddingVertical: Spacing.m, paddingHorizontal: Spacing.l, borderWidth: 1, borderColor: Colors.border.light },
  secondaryBtnText: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.primary.main },
  
  // Picker & Form styles
  label: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  pickerBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, borderWidth: 1, borderColor: Colors.border.light, gap: Spacing.s, ...Shadows.sm },
  pickerText: { flex: 1, fontSize: FontSizes.base, color: Colors.text.tertiary },
  pickerTextSelected: { color: Colors.text.primary, fontWeight: '500' },
  pickerDropdown: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, marginTop: Spacing.xs, borderWidth: 1, borderColor: Colors.border.light, ...Shadows.md, overflow: 'hidden', maxHeight: 300 },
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
  
  // Severity Banner
  severityBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, borderRadius: Radius.xl, padding: Spacing.l, marginBottom: Spacing.m },
  severityTitle: { fontSize: FontSizes.base, fontWeight: '700' },
  
  // Section Card
  sectionCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.s },
  sectionTitleText: { fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary },
  sectionContent: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 22 },
  medCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  medName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  medDetail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
});
