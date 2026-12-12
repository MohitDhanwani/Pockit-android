import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { APP_COLORS } from '../../constants/theme';

interface PremiumInputProps extends TextInputProps {
  label?: string;
  helper?: string;
  errorText?: string;
  containerStyle?: StyleProp<ViewStyle>;
  left?: React.ReactNode;
}

export function PremiumInput({
  label,
  helper,
  errorText,
  containerStyle,
  left,
  style,
  ...props
}: PremiumInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputBox,
          focused && styles.focused,
          errorText ? styles.errorBorder : null,
        ]}
      >
        {left ? <View style={styles.leftSlot}>{left}</View> : null}
        <TextInput
          placeholderTextColor={APP_COLORS.textMuted}
          selectionColor={APP_COLORS.primary}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, props.multiline ? styles.multiline : null, style]}
          {...props}
        />
      </View>
      {errorText ? (
        <Text style={styles.errorText}>{errorText}</Text>
      ) : helper ? (
        <Text style={styles.helperText}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: APP_COLORS.textSecondary,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  focused: {
    borderColor: APP_COLORS.primary,
  },
  errorBorder: {
    borderColor: APP_COLORS.danger,
  },
  leftSlot: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: APP_COLORS.text,
    fontSize: 15,
    paddingVertical: 10,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 12,
    color: APP_COLORS.textMuted,
  },
  errorText: {
    fontSize: 12,
    color: APP_COLORS.danger,
  },
});
