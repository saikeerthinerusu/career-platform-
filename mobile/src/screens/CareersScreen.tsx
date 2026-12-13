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
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PrimaryButton,
  ProgressBar,
} from '../components/UI';
import { RootStackParamList } from '../navigation/types';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Spacing } from '../theme/colors';
import { CareerRecommendation } from '../types/api';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const CAREER_ICONS: Record<string, string> = {
  'AI Engineer': '🤖',
  'Frontend Developer': '🎨',
  'Backend Developer': '⚙️',
  'Data Analyst': '📊',
  'Full Stack Developer': '💻',
};

function getSkillName(
  skill: string | { name?: string; skill_name?: string }
): string {
  if (typeof skill === 'string') return skill;
  return skill?.name || skill?.skill_name || String(skill ?? '');
}

export default function CareersScreen() {
  const navigation = useNavigation<NavProp>();
  const [recommendations, setRecommendations] = useState<CareerRecommendation[]>([]);
  const [agentAdvice, setAgentAdvice] = useState<
    string | { message?: string; advice?: string; suggestions?: string[] } | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchCareers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await api.get<{
        recommendations?: CareerRecommendation[];
        agent_advice?:
          | string
          | { message?: string; advice?: string; suggestions?: string[] };
      }>('/career-recommendations');
      setRecommendations(response.data.recommendations || []);
      setAgentAdvice(response.data.agent_advice || null);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Unable to load career recommendations.')
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchCareers(false);
  }, [fetchCareers]);

  if (loading && recommendations.length === 0) {
    return <LoadingState message="Loading career recommendations..." />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchCareers(true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <Text style={styles.pageTitle}>Career Recommendations</Text>
      <Text style={styles.pageSubtitle}>
        Ranked by your current skills and adaptive AI matching.
      </Text>

      {!!error && (
        <ErrorBanner message={error} onRetry={() => fetchCareers(false)} />
      )}

      {recommendations.length === 0 && !error ? (
        <Card>
          <Text style={styles.emptyTitle}>No career recommendations yet</Text>
          <Text style={styles.bodyText}>
            Add your skills to get personalized career recommendations.
          </Text>
          <PrimaryButton
            title="Go to My Skills"
            onPress={() => navigation.navigate('Skills')}
            style={{ marginTop: Spacing.md }}
          />
        </Card>
      ) : (
        recommendations.map((career, index) => {
          const strongSkills = (career.strong_skills || []).map(getSkillName);
          const partialSkills = (career.partial_skills || []).map(getSkillName);
          const missingSkills = (career.missing_skills || []).map(getSkillName);
          const match = Math.max(
            0,
            Math.min(100, Number(career.match_score ?? 0))
          );
          const title = career.career || career.title || 'Career';

          return (
            <Card key={career.career_id || career.id || `${title}-${index}`}>
              <View style={styles.cardTop}>
                <Text style={styles.icon}>
                  {CAREER_ICONS[title] || '💼'}
                </Text>
                <Badge label={`${match}% match`} tone="indigo" />
              </View>

              <Text style={styles.careerTitle}>{title}</Text>
              <Text style={styles.bodyText}>
                {career.description || 'Explore this career path.'}
              </Text>

              <View style={{ marginVertical: Spacing.sm }}>
                <ProgressBar percentage={match} />
              </View>

              <Text style={styles.countsMeta}>
                {strongSkills.length} strong • {partialSkills.length} to improve •{' '}
                {missingSkills.length} missing
              </Text>

              <Text style={styles.groupHeading}>Matching skills</Text>
              <View style={styles.tagsWrap}>
                {strongSkills.length > 0 ? (
                  strongSkills.map((skill) => (
                    <Badge key={skill} label={`✓ ${skill}`} tone="success" />
                  ))
                ) : (
                  <Text style={styles.mutedText}>No strong matches yet</Text>
                )}
              </View>

              {partialSkills.length > 0 && (
                <>
                  <Text style={styles.groupHeading}>Skills to improve</Text>
                  <View style={styles.tagsWrap}>
                    {partialSkills.map((skill) => (
                      <Badge key={skill} label={`↗ ${skill}`} tone="warning" />
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.groupHeading}>Skills to learn</Text>
              <View style={styles.tagsWrap}>
                {missingSkills.length > 0 ? (
                  missingSkills.map((skill) => (
                    <Badge key={skill} label={skill} tone="danger" />
                  ))
                ) : (
                  <Text style={styles.mutedText}>No missing skills</Text>
                )}
              </View>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  onPress={() => navigation.navigate('SkillGap')}
                >
                  <Text style={styles.actionLink}>Explore skill gaps →</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('MainTabs', {
                      screen: 'Roadmap',
                      params: {
                        careerId: career.career_id || career.id,
                        targetRole: title,
                      },
                    })
                  }
                >
                  <Text style={styles.actionLink}>Open roadmap →</Text>
                </TouchableOpacity>
              </View>
            </Card>
          );
        })
      )}

      {agentAdvice && (
        <Card style={styles.adviceCard}>
          <Text style={styles.careerTitle}>Career Agent Advice</Text>
          <Text style={styles.bodyText}>
            {typeof agentAdvice === 'string'
              ? agentAdvice
              : agentAdvice.message || agentAdvice.advice || ''}
          </Text>
          {typeof agentAdvice !== 'string' &&
            Array.isArray(agentAdvice.suggestions) &&
            agentAdvice.suggestions.map((item, idx) => (
              <Text key={idx} style={styles.adviceBullet}>
                • {item}
              </Text>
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
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  icon: {
    fontSize: 26,
  },
  careerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.navy,
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  countsMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
  },
  groupHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: Spacing.xs,
    marginBottom: 6,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.xs,
  },
  mutedText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  actionLink: {
    color: Colors.indigo,
    fontWeight: '700',
    fontSize: 13,
  },
  adviceCard: {
    backgroundColor: Colors.indigoSoft,
    borderColor: '#c7d2fe',
  },
  adviceBullet: {
    fontSize: 13,
    color: Colors.textPrimary,
    marginTop: 6,
    lineHeight: 19,
  },
});
