import React from 'react';
import { Appbar } from 'react-native-paper';
import { router } from 'expo-router';

interface ScreenHeaderProps {
  title: string;
  back?: boolean;
  right?: React.ReactNode;
}

export function ScreenHeader({ title, back = true, right }: ScreenHeaderProps) {
  return (
    <Appbar.Header elevated={false}>
      {back ? <Appbar.BackAction onPress={() => router.back()} /> : null}
      <Appbar.Content title={title} />
      {right}
    </Appbar.Header>
  );
}
