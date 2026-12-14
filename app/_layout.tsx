import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { onAuthStateChanged } from 'firebase/auth';
import { KeyRound, Wallet } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LegalConsentScreen } from '../src/components/LegalConsentScreen';
import { MaintenanceScreen } from '../src/components/MaintenanceScreen';
import { UpdateRequiredScreen } from '../src/components/UpdateRequiredScreen';
import { LEGAL_VERSION } from '../src/constants/legal';
import { APP_COLORS, RADIUS, SPACE } from '../src/constants/theme';
import { useAppAccess } from '../src/hooks/useAppAccess';
import { useOtaUpdates } from '../src/hooks/useOtaUpdates';
import { subscribeAppConfig } from '../src/services/appConfig';
import { configureGoogleSignIn, ensureUserSetupAndClaimInvites } from '../src/services/auth';
import { auth, isFirebaseConfigured } from '../src/services/firebase';
import { startUserListeners, stopAllListeners } from '../src/services/listeners';
import { resetAllStores } from '../src/stores';
import { useAppConfigStore } from '../src/stores/appConfigStore';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';

/* ───────────────────────── Branded splash ───────────────────────── */

function BrandSplash({ children }: { children?: React.ReactNode }) {
  return (
    <View style={styles.splash}>
      <LinearGradient
        colors={['rgba(16, 185, 129, 0.18)', 'rgba(129, 140, 248, 0.06)', 'rgba(9, 9, 11, 0)']}
        locations={[0, 0.45, 1]}
        style={styles.glow}
        pointerEvents="none"
      />
      <View style={styles.brand}>
        <LinearGradient
          colors={['rgba(52, 211, 153, 0.55)', 'rgba(129, 140, 248, 0.25)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.markBorder}
        >
          <View style={styles.mark}>
            <Wallet size={22} color={APP_COLORS.primaryLight} strokeWidth={1.8} />
          </View>
        </LinearGradient>
        <Text style={styles.wordmark}>
          pockit<Text style={{ color: APP_COLORS.primary }}>.</Text>
        </Text>
      </View>
      {children ?? (
        <ActivityIndicator style={styles.spinner} size="small" color={APP_COLORS.textMuted} />
      )}
    </View>
  );
}

/* ───────────────────────── Auth gate ───────────────────────── */

function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const profile = useProfileStore((s) => s.profile);
  const profileLoading = useProfileStore((s) => s.loading);
  const currentUidRef = useRef<string | null>(null);
  const pauseMessage = useAppConfigStore((s) => s.message);
  const downloadUrl = useAppConfigStore((s) => s.downloadUrl);
  const updateMessage = useAppConfigStore((s) => s.updateMessage);
  const access = useAppAccess();

  // Bug-fix releases (`eas update`) install themselves quietly.
  useOtaUpdates();

  // Global switches (pause, required build). Readable before sign-in so an outdated
  // build is stopped at the login screen too. On error the app stays usable.
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    return subscribeAppConfig(
      (config) => useAppConfigStore.getState().setConfig(config),
      (err) => console.warn('[config] listener error:', err)
    );
  }, []);

  useEffect(() => {
    // Without config Firebase can't authenticate; the warning screen below is shown instead.
    if (!isFirebaseConfigured) return;

    configureGoogleSignIn();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Same user re-emitted (e.g. token/profile refresh): just refresh the User object.
        // Re-flagging the profile as loading here would hang the splash, because
        // startUserListeners() no-ops for an already-active uid and never clears it.
        if (currentUidRef.current === firebaseUser.uid) {
          useAuthStore.getState().setUser(firebaseUser);
          return;
        }
        currentUidRef.current = firebaseUser.uid;

        // Mark the profile as loading *before* exposing the user. After a sign-out the
        // profile store is reset with loading=false, so without this the gate would see
        // (user, no profile, not loading) and bounce an onboarded user to onboarding
        // while ensureUserSetupAndClaimInvites() is still running.
        useProfileStore.getState().setLoading(true);
        useAuthStore.getState().setUser(firebaseUser);
        try {
          await ensureUserSetupAndClaimInvites(firebaseUser);
        } catch (err) {
          console.warn('ensureUserSetupAndClaimInvites error:', err);
        }
        // The user may have signed out (or switched) while we were awaiting.
        if (auth.currentUser?.uid !== firebaseUser.uid) return;
        startUserListeners(firebaseUser.uid);
        useAuthStore.getState().setInitialized(true);
      } else {
        currentUidRef.current = null;
        stopAllListeners();
        resetAllStores(); // sets user=null, initialized=true
      }
    });
    return () => {
      unsub();
      stopAllListeners();
    };
  }, []);

  const ready = isFirebaseConfigured && initialized && !(user && profileLoading);
  // Everyone (new and existing users) agrees to the current terms once, 18+ included.
  const needsConsent =
    ready && !!user && !!profile && (profile.legal?.version ?? 0) < LEGAL_VERSION;

  useEffect(() => {
    if (!ready) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboardingGroup = segments[0] === '(onboarding)';

    if (!user) {
      if (!inAuthGroup) {
        // Clear the signed-in history (tabs, settings…) so Back from login can't return to it.
        if (router.canDismiss()) router.dismissAll();
        router.replace('/(auth)/login');
      }
      return;
    }

    if (!profile?.onboardingCompleted) {
      if (!inOnboardingGroup) {
        if (router.canDismiss()) router.dismissAll();
        router.replace('/(onboarding)');
      }
      return;
    }

    if (inAuthGroup || inOnboardingGroup || !segments[0]) {
      router.replace('/(tabs)');
    }
  }, [ready, user, profile?.onboardingCompleted, segments, router]);

  if (!isFirebaseConfigured) {
    return (
      <BrandSplash>
        <View style={styles.configCard}>
          <View style={styles.configHead}>
            <KeyRound size={16} color={APP_COLORS.warning} strokeWidth={2.2} />
            <Text style={styles.configTitle}>
              {__DEV__ ? 'App config missing' : 'Something went wrong'}
            </Text>
          </View>
          {__DEV__ ? (
            <Text style={styles.configText}>
              Copy <Text style={styles.code}>.env.example</Text> to{' '}
              <Text style={styles.code}>.env</Text>, fill in the values, then restart with{' '}
              <Text style={styles.code}>npx expo start -c</Text>.
            </Text>
          ) : (
            <Text style={styles.configText}>
              Please update to the latest version of the app.
            </Text>
          )}
        </View>
      </BrandSplash>
    );
  }

  // Keep the navigator mounted (expo-router requires the root layout to render a navigator
  // before any navigation) and cover it with the splash until auth + profile are resolved.
  // The navigator also stays mounted under the maintenance screen, so resuming drops the
  // user back exactly where they were.
  return (
    <View style={styles.fill}>
      {children}
      {access === 'update_required' ? (
        // Outdated build: covers everything, login included (admins are exempt).
        <View style={StyleSheet.absoluteFill}>
          <UpdateRequiredScreen downloadUrl={downloadUrl} message={updateMessage} />
        </View>
      ) : ready && access === 'paused' ? (
        <View style={StyleSheet.absoluteFill}>
          <MaintenanceScreen message={pauseMessage} />
        </View>
      ) : needsConsent && user ? (
        <View style={StyleSheet.absoluteFill}>
          <LegalConsentScreen uid={user.uid} />
        </View>
      ) : null}
      {!ready && access !== 'update_required' ? (
        <View style={StyleSheet.absoluteFill}>
          <BrandSplash />
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={styles.fill}>
        <StatusBar style="light" />
        <AuthGate>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
              contentStyle: { backgroundColor: APP_COLORS.background },
            }}
          >
            <Stack.Screen name="index" options={{ animation: 'fade' }} />
            <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
            <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          </Stack>
        </AuthGate>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: APP_COLORS.background },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.background,
    padding: SPACE.xxl,
  },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: '60%' },
  brand: { alignItems: 'center', gap: SPACE.lg },
  markBorder: { borderRadius: 18, padding: 1 },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 17,
    backgroundColor: APP_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1.2,
    color: APP_COLORS.text,
  },
  spinner: { position: 'absolute', bottom: 72 },
  configCard: {
    marginTop: SPACE.xxl,
    alignSelf: 'stretch',
    padding: SPACE.lg,
    borderRadius: RADIUS.lg,
    backgroundColor: APP_COLORS.warningContainer,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
    gap: SPACE.sm,
  },
  configHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  configTitle: { fontSize: 15, fontWeight: '700', color: APP_COLORS.text },
  configText: { fontSize: 13, lineHeight: 19, color: APP_COLORS.textSecondary },
  code: {
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontSize: 12,
    color: APP_COLORS.warning,
  },
});
