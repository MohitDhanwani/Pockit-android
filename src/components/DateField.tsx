import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseISO } from 'date-fns';
import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { APP_COLORS } from '../constants/theme';
import { formatDisplayDate, toISODate } from '../lib/dates';

interface DateFieldProps {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
}

export function DateField({ label, value, onChange }: DateFieldProps) {
  const [showPicker, setShowPicker] = useState(false);

  const dateValue = (() => {
    try {
      return parseISO(value);
    } catch {
      return new Date();
    }
  })();

  const handleChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setShowPicker(false);
    }
    if (selected) {
      onChange(toISODate(selected));
    }
  };

  return (
    <View style={styles.container}>
      <Text variant="labelMedium" style={styles.label}>
        {label}
      </Text>
      <Button
        mode="outlined"
        icon="calendar"
        onPress={() => setShowPicker(true)}
        contentStyle={styles.buttonContent}
        style={styles.button}
      >
        {formatDisplayDate(value)} ({value})
      </Button>
      {showPicker && (
        <DateTimePicker
          value={dateValue}
          mode="date"
          display="default"
          onChange={handleChange}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    color: APP_COLORS.textMuted,
    marginBottom: 4,
  },
  button: {
    borderColor: APP_COLORS.border,
  },
  buttonContent: {
    justifyContent: 'flex-start',
  },
});
