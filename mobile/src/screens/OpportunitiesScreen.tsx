import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  Badge,
  Card,
  ErrorBanner,
  LoadingState,
  PrimaryButton,
} from '../components/UI';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { OpportunityItem } from '../types/api';

const FILTER_TYPES = ['All', 'Internship', 'Job', 'Remote'] as const;

export default function OpportunitiesScreen() {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<(typeof FILTER_TYPES)[number]>('All');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [matchMySkillsOnly, setMatchMySkillsOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const loadOpportunities = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await api.get<OpportunityItem[]>('/opportunities');
      setOpportunities(response.data || []);
    } catch (err) {
      setError(
        getApiErrorMessage(err, 'Failed to load real career opportunities.')
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOpportunities(false);
  }, [loadOpportunities]);

  async function handleSyncRealJobs() {
    setSyncing(true);
    try {
      const response = await api.post<{ message?: string }>(
        '/opportunities/sync-real?fetch_live=true'
      );
      Alert.alert(
        'Synced',
        response.data?.message || 'Real opportunities synchronized!'
      );
      await loadOpportunities(true);
    } catch (err) {
      Alert.alert(
        'Sync Failed',
        getApiErrorMessage(err, 'Failed to sync real opportunities.')
      );
    } finally {
      setSyncing(false);
    }
  }

  async function toggleBookmark(item: OpportunityItem) {
    try {
      if (item.is_bookmarked) {
        await api.delete(`/opportunities/${item.id}/bookmark`);
      } else {
        await api.post(`/opportunities/${item.id}/bookmark`);
      }

      setOpportunities((prev) =>
        prev.map((opp) =>
          opp.id === item.id
            ? { ...opp, is_bookmarked: !item.is_bookmarked }
            : opp
        )
      );
    } catch (err) {
      Alert.alert(
        'Error',
        getApiErrorMessage(err, 'Bookmark operation failed.')
      );
    }
  }

  const filtered = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    const list = opportunities.filter((item) => {
      const matchesSearch =
        !search ||
        item.title?.toLowerCase().includes(search) ||
        item.company?.toLowerCase().includes(search) ||
        item.location?.toLowerCase().includes(search) ||
        item.skills?.some((s) => s.toLowerCase().includes(search));

      const matchesType =
        filterType === 'All' ||
        item.type === filterType ||
        (filterType === 'Remote' &&
          item.location?.toLowerCase().includes('remote'));

      const matchesSaved = !showSavedOnly || Boolean(item.is_bookmarked);
      const matchesSkillFit =
        !matchMySkillsOnly || (item.match_score || 0) >= 40;

      return matchesSearch && matchesType && matchesSaved && matchesSkillFit;
    });

    if (matchMySkillsOnly) {
      return [...list].sort(
        (a, b) => (b.match_score || 0) - (a.match_score || 0)
      );
    }
    return list;
  }, [opportunities, searchTerm, filterType, showSavedOnly, matchMySkillsOnly]);

  const bookmarkCount = opportunities.filter((item) => item.is_bookmarked).length;

  if (loading && opportunities.length === 0) {
    return <LoadingState message="Loading verified opportunities..." />;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadOpportunities(true)}
          tintColor={Colors.indigo}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>Opportunities</Text>
          <Text style={styles.pageSubtitle}>
            Verified tech internships & jobs matched to your skills.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleSyncRealJobs}
          disabled={syncing}
        >
          <Text style={styles.syncBtnText}>
            {syncing ? 'Syncing...' : '🔄 Refresh'}
          </Text>
        </TouchableOpacity>
      </View>

      {!!error && (
        <ErrorBanner
          message={error}
          onRetry={() => loadOpportunities(false)}
        />
      )}

      {/* Search */}
      <TextInput
        style={styles.searchInput}
        value={searchTerm}
        onChangeText={setSearchTerm}
        placeholder="Search role, company, location, or skill..."
        placeholderTextColor={Colors.textMuted}
      />

      {/* Type Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipsScroll}
      >
        {FILTER_TYPES.map((type) => {
          const active = filterType === type;
          return (
            <TouchableOpacity
              key={type}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilterType(type)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {type}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={[styles.chip, matchMySkillsOnly && styles.chipActive]}
          onPress={() => setMatchMySkillsOnly((p) => !p)}
        >
          <Text
            style={[
              styles.chipText,
              matchMySkillsOnly && styles.chipTextActive,
            ]}
          >
            🎯 Best Matches
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.chip, showSavedOnly && styles.chipActive]}
          onPress={() => setShowSavedOnly((p) => !p)}
        >
          <Text
            style={[styles.chipText, showSavedOnly && styles.chipTextActive]}
          >
            ⭐ Saved ({bookmarkCount})
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <Text style={styles.countMeta}>
        Showing {filtered.length} of {opportunities.length} listings
      </Text>

      {filtered.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>No matching opportunities</Text>
          <Text style={styles.bodyText}>
            Try clearing your filters or tapping Refresh to sync live jobs.
          </Text>
          <PrimaryButton
            title="Reset Filters"
            variant="secondary"
            onPress={() => {
              setSearchTerm('');
              setFilterType('All');
              setShowSavedOnly(false);
              setMatchMySkillsOnly(false);
            }}
            style={{ marginTop: Spacing.sm }}
          />
        </Card>
      ) : (
        filtered.map((item) => {
          const matchScore = item.match_score ?? 50;
          const matchTone =
            matchScore >= 70
              ? 'success'
              : matchScore >= 40
                ? 'warning'
                : 'neutral';

          return (
            <Card key={item.id}>
              <View style={styles.cardTopRow}>
                <View style={styles.badgeGroup}>
                  <Badge label={item.type || 'Role'} tone="indigo" />
                  <Badge label={`${matchScore}% Skill Fit`} tone={matchTone} />
                </View>

                <TouchableOpacity
                  onPress={() => toggleBookmark(item)}
                  style={styles.bookmarkBtn}
                >
                  <Text style={styles.bookmarkText}>
                    {item.is_bookmarked ? '★ Saved' : '☆ Save'}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.jobTitle}>{item.title}</Text>
              <Text style={styles.companyLine}>
                {item.company} • 📍 {item.location || 'Remote'}
              </Text>

              {!!item.salary && (
                <Text style={styles.salaryText}>💰 {item.salary}</Text>
              )}

              {!!item.description && (
                <Text style={styles.bodyText} numberOfLines={3}>
                  {item.description}
                </Text>
              )}

              {item.skills && item.skills.length > 0 && (
                <View style={styles.skillsWrap}>
                  {item.skills.slice(0, 6).map((skill) => {
                    const isMatched = item.matched_skills?.some(
                      (m) => m.toLowerCase() === skill.toLowerCase()
                    );
                    return (
                      <Badge
                        key={skill}
                        label={isMatched ? `✓ ${skill}` : skill}
                        tone={isMatched ? 'success' : 'neutral'}
                      />
                    );
                  })}
                </View>
              )}

              {!!item.application_url && (
                <PrimaryButton
                  title="Apply on Company Site ↗"
                  onPress={() => Linking.openURL(item.application_url!)}
                  style={{ marginTop: Spacing.sm }}
                />
              )}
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
  searchInput: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  chipsScroll: {
    marginBottom: Spacing.sm,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: Colors.indigo,
    borderColor: Colors.indigo,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.white,
  },
  countMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  badgeGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  bookmarkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bookmarkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.indigoDark,
  },
  jobTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navy,
  },
  companyLine: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
    marginBottom: 6,
  },
  salaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.success,
    marginBottom: 6,
  },
  bodyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  skillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: Spacing.sm,
  },
});
