import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_COLORS } from '../../src/constants/theme';
import { signInWithGoogle } from '../../src/services/auth';

export default function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <Surface style={styles.logoCircle} elevation={2}>
          <Icon source="wallet-outline" size={44} color={APP_COLORS.primary} />
        </Surface>
        <Text variant="headlineMedium" style={styles.title}>
          Money Picture
        </Text>
        <Text variant="bodyLarge" style={styles.subtitle}>
          Personal expenses, bill splits, subscriptions, and AI receipt scanning — in one place.
        </Text>
      </View>

      <View style={styles.footer}>
        {error ? (
          <HelperText type="error" visible style={styles.errorText}>
            {error}
          </HelperText>
        ) : null}
        <Button
          mode="contained"
          icon="google"
          loading={loading}
          disabled={loading}
          onPress={handleGoogleLogin}
          contentStyle={styles.btnContent}
        >
          Continue with Google
        </Button>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
    padding: 24,
    justifyContent: 'space-between',
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: APP_COLORS.primaryContainer,
    marginBottom: 20,
  },
  title: {
    fontWeight: '700',
    color: APP_COLORS.text,
    marginBottom: 8,
  },
  subtitle: {
    textAlign: 'center',
    color: APP_COLORS.textMuted,
    maxWidth: 320,
    lineHeight: 22,
  },
  footer: {
    paddingBottom: 16,
  },
  btnContent: {
    height: 48,
  },
  errorText: {
    textAlign: 'center',
    marginBottom: 8,
  },
});
