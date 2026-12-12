import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Chip, Dialog, Portal } from 'react-native-paper';
import { CATEGORIES, CategoryKey } from '../constants/categories';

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
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView contentContainerStyle={styles.wrap}>
            {CATEGORIES.map((cat) => {
              const active = selected.includes(cat.key);
              return (
                <Chip
                  key={cat.key}
                  selected={active}
                  showSelectedOverlay
                  icon={cat.icon}
                  onPress={() => handlePress(cat.key)}
                  style={styles.chip}
                >
                  {cat.label}
                </Chip>
              );
            })}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {multi && selected.length > 0 && (
            <Button onPress={() => onSelect([])}>Clear</Button>
          )}
          <Button onPress={onDismiss}>{multi ? 'Done' : 'Close'}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrollArea: {
    maxHeight: 360,
    paddingHorizontal: 16,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 12,
  },
  chip: {
    marginBottom: 4,
  },
});
