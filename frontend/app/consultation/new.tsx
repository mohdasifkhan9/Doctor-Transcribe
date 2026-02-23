import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert,
  ActivityIndicator, Platform, Animated, Dimensions, Easing
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, AudioMode } from 'expo-audio';
import NetInfo from '@react-native-community/netinfo';
import { Colors, Spacing, FontSizes, Radius, Shadows, LANGUAGES } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const WAVEFORM_BAR_COUNT = 30;

// Emotion types with colors and icons
const EMOTIONS: Record<string, { icon: string; color: string; label: string }> = {
  neutral: { icon: 'ellipse', color: '#94a3b8', label: 'Neutral' },
  pain: { icon: 'medical', color: '#ef4444', label: 'Pain' },
  stress: { icon: 'alert-circle', color: '#f59e0b', label: 'Stress' },
  anxiety: { icon: 'pulse', color: '#8b5cf6', label: 'Anxiety' },
  calm: { icon: 'leaf', color: '#10b981', label: 'Calm' },
  confusion: { icon: 'help-circle', color: '#3b82f6', label: 'Confusion' },
  distress: { icon: 'sad', color: '#dc2626', label: 'Distress' },
  fear: { icon: 'warning', color: '#f97316', label: 'Fear' },
  frustration: { icon: 'flame', color: '#ea580c', label: 'Frustration' },
  relief: { icon: 'happy', color: '#22c55e', label: 'Relief' },
};

type Speaker = 'doctor' | 'patient' | 'unknown';

interface TranscriptSegment {
  id: string;
  speaker: Speaker;
  text: string;
  timestamp: number;
  emotion?: string;
  emotionConfidence?: number;
  language?: string;
}

interface LiveNote {
  field: string;
  value: string;
  timestamp: number;
  isNew?: boolean;
}

interface EmotionBadge {
  type: string;
  confidence: number;
  indicators: string[];
}

