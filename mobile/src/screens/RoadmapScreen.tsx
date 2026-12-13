import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PrimaryButton,
  ProgressBar,
} from '../components/UI';
import { MainTabParamList } from '../navigation/types';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { RoadmapResponse, RoadmapStepItem } from '../types/api';

type RoadmapRoute = RouteProp<MainTabParamList, 'Roadmap'>;

interface CareerOption {
  id: number | string;
  title: string;
}

export default function RoadmapScreen() {
  const route = useRoute<RoadmapRoute>();
  const [careers, setCareers] = useState<CareerOption[]>([]);
  const [careerId, setCareerId] = useState<string>('');
  const [customCareer, setCustomCareer] = useState('');
  const [roadmapData, setRoadmapData] = useState<RoadmapResponse | null>(null);
  const [filterStage, setFilterStage] = useState<'all' | 'pending' | 'completed'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [savingStepId, setSavingStepId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loadCareersList = useCallback(async () => {
    setError('');
    try {
      let list: CareerOption[] = [];
      try {
        const res = await api.get<CareerOption[]>('/careers');
        list = res.data || [];
      } catch {
        const res = await api.get<{
          recommendations?: Array<{
            career_id?: number;
            id?: number;
            career?: string;
            title?: string;
          }>;
        }>('/career-recommendations');
        list = (res.data.recommendations || []).map((item) => ({
          id: item.career_id || item.id || 1,
          title: item.career || item.title || 'Career',
        }));
      }

      setCareers(list);

      const paramId = route.params?.careerId
        ? String(route.params.careerId)
        : undefined;
      const paramRole = route.params?.targetRole?.toLowerCase();

      let selected = '';
      if (paramId && list.some((c) => String(c.id) === paramId)) {
        selected = paramId;
      } else if (paramRole) {
        const found = list.find(
          (c) =>
            c.title.toLowerCase().includes(paramRole) ||
            paramRole.includes(c.title.toLowerCase())
        );
        if (found) selected = String(found.id);
      }

      if (!selected) {
        try {
          const profRes = await api.get<{ target_role?: string }>('/profile');
          const target = (profRes.data?.target_role || '').toLowerCase();
          if (target) {
            const found = list.find(
              (c) =>
                c.title.toLowerCase().includes(target) ||
                target.includes(c.title.toLowerCase())
            );
            if (found) selected = String(found.id);
          }
        } catch {
          // Profile may not exist yet
        }
      }

      if (!selected && list.length > 0) {
        selected = String(list[0].id);
      }

      if (selected) {
        setCareerId(selected);
      } else {
        setError('No careers catalog available.');
        setLoading(false);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load careers.'));
      setLoading(false);
    }
  }, [route.params?.careerId, route.params?.targetRole]);

  const loadRoadmap = useCallback(async (id: string, isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await api.get<RoadmapResponse>(`/roadmap/${id}`);
      setRoadmapData(response.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load dynamic roadmap.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCareersList();
  }, [loadCareersList]);

  useEffect(() => {
    if (careerId) {
      void loadRoadmap(careerId, false);
    }
  }, [careerId, loadRoadmap]);

  async function handleRegenerate() {
    if (!careerId) return;
    setRegenerating(true);
    try {
      const response = await api.post<RoadmapResponse>(
        `/roadmap/regenerate/${careerId}`
      );
      setRoadmapData(response.data);
      Alert.alert('Synced', 'Roadmap regenerated using your latest skills!');
    } catch (err) {
      Alert.alert(
        'Error',
        getApiErrorMessage(err, 'Failed to regenerate roadmap.')
      );
    } finally {
      setRegenerating(false);
    }
  }

  async function handleGenerateCustom() {
    if (!customCareer.trim()) return;
    setRegenerating(true);
    try {
      const response = await api.post<RoadmapResponse>('/roadmap/custom-generate', {
        career_title: customCareer.trim(),
      });
      setRoadmapData(response.data);
      setCustomCareer('');
      Alert.alert(
        'Created',
        `Dynamic roadmap created for "${response.data.career}"!`
      );
    } catch (err) {
      Alert.alert(
        'Error',
        getApiErrorMessage(err, 'Failed to generate custom roadmap.')
      );
    } finally {
      setRegenerating(false);
    }
  }

  async function toggleStep(step: RoadmapStepItem) {
    const nextCompleted = !step.completed;
    setSavingStepId(step.step_id);
    try {
      await api.put(`/roadmap/progress/${step.step_id}`, {
        completed: nextCompleted,
      });

      setRoadmapData((prev) => {
        if (!prev) return prev;
        const updated = prev.roadmap.map((item) =>
          item.step_id === step.step_id
            ? {
                ...item,
                completed: nextCompleted,
                status: nextCompleted ? 'completed' : 'in_progress',
              }
            : item
        );
        const completedCount = updated.filter((s) => s.completed).length;
        const pct = updated.length
          ? Math.round((completedCount / updated.length) * 100)
          : 0;
        return {
          ...prev,
          roadmap: updated,
          completed_steps: completedCount,
          progress_percentage: pct,
        };
      });
    } catch (err) {
      Alert.alert('Error', getApiErrorMessage(err, 'Unable to save progress.'));
    } finally {
      setSavingStepId(null);
    }
  }

  if (loading && !roadmapData) {
    return <LoadingState message="Synthesizing learning roadmap..." />;
  }

  const steps = roadmapData?.roadmap || [];
  const completedCount =
    roadmapData?.completed_steps ?? steps.filter((s) => s.completed).length;
  const percentage =
    roadmapData?.progress_percentage ??
    (steps.length ? Math.round((completedCount / steps.length) * 100) : 0);

  const visibleSteps = steps.filter((step) => {
    if (filterStage === 'completed') return step.completed;
    if (filterStage === 'pending') return !step.completed;
    return true;
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadRoadmap(careerId, true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>Learning Roadmap</Text>
          <Text style={styles.pageSubtitle}>
            Progressive milestones tailored to your skill gaps.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleRegenerate}
          disabled={regenerating || !careerId}
        >
          <Text style={styles.syncBtnText}>
            {regenerating ? 'Syncing...' : '⚡ Re-sync'}
          </Text>
        </TouchableOpacity>
      </View>

      {!!error && (
        <ErrorBanner message={error} onRetry={() => loadRoadmap(careerId, false)} />
      )}

      {/* Career Picker Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
      >
        {careers.map((c) => {
          const active = String(c.id) === careerId;
          return (
            <TouchableOpacity
              key={String(c.id)}
              style={[styles.careerChip, active && styles.careerChipActive]}
              onPress={() => setCareerId(String(c.id))}
            >
              <Text
                style={[
                  styles.careerChipText,
                  active && styles.careerChipTextActive,
                ]}
              >
                {c.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Custom Roadmap Builder */}
      <Card>
        <Text style={styles.sectionTitle}>Generate Custom Career Roadmap</Text>
        <View style={styles.customRow}>
          <TextInput
            style={styles.customInput}
            value={customCareer}
            onChangeText={setCustomCareer}
            placeholder="e.g. Cloud DevOps, Mobile Dev..."
            placeholderTextColor={Colors.textMuted}
          />
          <PrimaryButton
            title="Build"
            onPress={handleGenerateCustom}
            disabled={regenerating || !customCareer.trim()}
            loading={regenerating}
            style={{ paddingHorizontal: 16 }}
          />
        </View>
      </Card>

      {/* AI Guidance Banner */}
      {!!roadmapData?.ai_guidance && (
        <Card style={styles.guidanceCard}>
          <Text style={styles.guidanceTitle}>🤖 AI Milestone Advisor</Text>
          <Text style={styles.bodyText}>{roadmapData.ai_guidance}</Text>
        </Card>
      )}

      {/* Progress Card */}
      <Card>
        <View style={styles.progressHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.careerHeading}>
              {roadmapData?.career || 'Career Curriculum'}
            </Text>
            <Text style={styles.mutedText}>
              {completedCount} of {steps.length} milestones completed
              {roadmapData?.weekly_hours_allocated
                ? ` • ~${roadmapData.weekly_hours_allocated} hrs/wk`
                : ''}
            </Text>
          </View>
          <Text style={styles.pctDisplay}>{percentage}%</Text>
        </View>

        <View style={{ marginVertical: Spacing.sm }}>
          <ProgressBar percentage={percentage} />
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { key: 'all', label: `All (${steps.length})` },
              { key: 'pending', label: `To Learn (${steps.length - completedCount})` },
              { key: 'completed', label: `Done (${completedCount})` },
            ] as const
          ).map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterChip,
                filterStage === f.key && styles.filterChipActive,
              ]}
              onPress={() => setFilterStage(f.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  filterStage === f.key && styles.filterTextActive,
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {roadmapData?.related_skills_worth_learning &&
          roadmapData.related_skills_worth_learning.length > 0 && (
            <View style={styles.relatedBox}>
              <Text style={styles.relatedTitle}>
                🧠 Related skills worth learning (Graph Learning):
              </Text>
              <View style={styles.tagsWrap}>
                {roadmapData.related_skills_worth_learning.map((item) => (
                  <Badge
                    key={item.skill_id}
                    label={`${item.skill_name} (${Number(item.score).toFixed(2)})`}
                    tone="indigo"
                  />
                ))}
              </View>
            </View>
          )}
      </Card>

      {/* Milestones */}
      {visibleSteps.map((step, index) => (
        <Card
          key={step.step_id || index}
          style={step.completed ? styles.completedStepCard : undefined}
        >
          <View style={styles.stepTopMeta}>
            <Badge
              label={step.stage || `Step ${step.order_number || index + 1}`}
              tone="indigo"
            />
            {!!step.estimated_duration && (
              <Badge label={`⏱️ ${step.estimated_duration}`} tone="neutral" />
            )}
            {!!step.difficulty && (
              <Badge label={step.difficulty} tone="warning" />
            )}
            {step.auto_mastered && <Badge label="✨ Auto-Mastered" tone="success" />}
          </View>

          <Text style={styles.stepTitle}>
            {step.order_number || index + 1}. {step.title}
          </Text>
          <Text style={styles.bodyText}>{step.description}</Text>

          {step.skills && step.skills.length > 0 && (
            <View style={[styles.tagsWrap, { marginTop: Spacing.sm }]}>
              {step.skills.map((skill) => (
                <Badge key={skill} label={skill} tone="neutral" />
              ))}
            </View>
          )}

          {!!step.project_task && (
            <View style={styles.taskBox}>
              <Text style={styles.taskLabel}>🛠️ Hands-On Milestone Task</Text>
              <Text style={styles.bodyText}>{step.project_task}</Text>
            </View>
          )}

          {step.resources && step.resources.length > 0 && (
            <View style={styles.resourcesBox}>
              <Text style={styles.taskLabel}>📚 Curated Resources</Text>
              {step.resources.map((res, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => Linking.openURL(res.url)}
                  style={styles.resourceLink}
                >
                  <Text style={styles.resourceLinkText}>🔗 {res.name} ↗</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <PrimaryButton
            title={
              savingStepId === step.step_id
                ? 'Saving...'
                : step.completed
                  ? '✓ Completed (Tap to Undo)'
                  : 'Mark Milestone Complete'
            }
            variant={step.completed ? 'secondary' : 'primary'}
            loading={savingStepId === step.step_id}
            onPress={() => toggleStep(step)}
            style={{ marginTop: Spacing.sm }}
          />
        </Card>
      ))}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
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
  },
  syncBtn: {
    backgroundColor: Colors.indigoSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  syncBtnText: {
    color: Colors.indigoDark,
    fontWeight: '700',
    fontSize: 13,
  },
  chipsScroll: {
    marginBottom: Spacing.md,
  },
  careerChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  careerChipActive: {
    backgroundColor: Colors.indigo,
    borderColor: Colors.indigo,
  },
  careerChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  careerChipTextActive: {
    color: Colors.white,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  customRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  customInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
  },
  guidanceCard: {
    backgroundColor: Colors.indigoSoft,
    borderColor: '#c7d2fe',
  },
  guidanceTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navy,
    marginBottom: 4,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  careerHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navy,
  },
  pctDisplay: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.indigo,
  },
  mutedText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: Spacing.xs,
  },
  filterChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  filterChipActive: {
    backgroundColor: Colors.navy,
    borderColor: Colors.navy,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterTextActive: {
    color: Colors.white,
  },
  relatedBox: {
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  relatedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  completedStepCard: {
    borderColor: '#bbf7d0',
    backgroundColor: '#f0fdf4',
  },
  stepTopMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.navy,
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  taskBox: {
    marginTop: Spacing.sm,
    padding: 10,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  taskLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  resourcesBox: {
    marginTop: Spacing.sm,
  },
  resourceLink: {
    paddingVertical: 4,
  },
  resourceLinkText: {
    fontSize: 13,
    color: Colors.indigo,
    fontWeight: '600',
  },
});
