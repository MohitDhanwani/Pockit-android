import React from 'react';
import { StyleSheet, View } from 'react-native';
import { APP_COLORS } from '../src/constants/theme';

/**
 * Entry route. The AuthGate in _layout covers this with the branded splash and then
 * redirects to auth / onboarding / tabs — this view only guarantees a dark backdrop
 * (no white flash) for the frame before the redirect lands.
 */
export default function IndexScreen() {
  return <View style={styles.screen} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: APP_COLORS.background },
});