export default function NewConsultationScreen() {
  const router = useRouter();
  
  // State for setup
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const [showPatientPicker, setShowPatientPicker] = useState(false);
  const [selectedLang, setSelectedLang] = useState('en');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  
  // State for recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(Array(WAVEFORM_BAR_COUNT).fill(0.1));
  
  // State for transcription
  const [transcriptSegments, setTranscriptSegments] = useState<TranscriptSegment[]>([]);
  const [liveNotes, setLiveNotes] = useState<LiveNote[]>([]);
  const [transcribing, setTranscribing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [clinicalRecord, setClinicalRecord] = useState<any>(null);
  
  // State for consultation
  const [consultationId, setConsultationId] = useState<string | null>(null);
  const [step, setStep] = useState<'setup' | 'record' | 'review'>('setup');
  
  // State for network & sync
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  const [offlineRecordings, setOfflineRecordings] = useState<string[]>([]);
  
  // State for advanced features
  const [detectedLanguages, setDetectedLanguages] = useState<{code: string; name: string; percentage?: number}[]>([]);
  const [currentEmotions, setCurrentEmotions] = useState<EmotionBadge[]>([]);
  const [dominantEmotion, setDominantEmotion] = useState<string>('neutral');
  const [stressLevel, setStressLevel] = useState<string>('low');
  const [patientDistress, setPatientDistress] = useState(false);
  const [showSplitView, setShowSplitView] = useState(true);
  const [analyzingEmotions, setAnalyzingEmotions] = useState(false);
  
  // Waveform animation values
  const waveformAnimations = useRef<Animated.Value[]>(
    Array(WAVEFORM_BAR_COUNT).fill(0).map(() => new Animated.Value(0.1))
  ).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  // Refs
  const transcriptScrollRef = useRef<ScrollView>(null);
  const notesScrollRef = useRef<ScrollView>(null);
  const audioLevelInterval = useRef<NodeJS.Timeout | null>(null);

  // Audio recorder
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  // Network status monitoring
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const wasOffline = !isOnline;
      setIsOnline(state.isConnected ?? true);
      
      // If coming back online, try to sync pending recordings
      if (wasOffline && state.isConnected && offlineRecordings.length > 0) {
        syncOfflineRecordings();
      }
    });
    return () => unsubscribe();
  }, [isOnline, offlineRecordings]);

  // Fetch patients on mount
  useEffect(() => {
    fetchPatients();
  }, []);

  // Update recording duration and animate waveform
  useEffect(() => {
    if (recorderState.isRecording) {
      setRecordingDuration(Math.round(recorderState.durationMillis / 1000));
    }
  }, [recorderState.durationMillis, recorderState.isRecording]);

  // Real-time waveform animation based on simulated audio levels
  useEffect(() => {
    if (isRecording) {
      // Simulate real-time audio levels (in real implementation, use actual metering)
      audioLevelInterval.current = setInterval(() => {
        const newLevels = audioLevels.map((_, i) => {
          // Create a natural wave pattern with randomness
          const base = Math.sin(Date.now() / 200 + i * 0.5) * 0.3 + 0.4;
          const random = Math.random() * 0.3;
          return Math.min(1, Math.max(0.1, base + random));
        });
        setAudioLevels(newLevels);
        
        // Animate each bar
        newLevels.forEach((level, index) => {
          Animated.timing(waveformAnimations[index], {
            toValue: level,
            duration: 100,
            useNativeDriver: false,
            easing: Easing.out(Easing.ease),
          }).start();
        });
      }, 100);

      // Pulse animation for recording indicator
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
        ])
      ).start();
    } else {
      if (audioLevelInterval.current) {
        clearInterval(audioLevelInterval.current);
        audioLevelInterval.current = null;
      }
      pulseAnim.setValue(1);
      
      // Reset waveform to idle state
      waveformAnimations.forEach(anim => {
        Animated.timing(anim, {
          toValue: 0.1,
          duration: 300,
          useNativeDriver: false,
        }).start();
      });
    }
    
    return () => {
      if (audioLevelInterval.current) {
        clearInterval(audioLevelInterval.current);
      }
    };
  }, [isRecording]);

  const syncOfflineRecordings = async () => {
    if (offlineRecordings.length === 0) return;
    
    for (const uri of offlineRecordings) {
      try {
        await transcribeAudio(uri, true);
      } catch (e) {
        console.error('Failed to sync offline recording:', e);
      }
    }
    setOfflineRecordings([]);
    setPendingSync(0);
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
        Alert.alert('Permission Required', 'Microphone access is needed to record consultations');
        return;
      }
      
      // Configure audio mode for iOS recording
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        staysActiveInBackground: true,
        shouldPlayInBackground: true,
      } as AudioMode);
      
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
      if (uri) {
        if (!isOnline) {
          // Store for later sync
          setOfflineRecordings(prev => [...prev, uri]);
          setPendingSync(prev => prev + 1);
          Alert.alert('Offline Mode', 'Recording saved locally. Will sync when online.');
        } else {
          await transcribeAudio(uri);
        }
      }
    } catch (e) {
      console.error('Stop recording error:', e);
      setIsRecording(false);
    }
  };

  const transcribeAudio = async (uri: string, isSync = false) => {
    setTranscribing(true);
    try {
      const formData = new FormData();
      formData.append('audio', { uri, type: 'audio/m4a', name: 'recording.m4a' } as any);
      formData.append('language', selectedLang === 'auto' ? 'en' : selectedLang);
      formData.append('detect_speakers', 'true');
      formData.append('detect_emotions', 'true');
      
      // Try advanced transcription first
      const res = await apiFetch('/api/ai/transcribe-advanced', { method: 'POST', body: formData });
      
      if (res.ok) {
        const data = await res.json();
        await processAdvancedTranscription(data);
      } else {
        // Fallback to basic transcription
        const basicFormData = new FormData();
        basicFormData.append('audio', { uri, type: 'audio/m4a', name: 'recording.m4a' } as any);
        basicFormData.append('language', selectedLang === 'auto' ? 'en' : selectedLang);
        
        const basicRes = await apiFetch('/api/ai/transcribe', { method: 'POST', body: basicFormData });
        if (basicRes.ok) {
          const basicData = await basicRes.json();
          // Process basic transcript with speaker identification
          await processBasicTranscript(basicData.transcript);
        }
      }
    } catch (e: any) { 
      console.error('Transcription error:', e);
      if (!isSync) {
        Alert.alert('Error', 'Transcription failed. Please try again.');
      }
    }
    finally { setTranscribing(false); }
  };

  const processAdvancedTranscription = async (data: any) => {
    // Handle segments with speaker identification
    if (data.segments && Array.isArray(data.segments)) {
      data.segments.forEach((seg: any) => {
        addTranscriptSegment(
          seg.speaker || 'unknown',
          seg.text,
          seg.emotion || 'neutral',
          seg.emotion_confidence || 0.5,
          data.detected_language || selectedLang
        );
      });
    } else if (data.transcript) {
      // If no segments, use basic transcript
      addTranscriptSegment('unknown', data.transcript, 'neutral', 0.5, data.detected_language || selectedLang);
    }

    // Update detected languages
    if (data.detected_languages && Array.isArray(data.detected_languages)) {
      const langs = data.detected_languages.map((l: any) => 
        typeof l === 'string' ? { code: l, name: l.toUpperCase() } : l
      );
      setDetectedLanguages(prev => {
        const existing = new Set(prev.map(p => p.code));
        const newLangs = langs.filter((l: any) => !existing.has(l.code));
        return [...prev, ...newLangs];
      });
    }

    // Update emotion summary
    if (data.emotion_summary) {
      if (data.emotion_summary.stress_level) {
        setStressLevel(data.emotion_summary.stress_level);
      }
      if (data.emotion_summary.patient_distress !== undefined) {
        setPatientDistress(data.emotion_summary.patient_distress);
      }
    }

    // Update dominant emotion
    if (data.dominant_emotion) {
      setDominantEmotion(data.dominant_emotion);
    }

    // Generate live notes from content
    const fullText = data.transcript || data.segments?.map((s: any) => s.text).join(' ') || '';
    await generateLiveNotes(fullText);
    
    // Analyze emotions if we have transcript
    if (fullText) {
      await analyzeEmotions(fullText);
    }
  };

  const processBasicTranscript = async (transcript: string) => {
    if (!transcript) return;
    
    // Request speaker identification from API
    try {
      const speakerRes = await apiFetch('/api/ai/identify-speakers', {
        method: 'POST',
        body: JSON.stringify({ transcript }),
      });
      
      if (speakerRes.ok) {
        const speakerData = await speakerRes.json();
        if (speakerData.segments) {
          for (const seg of speakerData.segments) {
            addTranscriptSegment(
              seg.speaker || 'unknown',
              seg.text,
              'neutral',
              seg.confidence || 0.5,
              selectedLang
            );
          }
        }
      } else {
        // Fallback to simple heuristics
        const segments = identifySpeakersLocally(transcript);
        segments.forEach(seg => {
          addTranscriptSegment(seg.speaker, seg.text, 'neutral', 0.5, selectedLang);
        });
      }
    } catch (e) {
      // Fallback to simple identification
      const segments = identifySpeakersLocally(transcript);
      segments.forEach(seg => {
        addTranscriptSegment(seg.speaker, seg.text, 'neutral', 0.5, selectedLang);
      });
    }
    
    // Analyze emotions and generate notes
    await analyzeEmotions(transcript);
    await generateLiveNotes(transcript);
    
    // Detect language
    await detectLanguage(transcript);
  };

  const identifySpeakersLocally = (text: string): { speaker: Speaker; text: string }[] => {
    const segments: { speaker: Speaker; text: string }[] = [];
    const sentences = text.split(/[.!?]+/).filter(s => s.trim());
    
    sentences.forEach((sentence, index) => {
      const lower = sentence.toLowerCase().trim();
      let speaker: Speaker = 'unknown';
      
      // Doctor indicators
      const doctorKeywords = ['doctor', 'dr.', 'how long', 'any other', 'let me', 'prescribe', 
        'examination', 'diagnosis', 'recommend', 'suggest', 'take this', 'medicine'];
      // Patient indicators  
      const patientKeywords = ['i have', 'i feel', 'it hurts', 'pain in', 'started', 
        'days ago', 'years ago', 'suffering', 'problem is'];
      
      if (doctorKeywords.some(kw => lower.includes(kw))) {
        speaker = 'doctor';
      } else if (patientKeywords.some(kw => lower.includes(kw))) {
        speaker = 'patient';
      } else {
        // Alternate for unclear segments
        speaker = index % 2 === 0 ? 'doctor' : 'patient';
      }
      
      if (sentence.trim()) {
        segments.push({ speaker, text: sentence.trim() });
      }
    });
    
    return segments;
  };

  const addTranscriptSegment = (
    speaker: Speaker, 
    text: string, 
    emotion: string, 
    emotionConfidence: number,
    language: string
  ) => {
    const newSegment: TranscriptSegment = {
      id: `seg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      speaker,
      text,
      timestamp: recordingDuration,
      emotion,
      emotionConfidence,
      language,
    };
    setTranscriptSegments(prev => [...prev, newSegment]);
    
    // Auto-scroll transcript
    setTimeout(() => {
      transcriptScrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const analyzeEmotions = async (text: string) => {
    if (!text || !isOnline) return;
    
    setAnalyzingEmotions(true);
    try {
      const res = await apiFetch('/api/ai/analyze-emotions', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      
      if (res.ok) {
        const data = await res.json();
        
        if (data.emotions) {
          setCurrentEmotions(data.emotions);
        }
        if (data.dominant_emotion) {
          setDominantEmotion(data.dominant_emotion);
        }
        if (data.stress_level) {
          setStressLevel(data.stress_level);
        }
        if (data.patient_distress !== undefined) {
          setPatientDistress(data.patient_distress);
        }
      }
    } catch (e) {
      console.error('Emotion analysis error:', e);
    } finally {
      setAnalyzingEmotions(false);
    }
  };

  const detectLanguage = async (text: string) => {
    if (!text || !isOnline) return;
    
    try {
      const res = await apiFetch('/api/ai/detect-language', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      
      if (res.ok) {
        const data = await res.json();
        if (data.detected_languages) {
          setDetectedLanguages(data.detected_languages);
        }
      }
    } catch (e) {
      console.error('Language detection error:', e);
    }
  };

  const generateLiveNotes = async (transcript: string) => {
    if (!transcript) return;
    
    const notes: LiveNote[] = [];
    const lowerTranscript = transcript.toLowerCase();
    
    // Extract symptoms
    const symptomPatterns = ['pain', 'fever', 'headache', 'cough', 'nausea', 'vomiting', 
      'dizziness', 'fatigue', 'weakness', 'swelling', 'breathing difficulty', 'chest pain',
      'abdominal pain', 'back pain', 'joint pain', 'sore throat'];
    const foundSymptoms = symptomPatterns.filter(s => lowerTranscript.includes(s));
    if (foundSymptoms.length > 0) {
      notes.push({ field: 'Symptoms', value: foundSymptoms.join(', '), timestamp: Date.now(), isNew: true });
    }
    
    // Extract duration
    const durationMatch = transcript.match(/(\d+)\s*(day|week|month|hour|year)s?/gi);
    if (durationMatch) {
      notes.push({ field: 'Duration', value: durationMatch[0], timestamp: Date.now(), isNew: true });
    }
    
    // Extract severity indicators
    const severityWords = ['severe', 'mild', 'moderate', 'intense', 'unbearable', 'chronic', 'acute'];
    const foundSeverity = severityWords.filter(s => lowerTranscript.includes(s));
    if (foundSeverity.length > 0) {
      notes.push({ field: 'Severity', value: foundSeverity.join(', '), timestamp: Date.now(), isNew: true });
    }
    
    // Extract medications mentioned
    const medPatterns = ['paracetamol', 'ibuprofen', 'aspirin', 'antibiotic', 'medicine', 
      'tablet', 'capsule', 'syrup', 'injection'];
    const foundMeds = medPatterns.filter(m => lowerTranscript.includes(m));
    if (foundMeds.length > 0) {
      notes.push({ field: 'Medications Mentioned', value: foundMeds.join(', '), timestamp: Date.now(), isNew: true });
    }

    // Extract body parts
    const bodyParts = ['head', 'chest', 'stomach', 'back', 'arm', 'leg', 'throat', 
      'eye', 'ear', 'nose', 'neck', 'shoulder', 'knee', 'ankle'];
    const foundParts = bodyParts.filter(p => lowerTranscript.includes(p));
    if (foundParts.length > 0) {
      notes.push({ field: 'Affected Areas', value: foundParts.join(', '), timestamp: Date.now(), isNew: true });
    }

    setLiveNotes(prev => {
      const existingFields = new Set(prev.map(n => n.field));
      const newNotes = notes.filter(n => !existingFields.has(n.field));
      return [...prev.map(n => ({ ...n, isNew: false })), ...newNotes];
    });
    
    // Auto-scroll notes
    setTimeout(() => {
      notesScrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const generateClinicalRecord = async () => {
    const fullTranscript = transcriptSegments.map(s => 
      `${s.speaker === 'doctor' ? 'Doctor' : s.speaker === 'patient' ? 'Patient' : ''}: ${s.text}`
    ).join('\n');
    
    if (!fullTranscript) { 
      Alert.alert('Error', 'No transcript available. Please record a conversation first.'); 
      return; 
    }
    
    setGenerating(true);
    try {
      const res = await apiFetch('/api/ai/generate-clinical-record', {
        method: 'POST',
        body: JSON.stringify({ 
          transcript: fullTranscript, 
          language: selectedLang, 
          patient_info: selectedPatient,
          detected_emotions: currentEmotions,
          stress_level: stressLevel,
          patient_distress: patientDistress,
        }),
      });
      
      if (res.ok) {
        const data = await res.json();
        setClinicalRecord(data.clinical_record);
        
        // Update consultation in database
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
    } catch (e: any) { 
      Alert.alert('Error', e.message); 
    }
    finally { setGenerating(false); }
  };

  const formatDuration = (s: number) => {
    const mins = Math.floor(s / 60).toString().padStart(2, '0');
    const secs = (s % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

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
          <TouchableOpacity 
            testID="select-patient-btn" 
            style={styles.pickerBtn} 
            onPress={() => setShowPatientPicker(!showPatientPicker)} 
            activeOpacity={0.7}
          >
            <Ionicons name="person" size={20} color={selectedPatient ? Colors.primary.main : Colors.text.tertiary} />
            <Text style={[styles.pickerText, selectedPatient && styles.pickerTextSelected]}>
              {selectedPatient ? selectedPatient.name : 'Choose a patient...'}
            </Text>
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
                <ScrollView style={{ maxHeight: 200 }}>
                  {patients.map(p => (
                    <TouchableOpacity 
                      key={p.patient_id} 
                      style={[styles.pickerItem, selectedPatient?.patient_id === p.patient_id && styles.pickerItemSelected]}
                      onPress={() => { setSelectedPatient(p); setShowPatientPicker(false); }}
                    >
                      <Text style={styles.pickerItemText}>{p.name} - {p.age}y, {p.gender}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          <Text style={[styles.label, { marginTop: Spacing.xl }]}>Conversation Language</Text>
          <TouchableOpacity 
            testID="select-language-btn" 
            style={styles.pickerBtn} 
            onPress={() => setShowLangPicker(!showLangPicker)} 
            activeOpacity={0.7}
          >
            <Ionicons name="language" size={20} color={Colors.primary.main} />
            <Text style={[styles.pickerText, styles.pickerTextSelected]}>{langName}</Text>
            <Ionicons name={showLangPicker ? 'chevron-up' : 'chevron-down'} size={20} color={Colors.text.tertiary} />
          </TouchableOpacity>
          
          {showLangPicker && (
            <View style={styles.pickerDropdown}>
              <ScrollView style={{ maxHeight: 250 }}>
                {LANGUAGES.map(l => (
                  <TouchableOpacity 
                    key={l.code} 
                    style={[styles.pickerItem, selectedLang === l.code && styles.pickerItemSelected]}
                    onPress={() => { setSelectedLang(l.code); setShowLangPicker(false); }}
                  >
                    <Text style={styles.pickerItemText}>{l.nativeName} ({l.name})</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          <View style={styles.consentCard}>
            <TouchableOpacity 
              testID="consent-checkbox" 
              style={styles.consentRow} 
              onPress={() => setConsentGiven(!consentGiven)} 
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, consentGiven && styles.checkboxChecked]}>
                {consentGiven && <Ionicons name="checkmark" size={16} color={Colors.primary.contrast} />}
              </View>
              <Text style={styles.consentText}>
                Patient has given consent for recording and AI analysis of this consultation
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity 
            testID="start-consultation-btn" 
            style={[styles.startBtn, (!selectedPatient || !consentGiven) && styles.startBtnDisabled]}
            onPress={startConsultation} 
            disabled={!selectedPatient || !consentGiven} 
            activeOpacity={0.7}
          >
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
        {/* Header */}
        <View style={styles.recordHeader}>
          <TouchableOpacity 
            testID="back-from-record" 
            onPress={() => { 
              if (transcriptSegments.length > 0) {
                Alert.alert(
                  'Leave Recording?',
                  'You have unsaved transcript. Generate clinical record before leaving?',
                  [
                    { text: 'Leave', style: 'destructive', onPress: () => router.back() },
                    { text: 'Generate Record', onPress: generateClinicalRecord },
                    { text: 'Cancel', style: 'cancel' },
                  ]
                );
              } else {
                router.back();
              }
            }} 
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          
          <View style={styles.recordHeaderCenter}>
            <View style={styles.recordingStatusRow}>
              {isRecording && (
                <Animated.View style={[styles.recordingDot, { transform: [{ scale: pulseAnim }] }]} />
              )}
              <Text style={styles.headerTitle}>
                {isRecording ? 'Recording...' : 'Consultation'}
              </Text>
            </View>
            <View style={styles.headerBadges}>
              <NetworkStatusBadge isOnline={isOnline} pendingSync={pendingSync} small />
              {detectedLanguages.length > 0 && (
                <View style={styles.langBadge}>
                  <Ionicons name="globe" size={10} color={Colors.status.info} />
                  <Text style={styles.langBadgeText}>
                    {detectedLanguages.slice(0, 2).map(l => l.code.toUpperCase()).join('+')}
                  </Text>
                </View>
              )}
            </View>
          </View>
          
          <TouchableOpacity 
            style={styles.viewToggle} 
            onPress={() => setShowSplitView(!showSplitView)}
          >
            <Ionicons 
              name={showSplitView ? 'contract' : 'expand'} 
              size={20} 
              color={Colors.primary.main} 
            />
          </TouchableOpacity>
        </View>

        {/* Patient Info & Current Emotion */}
        <View style={styles.patientBar}>
          <View style={styles.patientInfo}>
            <Ionicons name="person-circle" size={32} color={Colors.primary.main} />
            <View>
              <Text style={styles.patientName}>{selectedPatient?.name}</Text>
              <Text style={styles.patientMeta}>
                {selectedPatient?.age}y, {selectedPatient?.gender}
              </Text>
            </View>
          </View>
          
          {/* Emotion Indicator */}
          <View style={styles.emotionSection}>
            {analyzingEmotions ? (
              <ActivityIndicator size="small" color={Colors.primary.main} />
            ) : (
              <DominantEmotionBadge emotion={dominantEmotion} />
            )}
            {patientDistress && (
              <View style={styles.distressBadge}>
                <Ionicons name="warning" size={12} color="#fff" />
                <Text style={styles.distressText}>Distress</Text>
              </View>
            )}
          </View>
        </View>

        {/* Emotion Badges Row */}
        {currentEmotions.length > 0 && (
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            style={styles.emotionBadgesContainer}
            contentContainerStyle={styles.emotionBadgesContent}
          >
            {currentEmotions.map((emotion, i) => (
              <EmotionBadgeChip key={i} emotion={emotion} />
            ))}
            {stressLevel !== 'low' && (
              <View style={[styles.stressBadge, stressLevel === 'high' && styles.stressBadgeHigh]}>
                <Ionicons name="pulse" size={12} color={stressLevel === 'high' ? '#fff' : Colors.status.warning} />
                <Text style={[styles.stressBadgeText, stressLevel === 'high' && { color: '#fff' }]}>
                  {stressLevel.charAt(0).toUpperCase() + stressLevel.slice(1)} Stress
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* Real-time Voice Waveform Visualizer */}
        <View style={styles.waveformSection}>
          <View style={styles.waveformContainer}>
            {waveformAnimations.map((anim, i) => (
              <Animated.View
                key={i}
                style={[
                  styles.waveformBar,
                  {
                    height: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [4, 50],
                    }),
                    backgroundColor: isRecording 
                      ? Colors.status.error 
                      : Colors.primary.main,
                    opacity: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.3, 1],
                    }),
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
            style={[styles.micButton, isRecording && styles.micButtonRecording]}
            onPress={isRecording ? stopRecording : startRecording}
            activeOpacity={0.7}
          >
            <Animated.View style={isRecording ? { transform: [{ scale: pulseAnim }] } : undefined}>
              <Ionicons 
                name={isRecording ? 'stop' : 'mic'} 
                size={36} 
                color={Colors.primary.contrast} 
              />
            </Animated.View>
          </TouchableOpacity>
          <Text style={styles.recordHint}>
            {isRecording ? 'Tap to stop recording' : 'Tap to start recording'}
          </Text>
        </View>

        {/* Split View: Transcript + Live Notes */}
        {showSplitView ? (
          <View style={styles.splitContainer}>
            {/* Left Panel: Live Transcript */}
            <View style={styles.splitPanel}>
              <View style={styles.panelHeader}>
                <Ionicons name="chatbubbles" size={14} color={Colors.primary.main} />
                <Text style={styles.panelTitle}>Live Transcript</Text>
                {transcriptSegments.length > 0 && (
                  <Text style={styles.panelCount}>{transcriptSegments.length}</Text>
                )}
              </View>
              
              <ScrollView 
                ref={transcriptScrollRef} 
                style={styles.panelContent}
                contentContainerStyle={{ paddingBottom: 16 }}
              >
                {transcribing && (
                  <View style={styles.transcribingBox}>
                    <ActivityIndicator size="small" color={Colors.primary.main} />
                    <Text style={styles.transcribingText}>Transcribing with AI...</Text>
                  </View>
                )}
                
                {transcriptSegments.map((segment) => (
                  <TranscriptBubble key={segment.id} segment={segment} />
                ))}
                
                {transcriptSegments.length === 0 && !transcribing && (
                  <View style={styles.emptyState}>
                    <Ionicons name="mic-outline" size={40} color={Colors.text.tertiary} />
                    <Text style={styles.emptyText}>
                      Start recording to see{'\n'}live transcript
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>

            {/* Right Panel: Live Clinical Notes */}
            <View style={styles.splitPanel}>
              <View style={styles.panelHeader}>
                <Ionicons name="document-text" size={14} color={Colors.status.success} />
                <Text style={styles.panelTitle}>Live Notes</Text>
                {liveNotes.length > 0 && (
                  <Text style={styles.panelCount}>{liveNotes.length}</Text>
                )}
              </View>
              
              <ScrollView 
                ref={notesScrollRef} 
                style={styles.panelContent}
                contentContainerStyle={{ paddingBottom: 16 }}
              >
                {liveNotes.map((note, i) => (
                  <LiveNoteCard key={i} note={note} />
                ))}
                
                {liveNotes.length === 0 && (
                  <View style={styles.emptyState}>
                    <Ionicons name="document-outline" size={40} color={Colors.text.tertiary} />
                    <Text style={styles.emptyText}>
                      Clinical notes will{'\n'}appear here
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>
          </View>
        ) : (
          // Full width transcript view
          <ScrollView 
            ref={transcriptScrollRef} 
            style={styles.fullTranscriptView}
            contentContainerStyle={{ paddingBottom: 100 }}
          >
            {transcribing && (
              <View style={styles.transcribingBox}>
                <ActivityIndicator size="small" color={Colors.primary.main} />
                <Text style={styles.transcribingText}>Processing with AI...</Text>
              </View>
            )}
            {transcriptSegments.map((segment) => (
              <TranscriptBubble key={segment.id} segment={segment} showFull />
            ))}
          </ScrollView>
        )}

        {/* Action Buttons */}
        {transcriptSegments.length > 0 && !isRecording && (
          <View style={styles.actionBar}>
            <TouchableOpacity 
              testID="record-more-btn" 
              style={styles.secondaryActionBtn} 
              onPress={startRecording}
              activeOpacity={0.7}
            >
              <Ionicons name="mic" size={18} color={Colors.primary.main} />
              <Text style={styles.secondaryActionText}>Record More</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              testID="generate-record-btn" 
              style={styles.primaryActionBtn} 
              onPress={generateClinicalRecord} 
              disabled={generating}
              activeOpacity={0.7}
            >
              {generating ? (
                <ActivityIndicator size="small" color={Colors.primary.contrast} />
              ) : (
                <>
                  <Ionicons name="sparkles" size={18} color={Colors.primary.contrast} />
                  <Text style={styles.primaryActionText}>Generate Record</Text>
                </>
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
      <ScrollView contentContainerStyle={styles.reviewContent}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-from-review" onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>AI Analysis</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Detected Languages */}
        {detectedLanguages.length > 0 && (
          <View style={styles.languageSection}>
            <Ionicons name="globe" size={18} color={Colors.status.info} />
            <Text style={styles.languageLabel}>Languages:</Text>
            {detectedLanguages.map((lang, i) => (
              <View key={i} style={styles.languageChip}>
                <Text style={styles.languageChipText}>
                  {lang.name || lang.code.toUpperCase()}
                  {lang.percentage && ` (${lang.percentage}%)`}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Emotion Summary */}
        {currentEmotions.length > 0 && (
          <View style={styles.emotionSummaryCard}>
            <Text style={styles.summaryTitle}>Emotional Analysis</Text>
            <View style={styles.emotionSummaryContent}>
              <View style={styles.dominantEmotionBox}>
                <Text style={styles.dominantLabel}>Dominant</Text>
                <DominantEmotionBadge emotion={dominantEmotion} large />
              </View>
              <View style={styles.emotionMetrics}>
                <View style={styles.metricRow}>
                  <Text style={styles.metricLabel}>Stress Level</Text>
                  <View style={[
                    styles.stressIndicator,
                    stressLevel === 'high' && styles.stressHigh,
                    stressLevel === 'moderate' && styles.stressModerate,
                  ]}>
                    <Text style={styles.stressText}>{stressLevel}</Text>
                  </View>
                </View>
                {patientDistress && (
                  <View style={styles.distressAlert}>
                    <Ionicons name="warning" size={14} color="#dc2626" />
                    <Text style={styles.distressAlertText}>Patient Distress Detected</Text>
                  </View>
                )}
              </View>
            </View>
            <View style={styles.emotionChipsReview}>
              {currentEmotions.map((em, i) => (
                <EmotionBadgeChip key={i} emotion={em} />
              ))}
            </View>
          </View>
        )}

        {/* Clinical Record */}
        {clinicalRecord && (
          <>
            {/* Severity Banner */}
            {clinicalRecord.severity && (
              <SeverityBanner 
                severity={clinicalRecord.severity} 
                reasoning={clinicalRecord.severity_reasoning} 
              />
            )}

            {/* Red Flags */}
            {clinicalRecord.red_flags?.length > 0 && (
              <RedFlagsSection flags={clinicalRecord.red_flags} />
            )}

            <RecordSection icon="alert-circle" title="Chief Complaint" content={clinicalRecord.chief_complaint} />
            <RecordSection icon="time" title="History of Present Illness" content={clinicalRecord.history_of_present_illness} />
            <RecordSection icon="medkit" title="Diagnosis" content={clinicalRecord.diagnosis} />
            
            {/* Differential Diagnoses */}
            {clinicalRecord.differential_diagnoses?.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="analytics" size={18} color={Colors.primary.main} />
                  <Text style={styles.sectionTitle}>Differential Diagnoses</Text>
                </View>
                {clinicalRecord.differential_diagnoses.map((dx: any, i: number) => (
                  <DifferentialCard key={i} dx={dx} />
                ))}
              </View>
            )}
            
            {/* Prescription */}
            {clinicalRecord.prescription?.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Ionicons name="medical" size={18} color={Colors.primary.main} />
                  <Text style={styles.sectionTitle}>Prescription</Text>
                </View>
                {clinicalRecord.prescription.map((med: any, i: number) => (
                  <View key={i} style={styles.medCard}>
                    <Text style={styles.medName}>{med.medication || med.name}</Text>
                    <Text style={styles.medDetail}>
                      {med.dosage} | {med.frequency} | {med.duration}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <RecordSection icon="calendar" title="Follow-up" content={clinicalRecord.follow_up} />
            <RecordSection icon="reader" title="Additional Notes" content={clinicalRecord.additional_notes} />
          </>
        )}

        <TouchableOpacity 
          testID="view-consultation-btn" 
          style={styles.viewConsultationBtn}
          onPress={() => consultationId && router.push(`/consultation/${consultationId}`)} 
          activeOpacity={0.7}
        >
          <Ionicons name="document-text" size={20} color={Colors.primary.contrast} />
          <Text style={styles.viewConsultationText}>View Full Consultation</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ========= Sub-Components =========

function NetworkStatusBadge({ isOnline, pendingSync, small = false }: { isOnline: boolean; pendingSync: number; small?: boolean }) {
  return (
    <View style={[
      styles.networkBadge, 
      !isOnline && styles.networkOffline,
      small && styles.networkSmall
    ]}>
      <View style={[styles.networkDot, { backgroundColor: isOnline ? Colors.status.success : Colors.status.error }]} />
      <Text style={[styles.networkText, small && { fontSize: 10 }]}>
        {isOnline ? 'Online' : 'Offline'}
      </Text>
      {pendingSync > 0 && (
        <View style={styles.syncIndicator}>
          <Ionicons name="cloud-upload" size={small ? 10 : 12} color={Colors.status.warning} />
          <Text style={styles.syncCount}>{pendingSync}</Text>
        </View>
      )}
    </View>
  );
}

function DominantEmotionBadge({ emotion, large = false }: { emotion: string; large?: boolean }) {
  const emotionData = EMOTIONS[emotion] || EMOTIONS.neutral;
  return (
    <View style={[
      styles.dominantBadge, 
      { backgroundColor: emotionData.color + '15' },
      large && styles.dominantBadgeLarge
    ]}>
      <Ionicons 
        name={emotionData.icon as any} 
        size={large ? 20 : 14} 
        color={emotionData.color} 
      />
      <Text style={[
        styles.dominantBadgeText, 
        { color: emotionData.color },
        large && { fontSize: FontSizes.sm }
      ]}>
        {emotionData.label}
      </Text>
    </View>
  );
}

function EmotionBadgeChip({ emotion }: { emotion: EmotionBadge }) {
  const emotionData = EMOTIONS[emotion.type] || EMOTIONS.neutral;
  const confidence = Math.round(emotion.confidence * 100);
  
  return (
    <View style={[styles.emotionChip, { backgroundColor: emotionData.color + '12' }]}>
      <Ionicons name={emotionData.icon as any} size={12} color={emotionData.color} />
      <Text style={[styles.emotionChipLabel, { color: emotionData.color }]}>
        {emotionData.label}
      </Text>
      <View style={[styles.confidenceDot, { backgroundColor: emotionData.color }]}>
        <Text style={styles.confidenceText}>{confidence}%</Text>
      </View>
    </View>
  );
}

function TranscriptBubble({ segment, showFull = false }: { segment: TranscriptSegment; showFull?: boolean }) {
  const isDoctor = segment.speaker === 'doctor';
  const emotionData = EMOTIONS[segment.emotion || 'neutral'];
  
  return (
    <View style={[
      styles.transcriptBubble, 
      isDoctor ? styles.doctorBubble : styles.patientBubble,
      showFull && styles.bubbleFull
    ]}>
      <View style={styles.bubbleHeader}>
        <View style={[styles.speakerTag, { backgroundColor: isDoctor ? Colors.primary.main : Colors.status.success }]}>
          <Ionicons name={isDoctor ? 'medkit' : 'person'} size={10} color="#fff" />
          <Text style={styles.speakerLabel}>{isDoctor ? 'Doctor' : 'Patient'}</Text>
        </View>
        
        {segment.emotion && segment.emotion !== 'neutral' && (
          <View style={[styles.miniEmotionTag, { backgroundColor: emotionData.color + '20' }]}>
            <Ionicons name={emotionData.icon as any} size={10} color={emotionData.color} />
          </View>
        )}
        
        {segment.language && (
          <Text style={styles.langTag}>{segment.language.toUpperCase()}</Text>
        )}
      </View>
      <Text style={styles.bubbleText}>{segment.text}</Text>
    </View>
  );
}

function LiveNoteCard({ note }: { note: LiveNote }) {
  return (
    <Animated.View style={[styles.liveNoteCard, note.isNew && styles.liveNoteNew]}>
      <Text style={styles.noteField}>{note.field}</Text>
      <Text style={styles.noteValue}>{note.value}</Text>
    </Animated.View>
  );
}

function SeverityBanner({ severity, reasoning }: { severity: string; reasoning?: string }) {
  const colors: Record<string, { bg: string; text: string; icon: string }> = {
    mild: { bg: '#10b98115', text: '#10b981', icon: 'checkmark-circle' },
    moderate: { bg: '#f59e0b15', text: '#f59e0b', icon: 'alert-circle' },
    severe: { bg: '#ef444415', text: '#ef4444', icon: 'warning' },
    emergency: { bg: '#dc262615', text: '#dc2626', icon: 'flash' },
  };
  const config = colors[severity] || colors.moderate;
  
  return (
    <View style={[styles.severityBanner, { backgroundColor: config.bg }]}>
      <Ionicons name={config.icon as any} size={24} color={config.text} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.severityTitle, { color: config.text }]}>
          Severity: {severity.charAt(0).toUpperCase() + severity.slice(1)}
        </Text>
        {reasoning && <Text style={[styles.severityReason, { color: config.text }]}>{reasoning}</Text>}
      </View>
    </View>
  );
}

function RedFlagsSection({ flags }: { flags: any[] }) {
  return (
    <View style={styles.redFlagsCard}>
      <View style={styles.redFlagsHeader}>
        <Ionicons name="warning" size={18} color="#dc2626" />
        <Text style={styles.redFlagsTitle}>Red Flag Alerts</Text>
      </View>
      {flags.map((flag, i) => (
        <View key={i} style={styles.redFlagItem}>
          <View style={[
            styles.urgencyDot,
            { backgroundColor: flag.urgency === 'immediate' ? '#dc2626' : flag.urgency === 'urgent' ? '#f59e0b' : '#3b82f6' }
          ]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.redFlagText}>{flag.flag}</Text>
            <Text style={styles.urgencyText}>{flag.urgency?.toUpperCase()}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function RecordSection({ icon, title, content }: { icon: string; title: string; content?: string }) {
  if (!content) return null;
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon as any} size={18} color={Colors.primary.main} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <Text style={styles.sectionContent}>{content}</Text>
    </View>
  );
}

function DifferentialCard({ dx }: { dx: any }) {
  const confidence = dx.confidence || 0;
  return (
    <View style={styles.dxCard}>
      <View style={styles.dxHeader}>
        <Text style={styles.dxName}>{dx.condition}</Text>
        <View style={styles.confBadge}>
          <Text style={styles.confBadgeText}>{confidence}%</Text>
        </View>
      </View>
      {dx.reasoning && <Text style={styles.dxReason}>{dx.reasoning}</Text>}
      <View style={styles.confBarBg}>
        <View style={[
          styles.confBarFill,
          { 
            width: `${confidence}%`,
            backgroundColor: confidence > 70 ? Colors.status.success : confidence > 40 ? Colors.status.warning : Colors.text.tertiary
          }
        ]} />
      </View>
    </View>
  );
}

// ========= Styles =========
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  reviewContent: { padding: Spacing.l, paddingBottom: 100 },
  
  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  
  // Record Header
  recordHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.m, backgroundColor: Colors.background.paper, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  recordHeaderCenter: { flex: 1, alignItems: 'center' },
  recordingStatusRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.status.error },
  headerBadges: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: 4 },
  viewToggle: { width: 40, height: 40, borderRadius: Radius.m, backgroundColor: Colors.primary.main + '10', justifyContent: 'center', alignItems: 'center' },
  
  // Network Badge
  networkBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.status.success + '12', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, gap: Spacing.xs },
  networkOffline: { backgroundColor: Colors.status.error + '12' },
  networkSmall: { paddingHorizontal: Spacing.s, paddingVertical: 2 },
  networkDot: { width: 6, height: 6, borderRadius: 3 },
  networkText: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.secondary },
  syncIndicator: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 4 },
  syncCount: { fontSize: 10, fontWeight: '600', color: Colors.status.warning },
  
  // Language Badge
  langBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.status.info + '12', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.full, gap: 2 },
  langBadgeText: { fontSize: 10, fontWeight: '600', color: Colors.status.info },
  
  // Patient Bar
  patientBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.l, paddingVertical: Spacing.m, backgroundColor: Colors.background.subtle, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  patientInfo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  patientName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  patientMeta: { fontSize: FontSizes.xs, color: Colors.text.tertiary },
  emotionSection: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  
  // Dominant Emotion Badge
  dominantBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, borderRadius: Radius.full, gap: Spacing.xs },
  dominantBadgeLarge: { paddingHorizontal: Spacing.l, paddingVertical: Spacing.s },
  dominantBadgeText: { fontSize: FontSizes.xs, fontWeight: '600' },
  
  // Distress Badge
  distressBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#dc2626', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.full, gap: 3 },
  distressText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  
  // Emotion Badges Container
  emotionBadgesContainer: { maxHeight: 36, backgroundColor: Colors.background.paper, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  emotionBadgesContent: { paddingHorizontal: Spacing.m, paddingVertical: Spacing.xs, gap: Spacing.xs, flexDirection: 'row' },
  
  // Emotion Chip
  emotionChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.s, paddingVertical: 3, borderRadius: Radius.full, gap: 4 },
  emotionChipLabel: { fontSize: 10, fontWeight: '600' },
  confidenceDot: { paddingHorizontal: 4, paddingVertical: 1, borderRadius: Radius.s },
  confidenceText: { fontSize: 8, fontWeight: '700', color: '#fff' },
  
  // Stress Badge
  stressBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.status.warning + '15', paddingHorizontal: Spacing.s, paddingVertical: 3, borderRadius: Radius.full, gap: 4 },
  stressBadgeHigh: { backgroundColor: Colors.status.error },
  stressBadgeText: { fontSize: 10, fontWeight: '600', color: Colors.status.warning },
  
  // Waveform Section
  waveformSection: { alignItems: 'center', paddingVertical: Spacing.l, backgroundColor: Colors.background.paper, marginHorizontal: Spacing.m, marginTop: Spacing.m, borderRadius: Radius.xl, ...Shadows.sm },
  waveformContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 60, gap: 3, paddingHorizontal: Spacing.m },
  waveformBar: { width: 4, borderRadius: 2, minHeight: 4 },
  durationText: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary, marginTop: Spacing.m },
  
  // Recording Controls
  recordingControls: { alignItems: 'center', paddingVertical: Spacing.m },
  micButton: { width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', ...Shadows.md },
  micButtonRecording: { backgroundColor: Colors.status.error },
  recordHint: { fontSize: FontSizes.sm, color: Colors.text.tertiary, marginTop: Spacing.s },
  
  // Split View
  splitContainer: { flex: 1, flexDirection: 'row', paddingHorizontal: Spacing.s, gap: Spacing.s, paddingTop: Spacing.s },
  splitPanel: { flex: 1, backgroundColor: Colors.background.paper, borderRadius: Radius.l, overflow: 'hidden', ...Shadows.sm },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, backgroundColor: Colors.background.subtle, borderBottomWidth: 1, borderBottomColor: Colors.border.light },
  panelTitle: { flex: 1, fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.secondary },
  panelCount: { fontSize: 10, fontWeight: '700', color: Colors.primary.main, backgroundColor: Colors.primary.main + '15', paddingHorizontal: 6, paddingVertical: 2, borderRadius: Radius.s },
  panelContent: { flex: 1, padding: Spacing.s },
  
  // Full Transcript View
  fullTranscriptView: { flex: 1, paddingHorizontal: Spacing.m },
  
  // Empty State
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.xl },
  emptyText: { fontSize: FontSizes.sm, color: Colors.text.tertiary, textAlign: 'center', marginTop: Spacing.s },
  
  // Transcribing Box
  transcribingBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, padding: Spacing.m, backgroundColor: Colors.primary.main + '08', borderRadius: Radius.m, marginBottom: Spacing.s },
  transcribingText: { fontSize: FontSizes.sm, color: Colors.primary.main, fontWeight: '500' },
  
  // Transcript Bubble
  transcriptBubble: { marginBottom: Spacing.s, padding: Spacing.m, borderRadius: Radius.l, maxWidth: '95%' },
  bubbleFull: { maxWidth: '100%' },
  doctorBubble: { backgroundColor: Colors.primary.main + '10', alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  patientBubble: { backgroundColor: Colors.status.success + '10', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginBottom: Spacing.xs },
  speakerTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: Radius.s, gap: 3 },
  speakerLabel: { fontSize: 9, fontWeight: '700', color: '#fff' },
  miniEmotionTag: { width: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  langTag: { fontSize: 8, fontWeight: '700', color: Colors.text.tertiary, backgroundColor: Colors.background.subtle, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 3 },
  bubbleText: { fontSize: FontSizes.sm, color: Colors.text.primary, lineHeight: 20 },
  
  // Live Note Card
  liveNoteCard: { backgroundColor: Colors.status.success + '08', borderRadius: Radius.m, padding: Spacing.s, marginBottom: Spacing.xs, borderLeftWidth: 3, borderLeftColor: Colors.status.success },
  liveNoteNew: { borderLeftColor: Colors.primary.main },
  noteField: { fontSize: 10, fontWeight: '700', color: Colors.status.success, textTransform: 'uppercase' },
  noteValue: { fontSize: FontSizes.sm, color: Colors.text.primary, marginTop: 2 },
  
  // Action Bar
  actionBar: { flexDirection: 'row', gap: Spacing.s, padding: Spacing.m, backgroundColor: Colors.background.paper, borderTopWidth: 1, borderTopColor: Colors.border.light },
  primaryActionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.m },
  primaryActionText: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.primary.contrast },
  secondaryActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs, backgroundColor: Colors.background.subtle, borderRadius: Radius.l, paddingVertical: Spacing.m, paddingHorizontal: Spacing.l, borderWidth: 1, borderColor: Colors.border.light },
  secondaryActionText: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.primary.main },
  
  // Picker Styles
  label: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  pickerBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, borderWidth: 1, borderColor: Colors.border.light, gap: Spacing.s, ...Shadows.sm },
  pickerText: { flex: 1, fontSize: FontSizes.base, color: Colors.text.tertiary },
  pickerTextSelected: { color: Colors.text.primary, fontWeight: '500' },
  pickerDropdown: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, marginTop: Spacing.xs, borderWidth: 1, borderColor: Colors.border.light, ...Shadows.md, overflow: 'hidden' },
  pickerItem: { paddingHorizontal: Spacing.l, paddingVertical: Spacing.m, flexDirection: 'row', alignItems: 'center', gap: Spacing.s },
  pickerItemSelected: { backgroundColor: Colors.primary.main + '10' },
  pickerItemText: { fontSize: FontSizes.base, color: Colors.text.primary },
  
  // Consent Card
  consentCard: { backgroundColor: Colors.status.info + '08', borderRadius: Radius.l, padding: Spacing.l, marginTop: Spacing.xl, borderWidth: 1, borderColor: Colors.status.info + '20' },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.m },
  checkbox: { width: 24, height: 24, borderRadius: Radius.s, borderWidth: 2, borderColor: Colors.border.medium, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  checkboxChecked: { backgroundColor: Colors.primary.main, borderColor: Colors.primary.main },
  consentText: { flex: 1, fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 20 },
  
  // Start Button
  startBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l, marginTop: Spacing.xl },
  startBtnDisabled: { opacity: 0.5 },
  startBtnText: { fontSize: FontSizes.lg, fontWeight: '600', color: Colors.primary.contrast },
  
  // Review Styles
  languageSection: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.s, marginBottom: Spacing.l, padding: Spacing.m, backgroundColor: Colors.status.info + '08', borderRadius: Radius.l },
  languageLabel: { fontSize: FontSizes.sm, color: Colors.text.secondary },
  languageChip: { backgroundColor: Colors.status.info, paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  languageChipText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  
  // Emotion Summary Card
  emotionSummaryCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.l, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  summaryTitle: { fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary, marginBottom: Spacing.m },
  emotionSummaryContent: { flexDirection: 'row', gap: Spacing.l },
  dominantEmotionBox: { alignItems: 'center' },
  dominantLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginBottom: Spacing.xs },
  emotionMetrics: { flex: 1 },
  metricRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.s },
  metricLabel: { fontSize: FontSizes.xs, color: Colors.text.secondary },
  stressIndicator: { backgroundColor: Colors.status.success + '15', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  stressModerate: { backgroundColor: Colors.status.warning + '15' },
  stressHigh: { backgroundColor: Colors.status.error + '15' },
  stressText: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.text.primary, textTransform: 'capitalize' },
  distressAlert: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: '#dc262610', padding: Spacing.s, borderRadius: Radius.s },
  distressAlertText: { fontSize: FontSizes.xs, fontWeight: '600', color: '#dc2626' },
  emotionChipsReview: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginTop: Spacing.m, paddingTop: Spacing.m, borderTopWidth: 1, borderTopColor: Colors.border.light },
  
  // Severity Banner
  severityBanner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.m, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m },
  severityTitle: { fontSize: FontSizes.base, fontWeight: '700' },
  severityReason: { fontSize: FontSizes.xs, marginTop: 2, opacity: 0.8 },
  
  // Red Flags
  redFlagsCard: { backgroundColor: '#dc262608', borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m, borderWidth: 1, borderColor: '#dc262620' },
  redFlagsHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.m },
  redFlagsTitle: { fontSize: FontSizes.sm, fontWeight: '700', color: '#dc2626' },
  redFlagItem: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.s, marginBottom: Spacing.s },
  urgencyDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  redFlagText: { fontSize: FontSizes.sm, color: Colors.text.primary, fontWeight: '500' },
  urgencyText: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginTop: 2 },
  
  // Section Card
  sectionCard: { backgroundColor: Colors.background.paper, borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.s, marginBottom: Spacing.s },
  sectionTitle: { fontSize: FontSizes.sm, fontWeight: '700', color: Colors.text.primary },
  sectionContent: { fontSize: FontSizes.sm, color: Colors.text.secondary, lineHeight: 22 },
  
  // Differential Card
  dxCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  dxHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dxName: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.primary },
  confBadge: { backgroundColor: Colors.primary.main + '15', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  confBadgeText: { fontSize: FontSizes.xs, fontWeight: '700', color: Colors.primary.main },
  dxReason: { fontSize: FontSizes.xs, color: Colors.text.secondary, marginTop: Spacing.xs },
  confBarBg: { height: 4, backgroundColor: Colors.border.light, borderRadius: 2, marginTop: Spacing.s },
  confBarFill: { height: 4, borderRadius: 2 },
  
  // Medication Card
  medCard: { backgroundColor: Colors.background.subtle, borderRadius: Radius.m, padding: Spacing.m, marginBottom: Spacing.s },
  medName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  medDetail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
  
  // View Consultation Button
  viewConsultationBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s, backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l, marginTop: Spacing.l },
  viewConsultationText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.contrast },
});
