import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Camera,
  CameraOff,
  Check,
  CircleAlert,
  Crop,
  FileWarning,
  Hourglass,
  ImageOff,
  Images,
  KeyRound,
  PencilLine,
  ReceiptText,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  WifiOff,
  X,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScanComingSoon } from '../../src/components/ScanComingSoon';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { FadeIn, IconTile, ListGroup, ListRow, PremiumButton } from '../../src/components/ui';
import { BILL_SCAN_ENABLED } from '../../src/constants/features';
import { APP_COLORS, RADIUS, SPACE, TYPE } from '../../src/constants/theme';
import { GeminiScanError, scanReceipt } from '../../src/services/gemini';
import { useProfileStore } from '../../src/stores/profileStore';
import { useScanStore } from '../../src/stores/scanStore';
import { userMessage } from '../../src/lib/userError';

type Phase = 'idle' | 'preparing' | 'analysing';

type ScanErrorKind =
  | 'permission_camera'
  | 'permission_library'
  | 'config_error'
  | 'network'
  | 'rate_limit'
  | 'not_receipt'
  | 'parse_error'
  | 'timeout'
  | 'aborted'
  | 'picker'
  | 'unknown';

interface ScanErrorState {
  kind: ScanErrorKind;
  message: string;
  /** Permission was permanently denied — only the OS settings screen can fix it. */
  needsSettings?: boolean;
}

const STEPS = [
  'Optimising image',
  'Reading your bill',
  'Reading items, tax & total',
  'Matching categories',
] as const;

const ERROR_META: Record<ScanErrorKind, { title: string; Icon: typeof Camera }> = {
  permission_camera: { title: 'Camera access needed', Icon: CameraOff },
  permission_library: { title: 'Photo access needed', Icon: ImageOff },
  config_error: { title: 'Scanning is not set up', Icon: KeyRound },
  network: { title: 'Couldn’t connect', Icon: WifiOff },
  rate_limit: { title: 'Scanning is busy', Icon: Hourglass },
  not_receipt: { title: 'That does not look like a bill', Icon: ImageOff },
  parse_error: { title: 'Could not read this bill', Icon: FileWarning },
  timeout: { title: 'That took too long', Icon: Hourglass },
  aborted: { title: 'Scan cancelled', Icon: X },
  picker: { title: 'Could not open the picker', Icon: CircleAlert },
  unknown: { title: 'Scan failed', Icon: CircleAlert },
};

/** Best-effort delete; only touches files inside the app cache so a user's gallery original is never removed. */
function safeDeleteCacheFile(uri: string | null | undefined) {
  if (!uri) return;
  try {
    if (!uri.startsWith(Paths.cache.uri)) return;
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // ignore cleanup errors
  }
}

export default function ScanBillScreen() {
  // While scanning is "coming soon", no photo is taken and nothing reaches the AI service.
  return BILL_SCAN_ENABLED ? <ScanFlow /> : <ScanComingSoon />;
}

