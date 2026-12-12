import { File } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Icon, Text } from 'react-native-paper';
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { APP_COLORS } from '../../src/constants/theme';
import { GeminiScanError, scanReceipt } from '../../src/services/gemini';
import { useProfileStore } from '../../src/stores/profileStore';
import { useScanStore } from '../../src/stores/scanStore';

export default function ScanBillScreen() {
  const profile = useProfileStore((s) => s.profile);
  const currency = profile?.currency ?? 'INR';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processImage = async (sourceUri: string) => {
    setLoading(true);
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

      const file = new File(tempUri);
      const base64 = await file.base64();

      // Delete temp files immediately after reading base64
      try {
        file.delete();
      } catch {
        // ignore cleanup errors
      }
      try {
        if (sourceUri !== tempUri) {
          new File(sourceUri).delete();
        }
      } catch {
        // ignore cleanup errors
      }

      const draft = await scanReceipt(base64, 'image/jpeg', currency);
      useScanStore.getState().setDraft(draft);
      router.replace('/scan/review');
    } catch (err) {
      if (tempUri) {
        try {
          new File(tempUri).delete();
        } catch {
          // ignore
        }
      }
      if (err instanceof GeminiScanError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to scan bill.');
      }
    } finally {
      setLoading(false);
    }
  };

  const pickFromCamera = async () => {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('Camera permission is required to take a photo of your bill.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      await processImage(result.assets[0].uri);
    }
  };

  const pickFromGallery = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required to pick a bill image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      await processImage(result.assets[0].uri);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Scan Bill" />
      <View style={styles.content}>
        {loading ? (
          <Card style={styles.card}>
            <Card.Content style={styles.centerBox}>
              <ActivityIndicator size="large" color={APP_COLORS.primary} />
              <Text variant="titleMedium" style={styles.bold}>
                Reading your bill
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Extracting merchant, items, taxes, and total...
              </Text>
            </Card.Content>
          </Card>
        ) : (
          <Card style={styles.card}>
            <Card.Content style={styles.centerBox}>
              <Icon source="receipt-text-check-outline" size={56} color={APP_COLORS.primary} />
              <Text variant="titleMedium" style={styles.bold}>
                Scan a bill or receipt
              </Text>
              <Text variant="bodyMedium" style={styles.mutedCenter}>
                Images are compressed, sent to Gemini, and immediately discarded. Nothing is
                uploaded to storage.
              </Text>

              <View style={styles.btnGroup}>
                <Button mode="contained" icon="camera" onPress={pickFromCamera}>
                  Take Photo
                </Button>
                <Button mode="outlined" icon="image" onPress={pickFromGallery}>
                  Choose from Gallery
                </Button>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Text variant="bodyMedium" style={{ color: APP_COLORS.danger, textAlign: 'center' }}>
                    {error}
                  </Text>
                  <Button
                    mode="text"
                    onPress={() => router.replace('/expense/add')}
                  >
                    Enter manually
                  </Button>
                </View>
              ) : null}
            </Card.Content>
          </Card>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: APP_COLORS.background,
  },
  content: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: APP_COLORS.surface,
  },
  centerBox: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
  },
  bold: {
    fontWeight: '700',
    color: APP_COLORS.text,
  },
  muted: {
    color: APP_COLORS.textMuted,
  },
  mutedCenter: {
    color: APP_COLORS.textMuted,
    textAlign: 'center',
  },
  btnGroup: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  errorBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: APP_COLORS.dangerContainer,
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
});
