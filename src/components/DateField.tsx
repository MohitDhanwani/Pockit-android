import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseISO } from 'date-fns';
import { Calendar } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { APP_COLORS } from '../constants/theme';
import { formatDisplayDate, toISODate } from '../lib/dates';

interface DateFieldProps {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  /** Small note under the field, e.g. which month the expense counts in. */
  hint?: string | null;
}

export function DateField({ label, value, onChange, hint }: DateFieldProps) {
  const [showPicker, setShowPicker] = useState(false);

  // parseISO('') / malformed strings return an Invalid Date instead of throwing.
  const parsed = value ? parseISO(value) : null;
  const isValid = !!parsed && !Number.isNaN(parsed.getTime());
  const dateValue = isValid ? parsed : new Date();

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
      <Text style={styles.label}>{label}</Text>
      <Pressable onPress={() => setShowPicker(true)} style={styles.box}>
        <Calendar size={16} color={APP_COLORS.textMuted} strokeWidth={2} />
        <Text style={styles.valueText}>
          {isValid ? (
            <>
              {formatDisplayDate(value)} <Text style={styles.iso}>· {value}</Text>
            </>
          ) : (
            <Text style={styles.iso}>Pick a date</Text>
          )}
        </Text>
      </Pressable>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {showPicker && (
        <DateTimePicker
          value={dateValue}
          mode="date"
          display="default"
          themeVariant="dark"
          onChange={handleChange}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    color: APP_COLORS.warning,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: APP_COLORS.textSecondary,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
  },
  valueText: {
    fontSize: 15,
    color: APP_COLORS.text,
    fontWeight: '500',
  },
  iso: {
    color: APP_COLORS.textMuted,
    fontSize: 13,
  },
});