function ScanFlow() {
  const insets = useSafeAreaInsets();
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const [phase, setPhase] = useState<Phase>('idle');
  const [step, setStep] = useState(0);
  const [error, setError] = useState<ScanErrorState | null>(null);

  // Synchronous guard against double taps (state updates are async, so a quick
  // second tap could otherwise open the camera twice or start two scans).
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Leaving the screen cancels the in-flight Gemini request.
      abortRef.current?.abort();
    };
  }, []);

  const busy = phase !== 'idle';

  // Advance the cosmetic sub-steps while Gemini is working.
  useEffect(() => {
    if (phase !== 'analysing') return;
    const t1 = setTimeout(() => setStep(2), 1400);
    const t2 = setTimeout(() => setStep(3), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [phase]);

  const processImage = async (sourceUri: string) => {
    setPhase('preparing');
    setStep(0);
    setError(null);
    let tempUri: string | null = null;
    try {
      const ctx = ImageManipulator.ImageManipulator.manipulate(sourceUri);
      ctx.resize({ width: 1280 });
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      tempUri = saved.uri;

      const base64 = await new File(tempUri).base64();

      // Image bytes are now in memory — drop both files before the network call.
      safeDeleteCacheFile(tempUri);
      if (sourceUri !== tempUri) safeDeleteCacheFile(sourceUri);

      if (!mountedRef.current) return;
      setPhase('analysing');
      setStep(1);
      const controller = new AbortController();
      abortRef.current = controller;
      const draft = await scanReceipt(base64, 'image/jpeg', currency, undefined, {
        signal: controller.signal,
      });

      // User backed out while Gemini was working — don't yank them to the review screen.
      if (!mountedRef.current) return;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      useScanStore.getState().setDraft(draft);
      router.replace('/scan/review');
    } catch (err) {
      if (!mountedRef.current) return;
      // User tapped Cancel — return quietly to the idle state.
      if (
        abortRef.current?.signal.aborted ||
        (err instanceof GeminiScanError && err.code === 'aborted')
      ) {
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (err instanceof GeminiScanError) {
        setError({ kind: err.code, message: err.message });
      } else {
        setError({
          kind: 'unknown',
          message: userMessage(err, 'Failed to scan bill.'),
        });
      }
    } finally {
      abortRef.current = null;
      // Covers failures before the base64 read (e.g. manipulate/save threw).
      safeDeleteCacheFile(tempUri);
      if (sourceUri !== tempUri) safeDeleteCacheFile(sourceUri);
      if (mountedRef.current) setPhase('idle');
    }
  };

  const run = async (source: 'camera' | 'library') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError({
          kind: source === 'camera' ? 'permission_camera' : 'permission_library',
          message:
            source === 'camera'
              ? 'Allow camera access to photograph your bill.'
              : 'Allow photo library access to pick a bill image.',
          needsSettings: !perm.canAskAgain,
        });
        return;
      }

      let result: ImagePicker.ImagePickerResult;
      try {
        result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                quality: 0.9,
              })
            : await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.9,
              });
      } catch (err) {
        setError({
          kind: 'picker',
          message:
            userMessage(
              err,
              source === 'camera'
                ? 'The camera is unavailable on this device.'
                : 'Could not open your photo library.'
            ),
        });
        return;
      }

      const uri = !result.canceled ? result.assets[0]?.uri : undefined;
      if (uri) await processImage(uri);
    } finally {
      busyRef.current = false;
    }
  };

  const meta = error ? ERROR_META[error.kind] : null;
  const canRetry = error !== null && error.kind !== 'config_error' && !error.needsSettings;

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Scan bill" subtitle="Items, tax and total in seconds" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: SPACE.xxl }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!busy}
      >
        <FadeIn>
          <Viewfinder phase={phase} step={step} />
        </FadeIn>

        {error && meta ? (
          <FadeIn>
            <View style={styles.errorCard}>
              <View style={styles.errorHead}>
                <meta.Icon size={18} color={APP_COLORS.danger} strokeWidth={2} />
                <Text style={styles.errorTitle}>{meta.title}</Text>
              </View>
              <Text style={styles.errorText}>{error.message}</Text>
              <View style={styles.errorActions}>
                {error.needsSettings ? (
                  <PremiumButton
                    title="Open Settings"
                    variant="secondary"
                    compact
                    icon={<Settings2 size={14} color={APP_COLORS.text} />}
                    onPress={() => void Linking.openSettings()}
                  />
                ) : null}
                <PremiumButton
                  title="Enter manually"
                  variant={canRetry ? 'ghost' : 'secondary'}
                  compact
                  icon={<PencilLine size={14} color={APP_COLORS.textSecondary} />}
                  onPress={() => router.replace('/expense/add')}
                />
              </View>
            </View>
          </FadeIn>
        ) : null}

        {!busy ? (
          <FadeIn index={1}>
            <ListGroup title="For a clean read">
              <ListRow
                left={
                  <IconTile color="#FBBF24" size={34}>
                    <Sun size={16} color="#FBBF24" />
                  </IconTile>
                }
                title="Flat and well lit"
                subtitle="Avoid glare and shadows across the total."
              />
              <ListRow
                left={
                  <IconTile color={APP_COLORS.accent} size={34}>
                    <Crop size={16} color={APP_COLORS.accent} />
                  </IconTile>
                }
                title="Whole bill in frame"
                subtitle="Merchant at the top, total at the bottom."
              />
              <ListRow
                left={
                  <IconTile color={APP_COLORS.primaryLight} size={34}>
                    <ShieldCheck size={16} color={APP_COLORS.primaryLight} />
                  </IconTile>
                }
                title="Private by design"
                subtitle="Sent to Google’s AI to read the bill. Pockit never keeps the photo."
              />
            </ListGroup>
          </FadeIn>
        ) : null}
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, SPACE.lg) }]}>
        {phase === 'analysing' ? (
          <PremiumButton
            title="Cancel scan"
            variant="secondary"
            icon={<X size={18} color={APP_COLORS.text} />}
            onPress={() => abortRef.current?.abort()}
          />
        ) : (
          <>
            <PremiumButton
              title={error && canRetry ? 'Retake photo' : 'Take photo'}
              variant="emerald"
              icon={<Camera size={18} color="#09090B" strokeWidth={2.2} />}
              onPress={() => void run('camera')}
              disabled={busy}
            />
            <PremiumButton
              title="Choose from gallery"
              variant="secondary"
              icon={<Images size={18} color={APP_COLORS.text} />}
              onPress={() => void run('library')}
              disabled={busy}
            />
          </>
        )}
      </View>
    </View>
  );
}

