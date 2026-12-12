import * as Haptics from 'expo-haptics';
import React from 'react';
import { Check } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORIES, CategoryIcon, CategoryKey } from '../constants/categories';
import { APP_COLORS } from '../constants/theme';
import { PremiumButton } from './ui/PremiumButton';

interface CategoryPickerModalProps {
  visible: boolean;
  onDismiss: () => void;
  selected: CategoryKey[];
  onSelect: (categories: CategoryKey[]) => void;
  multi?: boolean;
  maxSelect?: number;
  title?: string;
}

export function CategoryPickerModal({
  visible,
  onDismiss,
  selected,
  onSelect,
  multi = false,
  maxSelect,
  title = 'Select Category',
}: CategoryPickerModalProps) {
  const handlePress = (key: CategoryKey) => {
    void Haptics.selectionAsync();
    if (!multi) {
      onSelect([key]);
      onDismiss();
      return;
    }

    if (selected.includes(key)) {
      onSelect(selected.filter((k) => k !== key));
    } else {
      if (maxSelect && selected.length >= maxSelect) return;
      onSelect([...selected, key]);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss} accessibilityLabel="Close" />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.grabber} />
        <View style={styles.headerRow}>
          <Text style={styles.title}>{title}</Text>
          {multi && selected.length > 0 ? (
            <Text style={styles.count}>{selected.length} selected</Text>
          ) : null}
        </View>
        <ScrollView contentContainerStyle={styles.wrap} style={styles.scroll}>
          {CATEGORIES.map((cat) => {
            const active = selected.includes(cat.key);
            return (
              <Pressable
                key={cat.key}
                onPress={() => handlePress(cat.key)}
                style={[styles.item, active ? styles.activeItem : null]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View
                  style={[
                    styles.iconDot,
                    { backgroundColor: `${cat.color}1F`, borderColor: `${cat.color}40` },
                  ]}
                >
                  <CategoryIcon category={cat.key} size={15} color={cat.color} />
                </View>
                <Text style={[styles.itemLabel, active ? styles.activeLabel : null]} numberOfLines={1}>
                  {cat.label}
                </Text>
                {active ? <Check size={14} color={APP_COLORS.primaryLight} strokeWidth={2.6} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.actions}>
          {multi && selected.length > 0 ? (
            <PremiumButton
              title="Clear"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => onSelect([])}
            />
          ) : null}
          <PremiumButton
            title={multi ? 'Done' : 'Close'}
            variant="primary"
            style={{ flex: 1 }}
            onPress={onDismiss}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  sheet: {
    backgroundColor: APP_COLORS.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: APP_COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 8,
    maxHeight: '80%',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: APP_COLORS.surfaceHover,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { color: APP_COLORS.text, fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  count: { color: APP_COLORS.primaryLight, fontSize: 12, fontWeight: '600' },
  scroll: { flexGrow: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  item: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: APP_COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: APP_COLORS.border,
  },
  activeItem: { borderColor: APP_COLORS.primary, backgroundColor: APP_COLORS.primaryContainer },
  iconDot: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: APP_COLORS.textSecondary },
  activeLabel: { color: APP_COLORS.text },
  actions: { flexDirection: 'row', gap: 10, paddingTop: 8, paddingBottom: 12 },
});
