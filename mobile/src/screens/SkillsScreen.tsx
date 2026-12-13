import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PrimaryButton,
} from '../components/UI';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { StudentSkill } from '../types/api';

const LEVELS: Record<'Beginner' | 'Intermediate' | 'Advanced', number> = {
  Beginner: 1,
  Intermediate: 3,
  Advanced: 5,
};

function getLevelLabel(proficiency: number): string {
  if (proficiency >= 4) return 'Advanced';
  if (proficiency >= 2) return 'Intermediate';
  return 'Beginner';
}

export default function SkillsScreen() {
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [name, setName] = useState('');
  const [level, setLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loadSkills = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await api.get<StudentSkill[]>('/skills');
      setSkills(response.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load skills.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSkills(false);
  }, [loadSkills]);

  async function handleAddSkill() {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Validation', 'Please enter a skill name.');
      return;
    }

    const duplicate = skills.some(
      (s) => s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      Alert.alert('Duplicate Skill', 'This skill already exists in your list.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/skills', {
        name: trimmed,
        proficiency: LEVELS[level],
        verification_status: 'self_rated',
      });
      setName('');
      setLevel('Beginner');
      await loadSkills(true);
    } catch (err) {
      Alert.alert('Error', getApiErrorMessage(err, 'Unable to add skill.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(skillId: number) {
    setDeletingId(skillId);
    try {
      await api.delete(`/skills/${skillId}`);
      setSkills((prev) => prev.filter((item) => item.id !== skillId));
    } catch (err) {
      Alert.alert('Error', getApiErrorMessage(err, 'Unable to delete skill.'));
    } finally {
      setDeletingId(null);
    }
  }

  if (loading && skills.length === 0) {
    return <LoadingState message="Loading your skills..." />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadSkills(true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <Text style={styles.pageTitle}>My Skills</Text>
      <Text style={styles.pageSubtitle}>
        Add and manage the technical skills you have learned.
      </Text>

      {!!error && <ErrorBanner message={error} onRetry={() => loadSkills(false)} />}

      <Card>
        <Text style={styles.sectionTitle}>Add a Skill</Text>
        <Text style={styles.label}>Skill name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Example: Python, React, SQL"
          placeholderTextColor={Colors.textMuted}
        />

        <Text style={[styles.label, { marginTop: Spacing.sm }]}>
          Proficiency level
        </Text>
        <View style={styles.levelRow}>
          {(['Beginner', 'Intermediate', 'Advanced'] as const).map((item) => {
            const active = level === item;
            return (
              <TouchableOpacity
                key={item}
                style={[styles.levelChip, active && styles.levelChipActive]}
                onPress={() => setLevel(item)}
              >
                <Text
                  style={[
                    styles.levelChipText,
                    active && styles.levelChipTextActive,
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <PrimaryButton
          title={saving ? 'Adding...' : 'Add Skill'}
          onPress={handleAddSkill}
          loading={saving}
          style={{ marginTop: Spacing.md }}
        />
      </Card>

      <Text style={styles.listHeading}>Your Skills ({skills.length})</Text>

      {skills.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>
            No skills added yet. Add your first skill above.
          </Text>
        </Card>
      ) : (
        skills.map((skill) => {
          const statusLabel =
            skill.verification_status === 'verified'
              ? 'Verified'
              : skill.verification_status === 'confirmed'
                ? 'Confirmed'
                : 'Self-rated';
          const statusTone =
            skill.verification_status === 'verified' ? 'success' : 'neutral';

          return (
            <Card key={skill.id} style={styles.skillCard}>
              <View style={styles.skillInfo}>
                <Text style={styles.skillName}>{skill.name}</Text>
                <Text style={styles.skillLevel}>
                  Level: {getLevelLabel(skill.proficiency)}
                </Text>
                <View style={{ marginTop: 6 }}>
                  <Badge label={statusLabel} tone={statusTone} />
                </View>
              </View>

              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(skill.id)}
                disabled={deletingId === skill.id}
              >
                <Text style={styles.deleteBtnText}>
                  {deletingId === skill.id ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </Card>
          );
        })
      )}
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
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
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
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
  },
  levelRow: {
    flexDirection: 'row',
    gap: 8,
  },
  levelChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
  },
  levelChipActive: {
    backgroundColor: Colors.indigoSoft,
    borderColor: Colors.indigo,
  },
  levelChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  levelChipTextActive: {
    color: Colors.indigoDark,
  },
  listHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  skillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skillInfo: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  skillName: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  skillLevel: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  deleteBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.sm,
    backgroundColor: Colors.dangerSoft,
  },
  deleteBtnText: {
    color: Colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
});
