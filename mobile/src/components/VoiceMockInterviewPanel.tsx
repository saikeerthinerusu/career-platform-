import React, { useEffect, useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { Badge, Card, PrimaryButton } from './UI';
import { api, getApiErrorMessage } from '../services/api';
import { Colors, Radius, Spacing } from '../theme/colors';

interface InterviewQuestion {
  category: string;
  question: string;
  tip: string;
}

interface VoiceFeedbackResult {
  source: string;
  target_role: string;
  duration_seconds: number;
  audio_received_bytes: number;
  pacing_status: string;
  feedback: string;
  key_points_to_cover: string[];
}

export default function VoiceMockInterviewPanel({
  targetRole,
}: {
  targetRole: string;
}) {
  const [questions, setQuestions] = useState<InterviewQuestion[]>([
    {
      category: 'Technical Core',
      question: `Walk me through a key project or architecture decision you built for ${targetRole}.`,
      tip: 'Use a clear structure: problem, design choice, trade-offs, and measurable result.',
    },
  ]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackResult, setFeedbackResult] = useState<VoiceFeedbackResult | null>(
    null
  );
  const [isSpeaking, setIsSpeaking] = useState(false);

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder, 250);
  const player = useAudioPlayer(recordedUri);
  const playerStatus = useAudioPlayerStatus(player);

  useEffect(() => {
    return () => {
      void Speech.stop();
    };
  }, []);

  const currentQuestion = questions[questionIndex] || questions[0];

  async function loadRoleQuestions() {
    setLoadingQuestions(true);
    try {
      const response = await api.post<{ data?: InterviewQuestion[] }>(
        '/agent/action',
        {
          action_type: 'technical_interview_prep',
          params: { target_role: targetRole },
        }
      );
      if (response.data?.data && response.data.data.length > 0) {
        setQuestions(response.data.data);
        setQuestionIndex(0);
        setRecordedUri(null);
        setFeedbackResult(null);
      }
    } catch (err) {
      Alert.alert(
        'Notice',
        getApiErrorMessage(err, 'Could not refresh interview questions.')
      );
    } finally {
      setLoadingQuestions(false);
    }
  }

  function speakText(text: string) {
    void Speech.stop();
    setIsSpeaking(true);
    Speech.speak(text, {
      rate: 0.96,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  }

  function stopSpeaking() {
    void Speech.stop();
    setIsSpeaking(false);
  }

  async function handleStartRecording() {
    try {
      stopSpeaking();
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Microphone Permission Required',
          'Please allow microphone access to record your mock interview answer.'
        );
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      setFeedbackResult(null);
      setRecordedUri(null);
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
    } catch (err) {
      Alert.alert(
        'Recording Error',
        err instanceof Error ? err.message : 'Unable to start recording.'
      );
    }
  }

  async function handleStopRecording() {
    try {
      const elapsedSec = Math.max(
        1,
        Math.round((recorderState.durationMillis || 0) / 1000)
      );
      await audioRecorder.stop();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      setRecordedDurationSec(elapsedSec);
      setRecordedUri(audioRecorder.uri || null);
    } catch (err) {
      Alert.alert(
        'Stop Recording Error',
        err instanceof Error ? err.message : 'Unable to stop recording.'
      );
    }
  }

  async function handlePlayPauseRecording() {
    if (!recordedUri) return;
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
      if (playerStatus.playing) {
        player.pause();
      } else {
        if (
          playerStatus.duration > 0 &&
          playerStatus.currentTime >= playerStatus.duration - 0.2
        ) {
          await player.seekTo(0);
        }
        player.play();
      }
    } catch (err) {
      Alert.alert(
        'Playback Error',
        err instanceof Error ? err.message : 'Unable to play audio.'
      );
    }
  }

  async function handleSubmitVoiceAnswer() {
    if (!recordedUri) {
      Alert.alert('Record First', 'Please record your spoken answer first.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('question', currentQuestion.question);
      formData.append('target_role', targetRole);
      formData.append('duration_seconds', String(recordedDurationSec));
      formData.append('transcript', notes.trim());
      formData.append('audio', {
        uri: recordedUri,
        name: 'interview-answer.m4a',
        type: 'audio/mp4',
      } as unknown as Blob);

      const response = await api.post<VoiceFeedbackResult>(
        '/agent/voice-interview',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
          timeout: 30000,
        }
      );

      setFeedbackResult(response.data);
    } catch (err) {
      Alert.alert(
        'Evaluation Failed',
        getApiErrorMessage(err, 'Unable to evaluate voice recording.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  const liveSeconds = Math.round((recorderState.durationMillis || 0) / 1000);

  return (
    <Card style={styles.panelCard}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>🎙️ Voice Mock Interview Studio</Text>
          <Text style={styles.subtitle}>
            Hear questions aloud via Text-to-Speech and record spoken answers on your phone microphone.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={loadRoleQuestions}
          disabled={loadingQuestions}
        >
          <Text style={styles.refreshBtnText}>
            {loadingQuestions ? 'Loading...' : 'New Set'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.questionBox}>
        <View style={styles.qHeader}>
          <Badge label={currentQuestion.category} tone="indigo" />
          <Text style={styles.qCounter}>
            Q{questionIndex + 1} / {questions.length}
          </Text>
        </View>

        <Text style={styles.questionText}>{currentQuestion.question}</Text>

        <View style={styles.qActionsRow}>
          <TouchableOpacity
            style={styles.smallBtn}
            onPress={() =>
              isSpeaking ? stopSpeaking() : speakText(currentQuestion.question)
            }
          >
            <Text style={styles.smallBtnText}>
              {isSpeaking ? '⏹ Stop Voice' : '🔊 Hear Question'}
            </Text>
          </TouchableOpacity>

          {questions.length > 1 && (
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => {
                setQuestionIndex((prev) => (prev + 1) % questions.length);
                setRecordedUri(null);
                setFeedbackResult(null);
              }}
            >
              <Text style={styles.smallBtnText}>Next Question →</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Microphone Recorder Controls */}
      <View style={styles.recorderBox}>
        <Text style={styles.recStatus}>
          {recorderState.isRecording
            ? `🔴 Recording... ${liveSeconds}s`
            : recordedUri
              ? `✅ Recorded Answer (${recordedDurationSec}s)`
              : 'Tap Record Answer and speak clearly'}
        </Text>

        <View style={styles.recButtonsRow}>
          <PrimaryButton
            title={
              recorderState.isRecording ? '⏹ Stop Recording' : '🎙️ Record Answer'
            }
            variant={recorderState.isRecording ? 'danger' : 'primary'}
            onPress={
              recorderState.isRecording
                ? handleStopRecording
                : handleStartRecording
            }
            style={{ flex: 1 }}
          />

          {recordedUri && !recorderState.isRecording && (
            <PrimaryButton
              title={playerStatus.playing ? '⏸ Pause' : '▶ Play'}
              variant="secondary"
              onPress={handlePlayPauseRecording}
              style={{ paddingHorizontal: 18 }}
            />
          )}
        </View>

        <TextInput
          style={styles.notesInput}
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional key points / notes from your answer..."
          placeholderTextColor={Colors.textMuted}
        />

        {recordedUri && !recorderState.isRecording && (
          <PrimaryButton
            title={
              submitting ? 'Analyzing Voice Answer...' : '⚡ Analyze Voice Answer'
            }
            loading={submitting}
            onPress={handleSubmitVoiceAnswer}
          />
        )}
      </View>

      {/* Coaching Feedback */}
      {feedbackResult && (
        <View style={styles.feedbackCard}>
          <View style={styles.qHeader}>
            <Badge label={feedbackResult.pacing_status} tone="success" />
            <TouchableOpacity
              onPress={() =>
                isSpeaking
                  ? stopSpeaking()
                  : speakText(feedbackResult.feedback)
              }
            >
              <Text style={styles.smallBtnText}>
                {isSpeaking ? '⏹ Stop' : '🔊 Read Feedback'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sourceLabel}>{feedbackResult.source}</Text>
          <Text style={styles.feedbackText}>{feedbackResult.feedback}</Text>

          {feedbackResult.key_points_to_cover?.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.tipsTitle}>Rubric Checklist:</Text>
              {feedbackResult.key_points_to_cover.map((pt, idx) => (
                <Text key={idx} style={styles.tipBullet}>
                  • {pt}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  panelCard: {
    borderColor: Colors.indigo,
    borderWidth: 1.5,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navy,
  },
  subtitle: {
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  refreshBtn: {
    backgroundColor: Colors.indigoSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  refreshBtnText: {
    color: Colors.indigoDark,
    fontWeight: '700',
    fontSize: 12,
  },
  questionBox: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: Spacing.sm,
  },
  qHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  qCounter: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  questionText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.textPrimary,
    lineHeight: 21,
  },
  qActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
    flexWrap: 'wrap',
  },
  smallBtn: {
    backgroundColor: Colors.indigoSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  smallBtnText: {
    color: Colors.indigoDark,
    fontSize: 12,
    fontWeight: '700',
  },
  recorderBox: {
    gap: 8,
  },
  recStatus: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  recButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  notesInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: Colors.textPrimary,
    backgroundColor: Colors.surfaceMuted,
  },
  feedbackCard: {
    marginTop: Spacing.md,
    padding: 12,
    borderRadius: Radius.sm,
    backgroundColor: Colors.indigoSoft,
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  sourceLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.indigoDark,
    marginBottom: 4,
  },
  feedbackText: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  tipsTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: Colors.navy,
    marginBottom: 2,
  },
  tipBullet: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
});
