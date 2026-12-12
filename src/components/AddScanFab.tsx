import { router } from 'expo-router';
import React, { useState } from 'react';
import { FAB, Portal } from 'react-native-paper';
import { APP_COLORS } from '../constants/theme';

export function AddScanFab() {
  const [open, setOpen] = useState(false);

  return (
    <Portal.Host>
      <FAB.Group
        open={open}
        visible
        icon={open ? 'close' : 'plus'}
        color="#FFFFFF"
        fabStyle={{ backgroundColor: APP_COLORS.primary }}
        actions={[
          {
            icon: 'camera',
            label: 'Scan bill',
            onPress: () => router.push('/scan'),
          },
          {
            icon: 'pencil-plus',
            label: 'Add expense',
            onPress: () => router.push('/expense/add'),
          },
        ]}
        onStateChange={({ open: nextOpen }) => setOpen(nextOpen)}
      />
    </Portal.Host>
  );
}
