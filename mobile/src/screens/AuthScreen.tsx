import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, PrimaryButton } from '../components/UI';
import { getDefaultApiUrl, normalizeApiUrl } from '../config/env';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';

export default function AuthScreen() {
  const { signIn, register, apiUrl, updateApiUrl } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(apiUrl);

  const isLogin = mode === 'login';

  async function handleSubmit() {
    setError('');
    setSuccessMessage('');

    const normalizedUsername = username.trim().toLowerCase();
    if (!isLogin && !name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!normalizedUsername) {
      setError('Username or email is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (!isLogin && password.length < 8) {
      setError('Password must contain at least 8 characters.');
      return;
    }
    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await signIn(normalizedUsername, password);
      } else {
        const msg = await register(name.trim(), normalizedUsername, password);
        setSuccessMessage(msg);
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Authentication failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveServerUrl() {
    await updateApiUrl(serverUrlInput);
    const resolved = normalizeApiUrl(serverUrlInput) || getDefaultApiUrl();
    setServerUrlInput(resolved);
    setError('');
    setSuccessMessage(`Backend URL updated to ${resolved}`);
    setShowServerConfig(false);
  }

  async function handleTestConnection() {
    setError('');
    setSuccessMessage('');
    const candidate = normalizeApiUrl(serverUrlInput) || apiUrl;
    try {
      const res = await api.get<{ status?: string }>('/health', {
        baseURL: candidate,
        timeout: 5000,
      });
      setSuccessMessage(
        `Connected to ${candidate} (${res.data?.status || 'ok'})`
      );
    } catch (err) {
      setError(getApiErrorMessage(err, `Could not reach ${candidate}`));
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandHeader}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoText}>CP</Text>
            </View>
            <Text style={styles.brandTitle}>CareerPath AI</Text>
            <Text style={styles.brandSubtitle}>
              Knowledge Graph & Graph-Learning Career Platform
            </Text>
          </View>

          <Card style={styles.authCard}>
            <Text style={styles.title}>
              {isLogin ? 'Welcome back!' : 'Create your account'}
            </Text>
            <Text style={styles.subtitle}>
              {isLogin
                ? 'Continue building your career journey.'
                : 'Start discovering your career opportunities.'}
            </Text>

            {!!error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {!!successMessage && (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{successMessage}</Text>
              </View>
            )}

            {!isLogin && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your full name"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Username or email</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                placeholder="Enter your username or email"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                placeholderTextColor={Colors.textMuted}
                secureTextEntry
              />
            </View>

            {!isLogin && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm password</Text>
                <TextInput
                  style={styles.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter your password"
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry
                />
              </View>
            )}

            <PrimaryButton
              title={isLogin ? 'Log in' : 'Create account'}
              onPress={handleSubmit}
              loading={loading}
              style={{ marginTop: Spacing.xs }}
            />

            <TouchableOpacity
              style={styles.switchRow}
              onPress={() => {
                setMode(isLogin ? 'register' : 'login');
                setError('');
                setSuccessMessage('');
              }}
            >
              <Text style={styles.switchText}>
                {isLogin ? "Don't have an account? " : 'Already have an account? '}
                <Text style={styles.switchLink}>
                  {isLogin ? 'Register' : 'Log in'}
                </Text>
              </Text>
            </TouchableOpacity>
          </Card>

          <TouchableOpacity
            style={styles.serverToggle}
            onPress={() => {
              setServerUrlInput(apiUrl);
              setShowServerConfig((prev) => !prev);
            }}
          >
            <Text style={styles.serverToggleText}>
              Backend: {apiUrl} (Tap to edit) {showServerConfig ? '▲' : '▼'}
            </Text>
          </TouchableOpacity>

          {showServerConfig && (
            <Card style={styles.serverCard}>
              <Text style={styles.label}>FastAPI Backend URL</Text>
              <Text style={styles.helperText}>
                Auto-detected for Expo Go on Wi-Fi, or enter your PC LAN IP
                (e.g. http://192.168.1.50:8001). Leave blank to reset to
                auto-detect.
              </Text>
              <TextInput
                style={styles.input}
                value={serverUrlInput}
                onChangeText={setServerUrlInput}
                placeholder="http://192.168.1.50:8001"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={styles.serverBtnRow}>
                <PrimaryButton
                  title="Test Connection"
                  variant="secondary"
                  onPress={handleTestConnection}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  title="Save URL"
                  onPress={handleSaveServerUrl}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    justifyContent: 'center',
    flexGrow: 1,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  logoCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  logoText: {
    color: Colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.navy,
  },
  brandSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  authCard: {
    padding: Spacing.lg,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textMuted,
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  fieldGroup: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
  },
  errorBox: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radius.sm,
    padding: 10,
    marginBottom: Spacing.md,
  },
  errorText: {
    color: '#991b1b',
    fontSize: 13,
  },
  successBox: {
    backgroundColor: Colors.successSoft,
    borderRadius: Radius.sm,
    padding: 10,
    marginBottom: Spacing.md,
  },
  successText: {
    color: '#166534',
    fontSize: 13,
  },
  switchRow: {
    marginTop: Spacing.md,
    alignItems: 'center',
  },
  switchText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  switchLink: {
    color: Colors.indigo,
    fontWeight: '700',
  },
  serverToggle: {
    alignItems: 'center',
    marginTop: Spacing.sm,
    paddingVertical: 6,
  },
  serverToggleText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  serverCard: {
    marginTop: Spacing.xs,
  },
  helperText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 8,
    lineHeight: 17,
  },
  serverBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
  },
});
