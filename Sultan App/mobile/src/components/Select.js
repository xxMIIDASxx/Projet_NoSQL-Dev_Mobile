import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import SheetModal from './SheetModal';
import { colors, radius } from '../theme';

/**
 * Sélecteur (liste déroulante mobile) basé sur une feuille modale.
 * options : [{ value, label, sublabel?, icon? }]
 */
export function Select({
  label,
  value,
  options = [],
  onChange,
  placeholder = 'Sélectionner…',
  error,
  hint,
  disabled = false,
  sheetTitle,
  allowClear = false,
  clearLabel = 'Aucun',
  style,
  icon,
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => options.find((o) => o.value === value) || null, [options, value]);

  const pick = (next) => {
    setOpen(false);
    onChange?.(next);
  };

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <Txt variant="label" style={styles.label}>
          {label}
        </Txt>
      ) : null}
      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label || sheetTitle || 'Sélection'} : ${selected?.label || placeholder}`}
        style={({ pressed }) => [
          styles.field,
          error && styles.fieldError,
          disabled && { opacity: 0.55 },
          pressed && !disabled && { borderColor: colors.gold },
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.muted} /> : null}
        <View style={{ flex: 1 }}>
          <Txt variant="bodyMedium" color={selected ? colors.ink : colors.muted} numberOfLines={1}>
            {selected ? selected.label : placeholder}
          </Txt>
          {selected?.sublabel ? (
            <Txt variant="small" color={colors.muted} numberOfLines={1}>
              {selected.sublabel}
            </Txt>
          ) : null}
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      {error ? (
        <Txt variant="small" color={colors.danger} style={{ marginTop: 5 }}>
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="small" color={colors.muted} style={{ marginTop: 5 }}>
          {hint}
        </Txt>
      ) : null}

      <SheetModal visible={open} title={sheetTitle || label || 'Choisir'} onClose={() => setOpen(false)}>
        <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
          {allowClear ? (
            <OptionRow
              label={clearLabel}
              selected={value === null || value === undefined || value === ''}
              onPress={() => pick(null)}
            />
          ) : null}
          {options.map((option) => (
            <OptionRow
              key={String(option.value)}
              label={option.label}
              sublabel={option.sublabel}
              icon={option.icon}
              selected={option.value === value}
              onPress={() => pick(option.value)}
            />
          ))}
          {options.length === 0 ? (
            <Txt variant="small" color={colors.muted} style={{ paddingVertical: 18, textAlign: 'center' }}>
              Aucune option disponible.
            </Txt>
          ) : null}
        </ScrollView>
      </SheetModal>
    </View>
  );
}

function OptionRow({ label, sublabel, icon, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && { opacity: 0.75 }]}
    >
      {icon ? (
        <View style={[styles.optionIcon, selected && { backgroundColor: colors.goldPale }]}>
          <Ionicons name={icon} size={17} color={selected ? colors.burgundy : colors.inkSoft} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt variant="bodyMedium" color={selected ? colors.burgundy : colors.ink}>
          {label}
        </Txt>
        {sublabel ? (
          <Txt variant="small" color={colors.muted}>
            {sublabel}
          </Txt>
        ) : null}
      </View>
      {selected ? <Ionicons name="checkmark-circle" size={21} color={colors.burgundy} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch' },
  label: { marginBottom: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: colors.paper,
    borderWidth: 1.2,
    borderColor: colors.line,
    borderRadius: radius.md,
  },
  fieldError: { borderColor: colors.danger },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    marginBottom: 2,
  },
  optionSelected: { backgroundColor: colors.cream },
  optionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.creamDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default Select;
