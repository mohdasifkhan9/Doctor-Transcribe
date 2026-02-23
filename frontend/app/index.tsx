import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../src/utils/theme';
import { apiFetch, setToken, setUserData, getToken, getUserData } from '../src/utils/api';

export default function LoginScreen() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const token = await getToken();
      if (token) {
        const res = await apiFetch('/api/auth/me');
        if (res.ok) {
          const user = await res.json();
          await setUserData(user);
          router.replace('/(tabs)/dashboard');
          return;
        }
      }
    } catch (e) {}
    setLoading(false);
  };

  const handleSubmit = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }
    if (!isLogin && !name) {
      Alert.alert('Error', 'Please enter your name');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const body: any = { email, password };
      if (!isLogin) {
        body.name = name;
        body.role = 'doctor';
        body.specialty = specialty || undefined;
      }

      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        Alert.alert('Error', err.detail || 'Authentication failed');
        return;
      }

      const data = await res.json();
      await setToken(data.token);
      await setUserData(data.user);
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary.main} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.logoContainer}>
              <Ionicons name="medical" size={40} color={Colors.primary.main} />
            </View>
            <Text style={styles.appName}>MediScribe AI</Text>
            <Text style={styles.tagline}>AI-Powered Healthcare Assistant</Text>
            <Text style={styles.subtitle}>
              Record, transcribe & generate clinical records in 12+ Indian languages
            </Text>
          </View>

          {/* Form Card */}
          <View style={styles.formCard}>
            {/* Toggle */}
            <View style={styles.toggleContainer}>
              <TouchableOpacity
                testID="login-tab-btn"
                style={[styles.toggleBtn, isLogin && styles.toggleBtnActive]}
                onPress={() => setIsLogin(true)}
                activeOpacity={0.7}
              >
                <Text style={[styles.toggleText, isLogin && styles.toggleTextActive]}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="register-tab-btn"
                style={[styles.toggleBtn, !isLogin && styles.toggleBtnActive]}
                onPress={() => setIsLogin(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.toggleText, !isLogin && styles.toggleTextActive]}>Register</Text>
              </TouchableOpacity>
            </View>

            {/* Fields */}
            {!isLogin && (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Full Name</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="person-outline" size={20} color={Colors.text.tertiary} />
                    <TextInput
                      testID="name-input"
                      style={styles.input}
                      value={name}
                      onChangeText={setName}
                      placeholder="Dr. John Doe"
                      placeholderTextColor={Colors.text.tertiary}
                    />
                  </View>
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Specialty</Text>
                  <View style={styles.inputWrapper}>
                    <Ionicons name="medkit-outline" size={20} color={Colors.text.tertiary} />
                    <TextInput
                      testID="specialty-input"
                      style={styles.input}
                      value={specialty}
                      onChangeText={setSpecialty}
                      placeholder="General Medicine"
                      placeholderTextColor={Colors.text.tertiary}
                    />
                  </View>
                </View>
              </>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Email</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={20} color={Colors.text.tertiary} />
                <TextInput
                  testID="email-input"
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="doctor@example.com"
                  placeholderTextColor={Colors.text.tertiary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={20} color={Colors.text.tertiary} />
                <TextInput
                  testID="password-input"
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter password"
                  placeholderTextColor={Colors.text.tertiary}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={Colors.text.tertiary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              testID="submit-btn"
              style={styles.submitBtn}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.7}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitText}>{isLogin ? 'Sign In' : 'Create Account'}</Text>
              )}
            </TouchableOpacity>

            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <TouchableOpacity
              testID="google-login-btn"
              style={styles.googleBtn}
              activeOpacity={0.7}
              onPress={() => {
                Alert.alert(
                  'Google Sign-In',
                  'Google OAuth is available on web preview. Use email/password for mobile testing.'
                );
              }}
            >
              <Ionicons name="logo-google" size={20} color={Colors.text.primary} />
              <Text style={styles.googleText}>Continue with Google</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            Secure & HIPAA compliant healthcare platform
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background.default },
  scrollContent: { flexGrow: 1, padding: Spacing.xl },
  header: { alignItems: 'center', paddingTop: Spacing.xxl, paddingBottom: Spacing.xl },
  logoContainer: {
    width: 72, height: 72, borderRadius: Radius.xl, backgroundColor: Colors.primary.light + '20',
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.l,
  },
  appName: { fontSize: FontSizes.xxxl, fontWeight: '700', color: Colors.primary.dark, marginBottom: Spacing.xs },
  tagline: { fontSize: FontSizes.lg, fontWeight: '600', color: Colors.text.secondary, marginBottom: Spacing.s },
  subtitle: { fontSize: FontSizes.sm, color: Colors.text.tertiary, textAlign: 'center', paddingHorizontal: Spacing.xl },
  formCard: {
    backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.xl,
    ...Shadows.md, borderWidth: 1, borderColor: Colors.border.light,
  },
  toggleContainer: {
    flexDirection: 'row', backgroundColor: Colors.background.subtle, borderRadius: Radius.m,
    padding: 3, marginBottom: Spacing.xl,
  },
  toggleBtn: { flex: 1, paddingVertical: Spacing.m, alignItems: 'center', borderRadius: Radius.s },
  toggleBtnActive: { backgroundColor: Colors.background.paper, ...Shadows.sm },
  toggleText: { fontSize: FontSizes.base, fontWeight: '500', color: Colors.text.tertiary },
  toggleTextActive: { color: Colors.primary.main, fontWeight: '600' },
  inputGroup: { marginBottom: Spacing.l },
  label: { fontSize: FontSizes.sm, fontWeight: '500', color: Colors.text.secondary, marginBottom: Spacing.s },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.subtle,
    borderRadius: Radius.m, paddingHorizontal: Spacing.m, borderWidth: 1, borderColor: Colors.border.light,
  },
  input: { flex: 1, paddingVertical: Spacing.m, paddingHorizontal: Spacing.s, fontSize: FontSizes.base, color: Colors.text.primary },
  submitBtn: {
    backgroundColor: Colors.primary.main, borderRadius: Radius.l, paddingVertical: Spacing.l,
    alignItems: 'center', marginTop: Spacing.s,
  },
  submitText: { color: Colors.text.inverse, fontSize: FontSizes.base, fontWeight: '600' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing.xl },
  dividerLine: { flex: 1, height: 1, backgroundColor: Colors.border.light },
  dividerText: { paddingHorizontal: Spacing.l, fontSize: FontSizes.sm, color: Colors.text.tertiary },
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.background.subtle, borderRadius: Radius.l, paddingVertical: Spacing.l,
    borderWidth: 1, borderColor: Colors.border.light, gap: Spacing.s,
  },
  googleText: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  footer: {
    textAlign: 'center', color: Colors.text.tertiary, fontSize: FontSizes.xs,
    marginTop: Spacing.xl, paddingBottom: Spacing.xxl,
  },
});
