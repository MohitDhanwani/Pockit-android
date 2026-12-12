import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { onAuthStateChanged } from 'firebase/auth';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, PaperProvider, Text } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { APP_COLORS, appTheme } from '../src/constants/theme';
import { configureGoogleSignIn, ensureUserSetupAndClaimInvites } from '../src/services/auth';
import { auth, isFirebaseConfigured } from '../src/services/firebase';
import { startUserListeners, stopAllListeners } from '../src/services/listeners';
import { resetAllStores } from '../src/stores';
import { useAuthStore } from '../src/stores/authStore';
import { useProfileStore } from '../src/stores/profileStore';

function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const profile = useProfileStore((s) => s.profile);
  const profileLoading = useProfileStore((s) => s.loading);

  useEffect(() => {
    configureGoogleSignIn();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        useAuthStore.getState().setUser(firebaseUser);
        try {
          await ensureUserSetupAndClaimInvites(firebaseUser);
        } catch (err) {
          console.warn('ensureUserSetupAndClaimInvites error:', err);
        }
        startUserListeners(firebaseUser.uid);
        useAuthStore.getState().setInitialized(true);
      } else {
        stopAllListeners();
        resetAllStores();
      }
    });
    return () => {
      unsub();
      stopAllListeners();
    };
  }, []);

  useEffect(() => {
    if (!initialized) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboardingGroup = segments[0] === '(onboarding)';

    if (!user) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (profileLoading) return;

    if (!profile?.onboardingCompleted) {
      if (!inOnboardingGroup) {
        router.replace('/(onboarding)');
      }
      return;
    }

    if (inAuthGroup || inOnboardingGroup || !segments[0]) {
      router.replace('/(tabs)');
    }
  }, [initialized, user, profileLoading, profile?.onboardingCompleted, segments, router]);

  if (!isFirebaseConfigured) {
    return (
      <View style={styles.center}>
        <Text variant="titleMedium" style={styles.warnTitle}>
          Firebase config missing
        </Text>
        <Text variant="bodyMedium" style={styles.warnText}>
          Copy .env.example to .env and fill in your EXPO_PUBLIC_FIREBASE_* values, then restart with
          npx expo start -c.
        </Text>
      </View>
    );
  }

  if (!initialized || (user && profileLoading)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={APP_COLORS.primary} />
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PaperProvider theme={appTheme}>
        <StatusBar style="dark" />
        <AuthGate>
          <Stack screenOptions={{ headerShown: false }} />
        </AuthGate>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.background,
    padding: 24,
  },
  warnTitle: {
    fontWeight: '700',
    marginBottom: 8,
    color: APP_COLORS.text,
  },
  warnText: {
    textAlign: 'center',
    color: APP_COLORS.textMuted,
  },
});
