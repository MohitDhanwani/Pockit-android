import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { Gift, Heart, Star, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_COLORS, RADIUS, SPACE } from '../constants/theme';
import { submitFeedback } from '../services/engagement';
import { RecommendAnswer } from '../types';
import { PremiumButton, SegmentedControl } from './ui';

const RATING_LABELS = ['', 'Not great', 'Could be better', 'It’s okay', 'Really good', 'Love it!'];

const RECOMMEND_SEGMENTS = [
  { value: 'yes', label: 'Yes 🙌' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Not yet' },
] as const satisfies readonly { value: RecommendAnswer; label: string }[];

interface Props {
  visible: boolean;
  uid: string;
  email: string;
  displayName: string;
  /** "Maybe later" / close before submitting. */
  onDismiss: () => void;
  /** Closed after submitting. */
  onDone: () => void;
  onInvite: () => void;
}

export function FeedbackModal({ visible, uid, email, displayName, onDismiss, onDone, onInvite }: Props) {
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState(0);
  const [liked, setLiked] = useState('');
  const [improve, setImprove] = useState('');
  const [recommend, setRecommend] = useState<RecommendAnswer>('yes');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async () => {
    if (!rating || sending) return;
    setSending(true);
    setError(null);
    try {
      await submitFeedback({
        uid,
        email,
        displayName,
        rating,
        liked: liked.trim().slice(0, 1000),
        improve: improve.trim().slice(0, 1000),
        recommend,
        appVersion: Constants.expoConfig?.version ?? 'unknown',
        platform: Platform.OS,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSent(true);
    } catch {
      setError('Couldn’t send right now. Please check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={sent ? onDone : onDismiss}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={sent ? onDone : onDismiss} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
          <View style={styles.handle} />
          <Pressable
            onPress={sent ? onDone : onDismiss}
            hitSlop={10}
            style={styles.close}
            accessibilityLabel="Close"
          >
            <X size={16} color={APP_COLORS.textSecondary} />
          </Pressable>

          {sent ? (
            <View style={styles.thanks}>
              <View style={styles.heart}>
                <Heart size={26} color="#F472B6" fill="#F472B6" />
              </View>
              <Text style={styles.title}>Thank you, {displayName.split(' ')[0]}!</Text>
              <Text style={styles.sub}>
                Your feedback goes straight to the team building Pockit.
              </Text>
              <View style={styles.treatCard}>
                <Text style={styles.treatEmoji}>🍕 🍔 ☕</Text>
                <Text style={styles.treatTitle}>Know someone who’d love Pockit?</Text>
                <Text style={styles.treatSub}>
                  Share your code. When they join, you both get a surprise treat.
                </Text>
              </View>
              <PremiumButton
                title="Invite friends & get a treat"
                variant="emerald"
                icon={<Gift size={17} color="#09090B" />}
                onPress={onInvite}
              />
              <PremiumButton title="Done" variant="ghost" onPress={onDone} />
            </View>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.form}
            >
              <Text style={styles.title}>How’s Pockit so far?</Text>
              <Text style={styles.sub}>Takes 20 seconds and genuinely shapes what we build next.</Text>

              <View style={styles.stars}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    hitSlop={6}
                    accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setRating(n);
                    }}
                  >
                    <Star
                      size={38}
                      color={n <= rating ? '#FBBF24' : APP_COLORS.surfaceHover}
                      fill={n <= rating ? '#FBBF24' : 'transparent'}
                      strokeWidth={1.6}
                    />
                  </Pressable>
                ))}
              </View>
              <Text style={styles.ratingLabel}>{rating ? RATING_LABELS[rating] : 'Tap to rate'}</Text>

              <Field
                label="What do you like most?"
                value={liked}
                onChangeText={setLiked}
                placeholder="e.g. Scanning bills is super quick"
              />
              <Field
                label="What should we improve?"
                value={improve}
                onChangeText={setImprove}
                placeholder="Anything confusing, missing or annoying"
              />

              <View style={{ gap: 8 }}>
                <Text style={styles.label}>Would you recommend Pockit to friends?</Text>
                <SegmentedControl
                  segments={RECOMMEND_SEGMENTS}
                  value={recommend}
                  onChange={setRecommend}
                />
              </View>

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <PremiumButton
                title="Send feedback"
                onPress={() => void onSubmit()}
                loading={sending}
                disabled={!rating}
              />
              <PremiumButton title="Maybe later" variant="ghost" onPress={onDismiss} />
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={APP_COLORS.textMuted}
        style={styles.input}
        multiline
        maxLength={1000}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: APP_COLORS.borderSubtle,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.surfaceHover,
    marginBottom: SPACE.md,
  },
  close: {
    position: 'absolute',
    top: SPACE.lg,
    right: SPACE.lg,
    zIndex: 1,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.surfaceHover,
  },
  form: { gap: SPACE.lg, paddingBottom: SPACE.sm },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, color: APP_COLORS.text, textAlign: 'center' },
  sub: { fontSize: 13.5, lineHeight: 19, color: APP_COLORS.textSecondary, textAlign: 'center', marginTop: -8 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: SPACE.sm },
  ratingLabel: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textMuted, textAlign: 'center', marginTop: -6 },
  label: { fontSize: 13, fontWeight: '600', color: APP_COLORS.textSecondary },
  input: {
    minHeight: 58,
    borderRadius: RADIUS.md,
    backgroundColor: APP_COLORS.background,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    color: APP_COLORS.text,
    fontSize: 14,
    padding: SPACE.md,
    textAlignVertical: 'top',
  },
  error: { fontSize: 13, color: APP_COLORS.danger, textAlign: 'center' },
  thanks: { gap: SPACE.md, alignItems: 'stretch', paddingBottom: SPACE.sm },
  heart: {
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(244, 114, 182, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.xs,
  },
  treatCard: {
    marginTop: SPACE.sm,
    padding: SPACE.lg,
    gap: 6,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.primaryContainer,
    borderWidth: 1,
    borderColor: APP_COLORS.borderGlow,
    alignItems: 'center',
  },
  treatEmoji: { fontSize: 26, letterSpacing: 3 },
  treatTitle: { fontSize: 15, fontWeight: '700', color: APP_COLORS.text, textAlign: 'center' },
  treatSub: { fontSize: 13, lineHeight: 18, color: APP_COLORS.textSecondary, textAlign: 'center' },
});
