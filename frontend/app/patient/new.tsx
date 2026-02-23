import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

export default function NewPatientScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [weight, setWeight] = useState('');
  const [allergies, setAllergies] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const genders = ['Male', 'Female', 'Other'];
  const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

  const handleSave = async () => {
    if (!name || !age || !gender) {
      Alert.alert('Error', 'Name, age, and gender are required');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          name, age: parseInt(age), gender,
          phone: phone || null, email: email || null,
          blood_group: bloodGroup || null,
          weight: weight ? parseFloat(weight) : null,
          allergies: allergies ? allergies.split(',').map(a => a.trim()) : [],
          medical_history_notes: notes || null,
        }),
      });
      if (res.ok) {
        Alert.alert('Success', 'Patient added successfully');
        router.back();
      } else {
        const err = await res.json();
        Alert.alert('Error', err.detail || 'Failed to add patient');
      }
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="close" size={24} color={Colors.text.primary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>New Patient</Text>
            <View style={{ width: 44 }} />
          </View>

          <InputField label="Full Name *" value={name} onChangeText={setName} placeholder="Patient name" icon="person" testID="patient-name-input" />
          <InputField label="Age *" value={age} onChangeText={setAge} placeholder="25" icon="calendar" keyboardType="numeric" testID="patient-age-input" />

          <Text style={styles.label}>Gender *</Text>
          <View style={styles.chipRow}>
            {genders.map(g => (
              <TouchableOpacity
                key={g}
                testID={`gender-${g.toLowerCase()}-btn`}
                style={[styles.chip, gender === g && styles.chipSelected]}
                onPress={() => setGender(g)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, gender === g && styles.chipTextSelected]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <InputField label="Phone" value={phone} onChangeText={setPhone} placeholder="+91 9876543210" icon="call" keyboardType="phone-pad" testID="patient-phone-input" />
          <InputField label="Email" value={email} onChangeText={setEmail} placeholder="patient@email.com" icon="mail" keyboardType="email-address" testID="patient-email-input" />
          <InputField label="Weight (kg)" value={weight} onChangeText={setWeight} placeholder="70" icon="fitness" keyboardType="numeric" testID="patient-weight-input" />

          <Text style={styles.label}>Blood Group</Text>
          <View style={styles.chipRow}>
            {bloodGroups.map(bg => (
              <TouchableOpacity
                key={bg}
                style={[styles.chipSm, bloodGroup === bg && styles.chipSelected]}
                onPress={() => setBloodGroup(bg)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, bloodGroup === bg && styles.chipTextSelected]}>{bg}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <InputField label="Known Allergies" value={allergies} onChangeText={setAllergies} placeholder="Penicillin, Dust (comma separated)" icon="warning" testID="patient-allergies-input" />
          <InputField label="Medical History Notes" value={notes} onChangeText={setNotes} placeholder="Any relevant medical history..." icon="document-text" multiline testID="patient-notes-input" />

          <TouchableOpacity
            testID="save-patient-btn"
            style={styles.saveBtn}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.7}
          >
            {saving ? (
              <ActivityIndicator color={Colors.primary.contrast} />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={20} color={Colors.primary.contrast} />
                <Text style={styles.saveBtnText}>Save Patient</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InputField({ label, value, onChangeText, placeholder, icon, keyboardType, multiline, testID }: any) {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputWrapper, multiline && { alignItems: 'flex-start' }]}>
        <Ionicons name={icon} size={20} color={Colors.text.tertiary} style={multiline ? { marginTop: 12 } : undefined} />
        <TextInput
          testID={testID}
          style={[styles.input, multiline && { minHeight: 80, textAlignVertical: 'top' }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.text.tertiary}
          keyboardType={keyboardType}
          multiline={multiline}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  content: { padding: Spacing.xl, paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.xl },
  backBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.background.paper, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  headerTitle: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.text.primary },
  inputGroup: { marginBottom: Spacing.l },
  label: { fontSize: FontSizes.sm, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper,
    borderRadius: Radius.m, paddingHorizontal: Spacing.m, borderWidth: 1, borderColor: Colors.border.light,
  },
  input: { flex: 1, paddingVertical: Spacing.m, paddingHorizontal: Spacing.s, fontSize: FontSizes.base, color: Colors.text.primary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.s, marginBottom: Spacing.l },
  chip: {
    paddingHorizontal: Spacing.l, paddingVertical: Spacing.m, borderRadius: Radius.full,
    backgroundColor: Colors.background.paper, borderWidth: 1, borderColor: Colors.border.light,
  },
  chipSm: {
    paddingHorizontal: Spacing.m, paddingVertical: Spacing.s, borderRadius: Radius.full,
    backgroundColor: Colors.background.paper, borderWidth: 1, borderColor: Colors.border.light,
  },
  chipSelected: { backgroundColor: Colors.primary.main, borderColor: Colors.primary.main },
  chipText: { fontSize: FontSizes.sm, fontWeight: '500', color: Colors.text.secondary },
  chipTextSelected: { color: Colors.primary.contrast },
  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.s,
    backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l, marginTop: Spacing.l,
  },
  saveBtnText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.primary.contrast },
});
