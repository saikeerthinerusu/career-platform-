import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import axios from 'axios';
import { Card, LoadingState, PrimaryButton } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { StudentProfile } from '../types/api';

export default function ProfileScreen() {
  const { user, signOut, apiUrl, updateApiUrl, refreshUser } = useAuth();

  const [form, setForm] = useState<StudentProfile>({
    full_name: '',
    college: '',
    year_of_study: 3,
    target_role: '',
    interests: '',
    weekly_availability: 5,
  });
  const [serverInput, setServerInput] = useState(apiUrl);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const res = await api.get<StudentProfile>('/profile');
        if (!active) return;
        setForm({
          full_name: res.data.full_name || '',
          college: res.data.college || '',
          year_of_study: res.data.year_of_study ?? 3,
          target_role: res.data.target_role || '',
          interests: res.data.interests || '',
          weekly_availability: res.data.weekly_availability ?? 5,
        });
      } catch (err) {
        // 404 means the student hasn't created a profile yet; let them fill it in.
        if (!(axios.isAxiosError(err) && err.response?.status === 404)) {
          Alert.alert('Notice', getApiErrorMessage(err, 'Unable to load profile.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile() {
    if (!form.full_name.trim()) {
      Alert.alert('Validation', 'Please enter your full name.');
      return;
    }
    if (!form.college.trim()) {
      Alert.alert('Validation', 'Please enter your college name.');
      return;
    }
    if (!form.target_role.trim()) {
      Alert.alert('Validation', 'Please enter your target career role.');
      return;
    }

    setSaving(true);
    try {
      const payload: StudentProfile = {
        ...form,
        full_name: form.full_name.trim(),
        college: form.college.trim(),
        target_role: form.target_role.trim(),
        interests: form.interests.trim(),
        year_of_study: Math.min(6, Math.max(1, Number(form.year_of_study) || 3)),
        weekly_availability: Math.min(
          100,
          Math.max(0, Number(form.weekly_availability) || 5)
        ),
      };
      await api.put('/profile', payload);
      await refreshUser();
      Alert.alert('Saved', 'Profile updated successfully!');
    } catch (err) {
      Alert.alert('Error', getApiErrorMessage(err, 'Unable to save profile.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveServerUrl() {
    await updateApiUrl(serverInput);
    Alert.alert('Updated', 'Backend API URL saved.');
  }

  if (loading) {
    return <LoadingState message="Loading profile..." />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.pageTitle}>My Profile</Text>
      <Text style={styles.pageSubtitle}>
        Signed in as {user?.username || 'Student'}
      </Text>

      <Card>
        <Text style={styles.label}>Full Name</Text>
        <TextInput
          style={styles.input}
          value={form.full_name}
          onChangeText={(v) => setForm((p) => ({ ...p, full_name: v }))}
          placeholder="Enter your full name"
          placeholderTextColor={Colors.textMuted}
        />

        <Text style={styles.label}>College Name</Text>
        <TextInput
          style={styles.input}
          value={form.college}
          onChangeText={(v) => setForm((p) => ({ ...p, college: v }))}
          placeholder="Enter your college"
          placeholderTextColor={Colors.textMuted}
        />

        <View style={styles.rowTwo}>
          <View style={styles.half}>
            <Text style={styles.label}>Year of Study (1-6)</Text>
            <TextInput
              style={styles.input}
              value={String(form.year_of_study)}
              onChangeText={(v) =>
                setForm((p) => ({
                  ...p,
                  year_of_study: Number(v.replace(/[^0-9]/g, '')) || 1,
                }))
              }
              keyboardType="number-pad"
            />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Weekly Hours</Text>
            <TextInput
              style={styles.input}
              value={String(form.weekly_availability)}
              onChangeText={(v) =>
                setForm((p) => ({
                  ...p,
                  weekly_availability: Number(v.replace(/[^0-9]/g, '')) || 0,
                }))
              }
              keyboardType="number-pad"
            />
          </View>
        </View>

        <Text style={styles.label}>Target Career Role</Text>
        <TextInput
          style={styles.input}
          value={form.target_role}
          onChangeText={(v) => setForm((p) => ({ ...p, target_role: v }))}
          placeholder="e.g. AI Engineer, Full Stack Developer"
          placeholderTextColor={Colors.textMuted}
        />

        <Text style={styles.label}>Interests</Text>
        <TextInput
          style={styles.input}
          value={form.interests}
          onChangeText={(v) => setForm((p) => ({ ...p, interests: v }))}
          placeholder="e.g. Machine Learning, Backend Systems"
          placeholderTextColor={Colors.textMuted}
        />

        <PrimaryButton
          title={saving ? 'Saving...' : 'Save Profile'}
          loading={saving}
          onPress={handleSaveProfile}
          style={{ marginTop: Spacing.sm }}
        />
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Backend Connection</Text>
        <TextInput
          style={styles.input}
          value={serverInput}
          onChangeText={setServerInput}
          placeholder="http://192.168.1.50:8001"
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <PrimaryButton
          title="Update API URL"
          variant="secondary"
          onPress={handleSaveServerUrl}
        />
      </Card>

      <PrimaryButton
        title="Sign Out"
        variant="danger"
        onPress={() => void signOut()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.navy,
  },
  pageSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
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
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
    marginBottom: Spacing.md,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
});