/* ───────────────────────── Viewfinder ───────────────────────── */

const LINE_H = 56;

function Viewfinder({ phase, step }: { phase: Phase; step: number }) {
  const busy = phase !== 'idle';
  const height = useSharedValue(0);
  const sweep = useSharedValue(0);
  const breath = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    sweep.value = 0;
    sweep.value = withRepeat(
      withTiming(1, {
        duration: busy ? 1300 : 2800,
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      true
    );
    breath.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    if (busy) {
      pulse.value = withRepeat(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
    return () => {
      cancelAnimation(sweep);
      cancelAnimation(breath);
      cancelAnimation(pulse);
    };
  }, [busy, sweep, breath, pulse]);

  const lineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sweep.value * Math.max(0, height.value - LINE_H) }],
    opacity: height.value > 0 ? 1 : 0,
  }));

  const orbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.08 }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + pulse.value * 0.45,
    transform: [{ scale: 1 + pulse.value * 0.35 }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    height.value = e.nativeEvent.layout.height;
  };

  return (
    <View style={styles.finderBorder}>
      <View style={styles.finder} onLayout={onLayout}>
        <LinearGradient
          colors={['rgba(16, 185, 129, 0.10)', 'rgba(9, 9, 11, 0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 0.7 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <Animated.View style={[styles.scanLine, lineStyle]} pointerEvents="none">
          <LinearGradient
            colors={['rgba(16, 185, 129, 0)', 'rgba(16, 185, 129, 0.16)']}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(52, 211, 153, 0)', APP_COLORS.primaryLight, 'rgba(52, 211, 153, 0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.scanLineCore}
          />
        </Animated.View>

        <Corner pos="tl" breath={breath} />
        <Corner pos="tr" breath={breath} />
        <Corner pos="bl" breath={breath} />
        <Corner pos="br" breath={breath} />

        {busy ? (
          <View style={styles.finderCenter}>
            <View style={styles.orbWrap}>
              <Animated.View style={[styles.orbHalo, haloStyle]} />
              <Animated.View style={orbStyle}>
                <IconTile color={APP_COLORS.primaryLight} size={56}>
                  <Sparkles size={24} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
                </IconTile>
              </Animated.View>
            </View>
            <Text style={styles.finderTitle}>Reading your bill</Text>
            <View style={styles.steps}>
              {STEPS.map((label, i) => {
                const done = i < step;
                const active = i === step;
                return (
                  <View key={label} style={styles.stepRow}>
                    <View style={styles.stepIcon}>
                      {done ? (
                        <Check size={13} color={APP_COLORS.primaryLight} strokeWidth={2.6} />
                      ) : active ? (
                        <ActivityIndicator size="small" color={APP_COLORS.primaryLight} />
                      ) : (
                        <View style={styles.stepDot} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.stepText,
                        done ? styles.stepDone : active ? styles.stepActive : null,
                      ]}
                    >
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.finderCenter}>
            <IconTile color={APP_COLORS.primaryLight} size={56}>
              <ReceiptText size={26} color={APP_COLORS.primaryLight} strokeWidth={1.7} />
            </IconTile>
            <Text style={styles.finderTitle}>Scan a bill or receipt</Text>
            <Text style={styles.finderSub}>
              Merchant, line items, tax and total are extracted for you to review before saving.
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

type CornerPos = 'tl' | 'tr' | 'bl' | 'br';
const CORNER = 26;
const INSET = 14;

function Corner({ pos, breath }: { pos: CornerPos; breath: SharedValue<number> }) {
  const top = pos === 'tl' || pos === 'tr';
  const left = pos === 'tl' || pos === 'bl';

  // Opacity-only "breathing": moving the corners read as jitter on screen open.
  const anim = useAnimatedStyle(() => ({ opacity: 0.55 + breath.value * 0.45 }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.corner,
        top ? { top: INSET, borderTopWidth: 2 } : { bottom: INSET, borderBottomWidth: 2 },
        left ? { left: INSET, borderLeftWidth: 2 } : { right: INSET, borderRightWidth: 2 },
        pos === 'tl' && { borderTopLeftRadius: 10 },
        pos === 'tr' && { borderTopRightRadius: 10 },
        pos === 'bl' && { borderBottomLeftRadius: 10 },
        pos === 'br' && { borderBottomRightRadius: 10 },
        anim,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
  content: { padding: SPACE.lg, gap: SPACE.xl },

  finderBorder: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.surface,
    overflow: 'hidden',
  },
  finder: {
    aspectRatio: 0.92,
    minHeight: 300,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: LINE_H,
    justifyContent: 'flex-end',
  },
  scanLineCore: { height: 1.5 },
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderColor: APP_COLORS.primary,
  },
  finderCenter: {
    alignItems: 'center',
    paddingHorizontal: SPACE.xxl + 8,
    gap: SPACE.md,
  },
  finderTitle: { ...TYPE.heading, marginTop: SPACE.xs },
  finderSub: {
    fontSize: 13,
    lineHeight: 19,
    color: APP_COLORS.textMuted,
    textAlign: 'center',
  },
  orbWrap: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbHalo: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
  },
  steps: {
    alignSelf: 'stretch',
    gap: 10,
    marginTop: SPACE.xs,
    paddingHorizontal: SPACE.sm,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepIcon: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: APP_COLORS.border,
  },
  stepText: { fontSize: 13, fontWeight: '500', color: APP_COLORS.textMuted },
  stepActive: { color: APP_COLORS.text },
  stepDone: { color: APP_COLORS.textSecondary },

  errorCard: {
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.dangerContainer,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
    gap: SPACE.sm,
  },
  errorHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: APP_COLORS.text,
    letterSpacing: -0.2,
  },
  errorText: { fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
  errorActions: {
    flexDirection: 'row',
    gap: SPACE.sm,
    marginTop: SPACE.xs,
    flexWrap: 'wrap',
  },

  bottomBar: {
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.md,
    gap: SPACE.sm + 2,
    borderTopWidth: 1,
    borderTopColor: APP_COLORS.borderSubtle,
    backgroundColor: APP_COLORS.background,
  },
});
