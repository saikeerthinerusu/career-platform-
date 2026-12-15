import React, { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Speech from 'expo-speech';
import { Badge, Card, PrimaryButton } from '../components/UI';
import VoiceMockInterviewPanel from '../components/VoiceMockInterviewPanel';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';
import { AgentActionHistoryItem, AgentState } from '../types/api';

interface ChatMessage {
  id: string;
  sender: 'user' | 'agent';
  text: string;
  timestamp: string;
  suggestedActions?: string[];
}

interface ActionResultPayload {
  action_type: string;
  data: any;
}

const INITIAL_WELCOME: ChatMessage = {
  id: 'welcome-1',
  sender: 'agent',
  text:
    'Hello! I am your CareerPath AI Agent. Ask me anything about your career progression, missing skills, portfolio project ideas, real job matches, or interview prep!',
  timestamp: 'Now',
  suggestedActions: [
    'Analyze My Career Fit',
    'Generate Custom Roadmap',
    'Find Matching Real Jobs',
    'Recommend Portfolio Projects',
    'Technical Interview Prep',
  ],
};

export default function AIAgentScreen() {
  const [activeTab, setActiveTab] = useState<'chat' | 'tools' | 'history'>('chat');
  const [agentState, setAgentState] = useState<AgentState | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_WELCOME]);
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const chatScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // Tools state
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<ActionResultPayload | null>(null);

  // History & Feedback state
  const [history, setHistory] = useState<AgentActionHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [ratingValue, setRatingValue] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);

  const fetchAgentOverview = useCallback(async () => {
    try {
      const response = await api.get<AgentState>('/agent/state');
      setAgentState(response.data);
    } catch {
      // Optional overview
    }
  }, []);

  const fetchActionHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const response = await api.get<AgentActionHistoryItem[]>('/agent/action-history');
      setHistory(response.data || []);
    } catch {
      // Ignore transient error
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void fetchAgentOverview();
    return () => {
      void Speech.stop();
    };
  }, [fetchAgentOverview]);

  function toggleSpeakMessage(msgId: string, text: string) {
    if (speakingMsgId === msgId) {
      void Speech.stop();
      setSpeakingMsgId(null);
      return;
    }
    void Speech.stop();
    setSpeakingMsgId(msgId);
    const plain = text.replace(/[#*`]/g, '');
    Speech.speak(plain, {
      rate: 0.98,
      onDone: () => setSpeakingMsgId(null),
      onStopped: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  }

  useEffect(() => {
    if (activeTab === 'history') {
      void fetchActionHistory();
    }
  }, [activeTab, fetchActionHistory]);

  async function handleSendMessage(textOverride?: string) {
    const prompt = (textOverride ?? inputMessage).trim();
    if (!prompt || isSending) return;

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: prompt,
      timestamp: nowLabel,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInputMessage('');
    setIsSending(true);

    setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({ animated: true });
    }, 50);

    try {
      const response = await api.post<{
        reply?: string;
        suggested_actions?: string[];
      }>('/agent/chat', { message: prompt });

      const agentMsg: ChatMessage = {
        id: `agent-${Date.now()}`,
        sender: 'agent',
        text: response.data.reply || 'I have analyzed your request.',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        suggestedActions: response.data.suggested_actions || [],
      };

      setMessages((prev) => [...prev, agentMsg]);
      if (autoSpeak) {
        toggleSpeakMessage(agentMsg.id, agentMsg.text);
      }
      void fetchAgentOverview();
    } catch (err) {
      Alert.alert('AI Agent Error', getApiErrorMessage(err, 'Unable to respond.'));
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'agent',
          text: 'I encountered an error communicating with the reasoning engine. Please try again.',
          timestamp: nowLabel,
        },
      ]);
    } finally {
      setIsSending(false);
      setTimeout(() => {
        chatScrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }

  async function handleRunAction(actionType: string) {
    setRunningAction(actionType);
    setActionResult(null);

    try {
      const response = await api.post<ActionResultPayload>('/agent/action', {
        action_type: actionType,
        params: { target_role: agentState?.target_role || 'Software Engineer' },
      });
      setActionResult(response.data);
      void fetchAgentOverview();
    } catch (err) {
      Alert.alert(
        'Action Failed',
        getApiErrorMessage(err, 'Failed to execute agent action.')
      );
    } finally {
      setRunningAction(null);
    }
  }

  async function handleSubmitFeedback() {
    setIsSubmittingRating(true);
    try {
      await api.post('/agent/feedback', {
        career_id: 1,
        rating: ratingValue,
        comment: ratingComment.trim(),
      });
      Alert.alert('Saved', 'Reinforcement reward recorded! AI policy updated.');
      setRatingComment('');
      void fetchAgentOverview();
      void fetchActionHistory();
    } catch (err) {
      Alert.alert(
        'Error',
        getApiErrorMessage(err, 'Failed to submit feedback reward.')
      );
    } finally {
      setIsSubmittingRating(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {/* Header Banner */}
      <View style={styles.headerBanner}>
        <View style={styles.headerTopRow}>
          <Text style={styles.headerTitle}>AI Career Agent</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TouchableOpacity
              style={[
                styles.voiceTogglePill,
                autoSpeak && styles.voiceTogglePillActive,
              ]}
              onPress={() => {
                if (autoSpeak) {
                  void Speech.stop();
                  setSpeakingMsgId(null);
                }
                setAutoSpeak((prev) => !prev);
              }}
            >
              <Text style={styles.voiceToggleText}>
                {autoSpeak ? '🔊 Voice On' : '🔇 Voice Off'}
              </Text>
            </TouchableOpacity>
            <Badge label="⚡ Active" tone="success" />
          </View>
        </View>
        {agentState && (
          <View style={styles.statsRow}>
            <View style={styles.statPill}>
              <Text style={styles.statPillLabel}>Target</Text>
              <Text style={styles.statPillVal} numberOfLines={1}>
                {agentState.target_role}
              </Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statPillLabel}>Readiness</Text>
              <Text style={styles.statPillVal}>{agentState.readiness_score}%</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statPillLabel}>Skills</Text>
              <Text style={styles.statPillVal}>{agentState.total_skills_logged}</Text>
            </View>
          </View>
        )}

        {/* Segment Tabs */}
        <View style={styles.tabsRow}>
          {(
            [
              { key: 'chat', label: '💬 Chat' },
              { key: 'tools', label: '⚡ Tools' },
              { key: 'history', label: '📜 History' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* TAB 1: CHAT */}
      {activeTab === 'chat' && (
        <View style={styles.chatContainer}>
          <ScrollView
            ref={chatScrollRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <View
                  key={msg.id}
                  style={[
                    styles.msgWrapper,
                    isUser ? styles.msgWrapperUser : styles.msgWrapperAgent,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      isUser ? styles.userBubble : styles.agentBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        isUser && styles.userBubbleText,
                      ]}
                    >
                      {msg.text}
                    </Text>
                  </View>
                  <View style={styles.msgMetaRow}>
                    <Text style={styles.msgTime}>{msg.timestamp}</Text>
                    {!isUser && (
                      <TouchableOpacity
                        onPress={() => toggleSpeakMessage(msg.id, msg.text)}
                      >
                        <Text style={styles.listenLink}>
                          {speakingMsgId === msg.id ? '⏹ Stop' : '🔊 Listen'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <View style={styles.chipsWrap}>
                      {msg.suggestedActions.map((action, idx) => (
                        <TouchableOpacity
                          key={idx}
                          style={styles.promptChip}
                          onPress={() => handleSendMessage(action)}
                        >
                          <Text style={styles.promptChipText}>{action}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}

            {isSending && (
              <View style={[styles.bubble, styles.agentBubble, styles.typingRow]}>
                <ActivityIndicator size="small" color={Colors.indigo} />
                <Text style={styles.typingText}>
                  Synthesizing career advice...
                </Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.inputBar}>
            <TextInput
              style={styles.chatInput}
              value={inputMessage}
              onChangeText={setInputMessage}
              placeholder="Ask your AI Career Agent..."
              placeholderTextColor={Colors.textMuted}
              editable={!isSending}
              multiline
            />
            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!inputMessage.trim() || isSending) && { opacity: 0.5 },
              ]}
              onPress={() => handleSendMessage()}
              disabled={!inputMessage.trim() || isSending}
            >
              <Text style={styles.sendBtnText}>Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* TAB 2: AUTONOMOUS TOOLS */}
      {activeTab === 'tools' && (
        <ScrollView contentContainerStyle={styles.tabContent}>
          <VoiceMockInterviewPanel
            targetRole={agentState?.target_role || 'Software Engineer'}
          />
          {[
            {
              key: 'career_audit',
              title: '🔬 Deep Career Fit Audit',
              desc: `Diagnostic of your skills vs ${agentState?.target_role || 'your target role'}.`,
              btn: 'Execute Audit',
            },
            {
              key: 'generate_tailored_roadmap',
              title: '🗺️ Generate Dynamic Roadmap',
              desc: 'Synthesize a progressive curriculum tailored to your skill gaps.',
              btn: 'Generate Roadmap',
            },
            {
              key: 'match_real_opportunities',
              title: '💼 Match Real Opportunities',
              desc: 'Evaluate live openings with skill-overlap scoring.',
              btn: 'Match Real Jobs',
            },
            {
              key: 'generate_portfolio_projects',
              title: '💡 Portfolio Project Architect',
              desc: 'Design portfolio projects to bridge your missing skills.',
              btn: 'Design Projects',
            },
            {
              key: 'technical_interview_prep',
              title: '🎙️ Mock Interview Simulator',
              desc: 'Generate targeted technical questions and evaluation tips.',
              btn: 'Generate Questions',
            },
          ].map((tool) => (
            <Card key={tool.key}>
              <Text style={styles.toolTitle}>{tool.title}</Text>
              <Text style={styles.toolDesc}>{tool.desc}</Text>
              <PrimaryButton
                title={runningAction === tool.key ? 'Running...' : tool.btn}
                loading={runningAction === tool.key}
                disabled={runningAction !== null}
                onPress={() => handleRunAction(tool.key)}
                style={{ marginTop: Spacing.sm }}
              />
            </Card>
          ))}

          {actionResult && (
            <Card style={styles.resultCard}>
              <View style={styles.resultHeader}>
                <Text style={styles.resultTitle}>
                  {actionResult.action_type.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <TouchableOpacity onPress={() => setActionResult(null)}>
                  <Text style={styles.dismissText}>Dismiss ✕</Text>
                </TouchableOpacity>
              </View>

              {actionResult.action_type === 'career_audit' && (
                <View style={{ gap: 8 }}>
                  <Text style={styles.bodyText}>
                    Role: {actionResult.data.target_role} • Fit:{' '}
                    {actionResult.data.fit_score}% (
                    {actionResult.data.readiness_level})
                  </Text>
                  <Text style={styles.subHead}>Strengths</Text>
                  <View style={styles.chipsWrap}>
                    {(actionResult.data.strengths || []).map((s: string, i: number) => (
                      <Badge key={i} label={s} tone="success" />
                    ))}
                  </View>
                  <Text style={styles.subHead}>Critical Gaps</Text>
                  <View style={styles.chipsWrap}>
                    {(actionResult.data.critical_gaps || []).map(
                      (s: string, i: number) => (
                        <Badge key={i} label={s} tone="danger" />
                      )
                    )}
                  </View>
                  <Text style={styles.bodyText}>
                    30d: {actionResult.data.action_plan_30_days}
                  </Text>
                  <Text style={styles.bodyText}>
                    60d: {actionResult.data.action_plan_60_days}
                  </Text>
                  <Text style={styles.bodyText}>
                    90d: {actionResult.data.action_plan_90_days}
                  </Text>
                </View>
              )}

              {actionResult.action_type === 'generate_tailored_roadmap' && (
                <View style={{ gap: 8 }}>
                  <Text style={styles.subHead}>
                    {actionResult.data.career} ({actionResult.data.total_steps}{' '}
                    Milestones)
                  </Text>
                  {!!actionResult.data.ai_guidance && (
                    <Text style={styles.bodyText}>{actionResult.data.ai_guidance}</Text>
                  )}
                  {(actionResult.data.roadmap || []).map((step: any, i: number) => (
                    <View key={step.step_id || i} style={styles.subCard}>
                      <Text style={styles.subHead}>
                        {i + 1}. {step.title}
                      </Text>
                      <Text style={styles.bodyText}>{step.description}</Text>
                    </View>
                  ))}
                </View>
              )}

              {actionResult.action_type === 'match_real_opportunities' && (
                <View style={{ gap: 10 }}>
                  {(actionResult.data || []).map((opp: any) => (
                    <View key={opp.id} style={styles.subCard}>
                      <Text style={styles.subHead}>
                        {opp.title} ({opp.match_score}% Match)
                      </Text>
                      <Text style={styles.mutedText}>
                        {opp.company} • {opp.location}
                      </Text>
                      {!!opp.application_url && (
                        <TouchableOpacity
                          onPress={() => Linking.openURL(opp.application_url)}
                          style={{ marginTop: 6 }}
                        >
                          <Text style={styles.linkText}>Apply Directly ↗</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </View>
              )}

              {actionResult.action_type === 'generate_portfolio_projects' && (
                <View style={{ gap: 10 }}>
                  {(actionResult.data || []).map((proj: any, i: number) => (
                    <View key={i} style={styles.subCard}>
                      <Text style={styles.subHead}>{proj.title}</Text>
                      <Text style={styles.mutedText}>Stack: {proj.stack}</Text>
                      <Text style={styles.bodyText}>{proj.description}</Text>
                      <Text style={styles.mutedText}>
                        Resume: {proj.resume_bullet}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {actionResult.action_type === 'technical_interview_prep' && (
                <View style={{ gap: 10 }}>
                  {(actionResult.data || []).map((q: any, i: number) => (
                    <View key={i} style={styles.subCard}>
                      <Badge label={q.category || 'Technical'} tone="indigo" />
                      <Text style={[styles.subHead, { marginTop: 4 }]}>
                        Q{i + 1}: {q.question}
                      </Text>
                      <Text style={styles.bodyText}>Tip: {q.tip}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          )}
        </ScrollView>
      )}

      {/* TAB 3: HISTORY & RL FEEDBACK */}
      {activeTab === 'history' && (
        <ScrollView contentContainerStyle={styles.tabContent}>
          <Card>
            <Text style={styles.toolTitle}>
              ⭐ Train AI Policy (LinUCB Feedback)
            </Text>
            <Text style={styles.toolDesc}>
              Rate your recommendations to update the reinforcement learning policy.
            </Text>
            <View style={styles.ratingRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  style={[
                    styles.starChip,
                    ratingValue === star && styles.starChipActive,
                  ]}
                  onPress={() => setRatingValue(star)}
                >
                  <Text
                    style={[
                      styles.starChipText,
                      ratingValue === star && styles.starChipTextActive,
                    ]}
                  >
                    {star} ★
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.feedbackInput}
              value={ratingComment}
              onChangeText={setRatingComment}
              placeholder="Optional feedback note..."
              placeholderTextColor={Colors.textMuted}
            />
            <PrimaryButton
              title={isSubmittingRating ? 'Submitting...' : 'Submit Reward'}
              loading={isSubmittingRating}
              onPress={handleSubmitFeedback}
            />
          </Card>

          <Text style={styles.subHead}>
            Recent Agent Decisions ({history.length})
          </Text>
          {loadingHistory ? (
            <ActivityIndicator color={Colors.indigo} style={{ marginTop: 12 }} />
          ) : history.length === 0 ? (
            <Card>
              <Text style={styles.mutedText}>
                No actions logged yet. Chat or run an autonomous tool to create
                history.
              </Text>
            </Card>
          ) : (
            history.map((item) => (
              <Card key={item.id}>
                <Text style={styles.resultTitle}>
                  ⚡ {item.action_type.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <Text style={[styles.bodyText, { marginVertical: 4 }]}>
                  {item.explanation}
                </Text>
                <Text style={styles.mutedText}>Policy: {item.policy_name}</Text>
              </Card>
            ))
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBanner: {
    backgroundColor: Colors.navy,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.white,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  statPill: {
    flex: 1,
    backgroundColor: Colors.navyLight,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  statPillLabel: {
    fontSize: 10,
    color: '#cbd5e1',
  },
  statPillVal: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.white,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: Spacing.sm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: Colors.white,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#e2e8f0',
  },
  tabTextActive: {
    color: Colors.navy,
  },
  chatContainer: {
    flex: 1,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  msgWrapper: {
    marginBottom: Spacing.md,
    maxWidth: '88%',
  },
  msgWrapperUser: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  msgWrapperAgent: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  bubble: {
    padding: 12,
    borderRadius: Radius.md,
  },
  userBubble: {
    backgroundColor: Colors.indigo,
  },
  agentBubble: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  userBubbleText: {
    color: Colors.white,
  },
  msgTime: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 4,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  promptChip: {
    backgroundColor: Colors.indigoSoft,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  promptChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.indigoDark,
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typingText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: Spacing.sm,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  chatInput: {
    flex: 1,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
  },
  sendBtn: {
    backgroundColor: Colors.indigo,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  sendBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  tabContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  toolTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.navy,
  },
  toolDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  resultCard: {
    borderColor: Colors.indigo,
    borderWidth: 1.5,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  resultTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.indigoDark,
  },
  dismissText: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  subHead: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  mutedText: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  subCard: {
    padding: 10,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  linkText: {
    color: Colors.indigo,
    fontWeight: '700',
    fontSize: 13,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 6,
    marginVertical: Spacing.sm,
  },
  starChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
  },
  starChipActive: {
    backgroundColor: Colors.warningSoft,
    borderColor: Colors.warning,
  },
  starChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  starChipTextActive: {
    color: '#92400e',
  },
  feedbackInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
    marginBottom: Spacing.sm,
  },
  voiceTogglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  voiceTogglePillActive: {
    backgroundColor: Colors.indigo,
  },
  voiceToggleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.white,
  },
  msgMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  listenLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.indigo,
  },
});
