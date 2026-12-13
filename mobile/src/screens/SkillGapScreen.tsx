import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  ProgressBar,
} from '../components/UI';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { GraphEdge, GraphNode, RelatedSkillItem, StudentSkill } from '../types/api';

interface PredictLinksResponse {
  model?: string;
  predictions?: Array<{
    node_id: string;
    name: string;
    category?: string;
    score: number;
    model: string;
  }>;
}

interface SimilarSkillsResponse {
  similar_skills?: Array<{
    skill_id: string;
    skill_name: string;
    category?: string;
    similarity: number;
  }>;
}

export default function SkillGapScreen() {
  const [careers, setCareers] = useState<GraphNode[]>([]);
  const [careerId, setCareerId] = useState('');
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [graph, setGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({
    nodes: [],
    edges: [],
  });
  const [relatedMlSkills, setRelatedMlSkills] = useState<RelatedSkillItem[]>([]);
  const [mlModelName, setMlModelName] = useState('');
  const [mlLoading, setMlLoading] = useState(false);
  const [mlError, setMlError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [graphResponse, skillsResponse] = await Promise.all([
        api.get<{ nodes?: GraphNode[]; edges?: GraphEdge[] }>('/api/skillbridge/graph'),
        api.get<StudentSkill[]>('/skills'),
      ]);

      const nodes = graphResponse.data.nodes || [];
      setGraph({
        nodes,
        edges: graphResponse.data.edges || [],
      });
      setSkills(skillsResponse.data || []);

      const available = nodes.filter((node) => node.type === 'career_role');
      setCareers(available);
      setCareerId((prev) => prev || (available[0]?.id ?? ''));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load skill gap data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const selectedCareer = careers.find((career) => career.id === careerId);

  const requiredSkills = useMemo(
    () =>
      graph.edges
        .filter(
          (edge) => edge.target === careerId && edge.relation === 'required_for'
        )
        .map((edge) => graph.nodes.find((node) => node.id === edge.source))
        .filter((item): item is GraphNode => Boolean(item)),
    [graph, careerId]
  );

  const studentSkillNames = useMemo(
    () => new Set(skills.map((s) => s.name.trim().toLowerCase())),
    [skills]
  );

  const matchedSkills = useMemo(
    () =>
      requiredSkills.filter((skill) =>
        studentSkillNames.has(skill.name.trim().toLowerCase())
      ),
    [requiredSkills, studentSkillNames]
  );

  const missingSkills = useMemo(
    () =>
      requiredSkills.filter(
        (skill) => !studentSkillNames.has(skill.name.trim().toLowerCase())
      ),
    [requiredSkills, studentSkillNames]
  );

  useEffect(() => {
    if (!careerId) return;
    let active = true;

    async function loadRelatedMlSkills() {
      setMlLoading(true);
      setMlError('');
      try {
        const predPromise = api.get<PredictLinksResponse>(
          '/api/skillbridge/ml/predict-links',
          {
            params: { node_id: careerId, top_k: 8, target_type: 'skill' },
          }
        );
        const simPromise =
          missingSkills.length > 0
            ? api.get<SimilarSkillsResponse>(
                '/api/skillbridge/ml/similar-skills',
                {
                  params: { skill: missingSkills[0].id, top_k: 5 },
                }
              )
            : Promise.resolve(null);

        const [predRes, simRes] = await Promise.allSettled([
          predPromise,
          simPromise,
        ]);
        if (!active) return;

        const merged = new Map<string, RelatedSkillItem>();
        const requiredIds = new Set(requiredSkills.map((s) => s.id));

        if (predRes.status === 'fulfilled') {
          const predData = predRes.value.data;
          setMlModelName(predData?.model || 'Graph Learning');
          for (const item of predData?.predictions || []) {
            if (studentSkillNames.has(item.name.trim().toLowerCase())) continue;
            merged.set(item.node_id, {
              skill_id: item.node_id,
              skill_name: item.name,
              category: item.category || 'Skill',
              score: item.score,
              reason: `Predicted role link (${item.model})`,
            });
          }
        }

        if (simRes.status === 'fulfilled' && simRes.value) {
          const simData = simRes.value.data;
          const baseName = missingSkills[0]?.name || 'missing skill';
          for (const item of simData?.similar_skills || []) {
            if (
              studentSkillNames.has(item.skill_name.trim().toLowerCase()) ||
              requiredIds.has(item.skill_id)
            ) {
              continue;
            }
            if (!merged.has(item.skill_id)) {
              merged.set(item.skill_id, {
                skill_id: item.skill_id,
                skill_name: item.skill_name,
                category: item.category || 'Skill',
                score: item.similarity,
                reason: `Similar to ${baseName} (Node2Vec)`,
              });
            }
          }
        }

        const sorted = Array.from(merged.values())
          .sort((a, b) => b.score - a.score)
          .slice(0, 8);
        setRelatedMlSkills(sorted);
      } catch (err) {
        if (active) {
          setMlError(
            getApiErrorMessage(
              err,
              'Graph-learning skill suggestions are unavailable.'
            )
          );
          setRelatedMlSkills([]);
        }
      } finally {
        if (active) setMlLoading(false);
      }
    }

    void loadRelatedMlSkills();
    return () => {
      active = false;
    };
  }, [careerId, missingSkills, requiredSkills, studentSkillNames]);

  if (loading && careers.length === 0) {
    return <LoadingState message="Loading skill gap analysis..." />;
  }

  const percentage = requiredSkills.length
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadData(true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <Text style={styles.pageTitle}>Skill Gap Analysis</Text>
      <Text style={styles.pageSubtitle}>
        Compare your saved skills against SkillBridge role requirements.
      </Text>

      {!!error && <ErrorBanner message={error} onRetry={() => loadData(false)} />}

      <Text style={styles.selectorLabel}>Choose Target Career</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.careerChipsScroll}
      >
        {careers.map((career) => {
          const active = career.id === careerId;
          return (
            <TouchableOpacity
              key={career.id}
              style={[styles.careerChip, active && styles.careerChipActive]}
              onPress={() => setCareerId(career.id)}
            >
              <Text
                style={[
                  styles.careerChipText,
                  active && styles.careerChipTextActive,
                ]}
              >
                {career.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {selectedCareer && (
        <>
          <Card>
            <Text style={styles.careerTitle}>{selectedCareer.name}</Text>
            <Text style={styles.matchHeadline}>
              {percentage}% Career Skill Match
            </Text>
            <Text style={styles.mutedText}>
              {matchedSkills.length} of {requiredSkills.length} skills matched
            </Text>
            <View style={{ marginTop: Spacing.sm }}>
              <ProgressBar percentage={percentage} />
            </View>
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>
              ✅ Skills You Have ({matchedSkills.length})
            </Text>
            {matchedSkills.length > 0 ? (
              <View style={styles.pillWrap}>
                {matchedSkills.map((skill) => (
                  <Badge key={skill.id} label={skill.name} tone="success" />
                ))}
              </View>
            ) : (
              <Text style={styles.mutedText}>No matching saved skills yet.</Text>
            )}
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>
              📚 Skills to Learn ({missingSkills.length})
            </Text>
            {missingSkills.length > 0 ? (
              <View style={styles.pillWrap}>
                {missingSkills.map((skill) => (
                  <Badge key={skill.id} label={skill.name} tone="danger" />
                ))}
              </View>
            ) : (
              <Text style={styles.mutedText}>
                You have matched every required skill for this role!
              </Text>
            )}
          </Card>

          <Card>
            <Text style={styles.sectionTitle}>
              🧠 Related Skills (Graph Learning)
            </Text>
            <Text style={styles.mutedText}>
              Suggested via {mlModelName || 'link prediction'} and Node2Vec
              embeddings.
            </Text>

            {mlLoading ? (
              <View style={styles.mlLoadingRow}>
                <ActivityIndicator size="small" color={Colors.indigo} />
                <Text style={styles.mutedText}>
                  Computing graph-learning recommendations...
                </Text>
              </View>
            ) : mlError ? (
              <Text style={[styles.mutedText, { marginTop: 8 }]}>{mlError}</Text>
            ) : relatedMlSkills.length > 0 ? (
              <View style={styles.mlList}>
                {relatedMlSkills.map((item) => (
                  <View key={item.skill_id} style={styles.mlItem}>
                    <View style={styles.mlItemHeader}>
                      <Text style={styles.mlSkillName}>{item.skill_name}</Text>
                      <Badge
                        label={`Score ${Number(item.score).toFixed(3)}`}
                        tone="indigo"
                      />
                    </View>
                    <Text style={styles.mlReason}>
                      {item.category} • {item.reason}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.mutedText, { marginTop: 8 }]}>
                No additional related skills found.
              </Text>
            )}
          </Card>
        </>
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
  selectorLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  careerChipsScroll: {
    marginBottom: Spacing.md,
  },
  careerChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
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
  careerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.navy,
  },
  matchHeadline: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.indigoDark,
    marginTop: 4,
  },
  mutedText: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mlLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.sm,
  },
  mlList: {
    marginTop: Spacing.sm,
    gap: 8,
  },
  mlItem: {
    padding: 10,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mlItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  mlSkillName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
  },
  mlReason: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 4,
  },
});
