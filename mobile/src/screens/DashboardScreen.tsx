import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PrimaryButton,
  ProgressBar,
} from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import {
  AgentActionHistoryItem,
  CareerRecommendation,
  DashboardResponse,
} from '../types/api';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

interface AgentRecPayload {
  recommendations?: CareerRecommendation[];
  agent_explanation?: string;
  agent_advice?: { suggestions?: string[] };
  graph_analysis?: {
    missing_required_skill_count?: number;
    required_skill_count?: number;
  };
}

export default function DashboardScreen() {
  const navigation = useNavigation<NavProp>();
  const { user } = useAuth();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [agentData, setAgentData] = useState<AgentRecPayload | null>(null);
  const [history, setHistory] = useState<AgentActionHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const [dashRes, recRes, histRes] = await Promise.allSettled([
        api.get<DashboardResponse>('/dashboard'),
        api.get<AgentRecPayload>('/career-recommendations'),
        api.get<AgentActionHistoryItem[]>('/agent/action-history'),
      ]);

      if (dashRes.status === 'fulfilled') {
        setData(dashRes.value.data);
      } else {
        setError(
          getApiErrorMessage(
            dashRes.reason,
            'Unable to load dashboard. Check that the backend is running.'
          )
        );
      }

      if (recRes.status === 'fulfilled') {
        setAgentData(recRes.value.data);
      }
      if (histRes.status === 'fulfilled') {
        setHistory(histRes.value.data || []);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (loading && !data) {
    return <LoadingState message="Loading your career dashboard..." />;
  }

  const profile = data?.student?.profile || {};
  const stats = data?.statistics || {
    total_skills: 0,
    completed_roadmap_steps: 0,
    total_roadmap_steps: 0,
    roadmap_progress_percentage: 0,
    total_feedback: 0,
  };
  const displayName =
    profile.full_name || user?.full_name || user?.name || user?.username || 'Student';
  const topCareer = data?.top_recommendation;
  const recommendations = data?.all_recommendations || [];
  const skillGap = data?.skill_gap || {
    strong_skills: [],
    partial_skills: [],
    missing_skills: [],
    related_skills_worth_learning: [],
  };

  const totalGapCount =
    skillGap.strong_skills.length +
    skillGap.partial_skills.length +
    skillGap.missing_skills.length;
  const strongPct =
    totalGapCount > 0
      ? Math.round((skillGap.strong_skills.length / totalGapCount) * 100)
      : 0;

  const agentTopCareer = agentData?.recommendations?.[0];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadDashboard(true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>Welcome, {displayName}</Text>
          <Text style={styles.subtitle}>
            {profile.target_role
              ? `Target role: ${profile.target_role}`
              : 'Track your skills, AI guidance, and career roadmap'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.avatarButton}
          onPress={() => navigation.navigate('Profile')}
          accessibilityLabel="Open profile settings"
        >
          <Ionicons name="person-circle-outline" size={30} color={Colors.navy} />
        </TouchableOpacity>
      </View>

      {!!error && (
        <ErrorBanner message={error} onRetry={() => loadDashboard(false)} />
      )}

      {/* Summary Stats Grid */}
      <View style={styles.statsGrid}>
        <TouchableOpacity
          style={styles.statTile}
          onPress={() => navigation.navigate('Skills')}
        >
          <Text style={styles.statLabel}>My Skills</Text>
          <Text style={styles.statValue}>{stats.total_skills}</Text>
          <Text style={styles.statLink}>Manage skills →</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statTile}
          onPress={() =>
            navigation.navigate('MainTabs', { screen: 'Careers' })
          }
        >
          <Text style={styles.statLabel}>Careers</Text>
          <Text style={styles.statValue}>{recommendations.length}</Text>
          <Text style={styles.statLink}>Explore matches →</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statTile}
          onPress={() =>
            navigation.navigate('MainTabs', { screen: 'Roadmap' })
          }
        >
          <Text style={styles.statLabel}>Roadmap</Text>
          <Text style={styles.statValue}>{stats.roadmap_progress_percentage}%</Text>
          <Text style={styles.statLink}>Continue learning →</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statTile}
          onPress={() => navigation.navigate('SkillGap')}
        >
          <Text style={styles.statLabel}>Skill Gap</Text>
          <Text style={styles.statValue}>{strongPct}%</Text>
          <Text style={styles.statLink}>Analyze gap →</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Actions */}
      <Card>
        <Text style={styles.cardTitle}>Quick Actions</Text>
        <View style={styles.quickActionsGrid}>
          <PrimaryButton
            title="⚡ AI Career Agent"
            onPress={() =>
              navigation.navigate('MainTabs', { screen: 'AIAgent' })
            }
            style={styles.quickActionPrimary}
          />
          <View style={styles.quickRow}>
            <TouchableOpacity
              style={styles.quickPill}
              onPress={() => navigation.navigate('Skills')}
            >
              <Text style={styles.quickPillText}>+ Manage Skills</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickPill}
              onPress={() => navigation.navigate('SkillGap')}
            >
              <Text style={styles.quickPillText}>Analyze Skill Gap</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.quickRow}>
            <TouchableOpacity
              style={styles.quickPill}
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'Roadmap' })
              }
            >
              <Text style={styles.quickPillText}>Dynamic Roadmap</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickPill}
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'Opportunities' })
              }
            >
              <Text style={styles.quickPillText}>Real Jobs</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Card>

      {/* Top Career Match */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>Top Career Recommendation</Text>
          {topCareer && (
            <Badge
              label={`${topCareer.match_score ?? 0}% Match`}
              tone="indigo"
            />
          )}
        </View>
        {topCareer ? (
          <>
            <Text style={styles.careerName}>
              {topCareer.career || topCareer.title}
            </Text>
            <Text style={styles.bodyText}>
              {topCareer.description || 'Explore this career path.'}
            </Text>
            <View style={{ marginTop: Spacing.sm }}>
              <ProgressBar percentage={topCareer.match_score ?? 0} />
            </View>
            <TouchableOpacity
              style={styles.inlineLink}
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'Careers' })
              }
            >
              <Text style={styles.inlineLinkText}>
                View all career recommendations →
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.mutedText}>
            Add your skills to generate career recommendations.
          </Text>
        )}
      </Card>

      {/* Skill Gap Snapshot */}
      <Card>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>Skill Gap Snapshot</Text>
          <Badge label={`${strongPct}% Ready`} tone="success" />
        </View>
        <View style={styles.gapCountsRow}>
          <View style={styles.gapCountBox}>
            <Text style={[styles.gapCountNum, { color: Colors.success }]}>
              {skillGap.strong_skills.length}
            </Text>
            <Text style={styles.gapCountLabel}>Strong</Text>
          </View>
          <View style={styles.gapCountBox}>
            <Text style={[styles.gapCountNum, { color: Colors.warning }]}>
              {skillGap.partial_skills.length}
            </Text>
            <Text style={styles.gapCountLabel}>Partial</Text>
          </View>
          <View style={styles.gapCountBox}>
            <Text style={[styles.gapCountNum, { color: Colors.danger }]}>
              {skillGap.missing_skills.length}
            </Text>
            <Text style={styles.gapCountLabel}>Missing</Text>
          </View>
        </View>
        {skillGap.missing_skills.length > 0 && (
          <Text style={styles.bodyText}>
            <Text style={styles.boldLabel}>Missing skills: </Text>
            {skillGap.missing_skills.slice(0, 6).join(', ')}
          </Text>
        )}
        <TouchableOpacity
          style={styles.inlineLink}
          onPress={() => navigation.navigate('SkillGap')}
        >
          <Text style={styles.inlineLinkText}>
            Open full Skill Gap & Graph Learning →
          </Text>
        </TouchableOpacity>
      </Card>

      {/* AI Career Agent Summary */}
      <Card>
        <Text style={styles.cardTitle}>AI Career Agent</Text>
        {agentTopCareer ? (
          <>
            <Text style={styles.careerName}>
              {agentTopCareer.career || agentTopCareer.title}
            </Text>
            <Text style={styles.mutedText}>
              Personalized score:{' '}
              {agentTopCareer.personalized_score ?? agentTopCareer.match_score ?? 0}
            </Text>
            {!!agentData?.agent_explanation && (
              <Text style={[styles.bodyText, { marginTop: 6 }]}>
                {agentData.agent_explanation}
              </Text>
            )}
            {agentData?.graph_analysis && (
              <Text style={[styles.mutedText, { marginTop: 6 }]}>
                Knowledge Graph:{' '}
                {agentData.graph_analysis.missing_required_skill_count ?? 0} missing
                of {agentData.graph_analysis.required_skill_count ?? 0} required
                skills.
              </Text>
            )}
            <TouchableOpacity
              style={styles.inlineLink}
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'AIAgent' })
              }
            >
              <Text style={styles.inlineLinkText}>Launch AI Career Agent →</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.mutedText}>
            Add skills and update your profile so the AI Agent can analyze your fit.
          </Text>
        )}
      </Card>

      {/* Recent Agent Decisions */}
      {history.length > 0 && (
        <Card>
          <Text style={styles.cardTitle}>Recent AI Decisions</Text>
          {history.slice(0, 3).map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <Text style={styles.historyType}>
                {item.action_type.replace(/_/g, ' ').toUpperCase()}
              </Text>
              <Text style={styles.bodyText}>{item.explanation}</Text>
              <Text style={styles.mutedSmall}>Policy: {item.policy_name}</Text>
            </View>
          ))}
        </Card>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  headerText: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.navy,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.indigoSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  statTile: {
    width: '48.5%',
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.navy,
    marginVertical: 4,
  },
  statLink: {
    fontSize: 12,
    color: Colors.indigo,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  quickActionsGrid: {
    gap: 8,
  },
  quickActionPrimary: {
    marginBottom: 2,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickPill: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  quickPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  careerName: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.navy,
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  boldLabel: {
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  mutedText: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 19,
  },
  mutedSmall: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  inlineLink: {
    marginTop: Spacing.sm,
  },
  inlineLinkText: {
    color: Colors.indigo,
    fontWeight: '700',
    fontSize: 13,
  },
  gapCountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  gapCountBox: {
    alignItems: 'center',
  },
  gapCountNum: {
    fontSize: 20,
    fontWeight: '800',
  },
  gapCountLabel: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  historyRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  historyType: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.indigoDark,
    marginBottom: 2,
  },
});
