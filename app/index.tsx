import React from 'react';
import { View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { APP_COLORS } from '../src/constants/theme';

export default function IndexScreen() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: APP_COLORS.background,
      }}
    >
      <ActivityIndicator size="large" color={APP_COLORS.primary} />
    </View>
  );
}
