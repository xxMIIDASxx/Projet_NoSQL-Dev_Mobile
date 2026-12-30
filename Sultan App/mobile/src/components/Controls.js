import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { colors, radius, shadow } from '../theme';

/** Rangée de puces filtres défilante horizontalement. */
export function ChipsRow({ options = [], value, onChange, style, contentStyle, showCount = true }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ flexGrow: 0 }, style]}
      contentContainerStyle={[styles.chipsRow, contentStyle]}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange?.(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.8 }]}
          >
            {option.icon ? (
              <Ionicons name={option.icon} size={14} color={active ? colors.goldLight : colors.inkSoft} />
            ) : null}
            <Txt variant="smallMedium" color={active ? colors.cream : colors.inkSoft} style={{ fontFamily: 'DMSans_600SemiBold' }}>
              {option.label}
            </Txt>
            {showCount && option.count !== undefined && option.count !== null ? (
              <View style={[styles.chipCount, active && { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 10.5, color: active ? colors.goldLight : colors.muted }}>
                  {option.count}
                </Txt>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Onglets segmentés (filtres de statut, sections d'un écran). */
export function SegmentedTabs({ tabs = [], value, onChange, style }) {
  return (
    <View style={[styles.segment, style]}>
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={String(tab.key)}
            onPress={() => onChange?.(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.segmentItem, active && styles.segmentItemActive, pressed && { opacity: 0.8 }]}
          >
            <Txt
              numberOfLines={1}
              style={{
                fontFamily: active ? 'DMSans_700Bold' : 'DMSans_500Medium',
                fontSize: 12.5,
                color: active ? colors.burgundy : colors.inkSoft,
              }}
            >
              {tab.label}
            </Txt>
            {tab.count !== undefined ? (
              <View style={[styles.segmentCount, active && { backgroundColor: colors.goldPale }]}>
                <Txt style={{ fontFamily: 'DMSans_700Bold', fontSize: 10, color: active ? colors.burgundy : colors.muted }}>
                  {tab.count}
                </Txt>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Puce de sélection multiple (secteurs, modes de paiement, filtres). */
export function ToggleChip({ label, sublabel, selected, onPress, icon, disabled = false, badge, style }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: Boolean(selected), disabled }}
      style={({ pressed }) => [
        styles.toggle,
        selected && styles.toggleSelected,
        disabled && styles.toggleDisabled,
        pressed && !disabled && { opacity: 0.8 },
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={15} color={disabled ? colors.muted : selected ? colors.burgundy : colors.inkSoft} />
      ) : null}
      <View style={{ flexShrink: 1, flex: 1 }}>
        <Txt
          variant="smallMedium"
          color={disabled ? colors.muted : selected ? colors.burgundy : colors.ink}
          style={{ fontFamily: 'DMSans_600SemiBold' }}
        >
          {label}
        </Txt>
        {sublabel ? (
          <Txt variant="small" color={colors.muted} style={{ fontSize: 11 }}>
            {sublabel}
          </Txt>
        ) : null}
      </View>
      {badge ? (
        <View style={styles.toggleBadge}>
          <Txt variant="caption" color={colors.burgundy} style={{ fontSize: 9.5, fontFamily: 'DMSans_700Bold', letterSpacing: 0.3 }}>
            {badge}
          </Txt>
        </View>
      ) : (
        <Ionicons
          name={selected ? 'checkmark-circle' : disabled ? 'lock-closed-outline' : 'ellipse-outline'}
          size={17}
          color={disabled ? colors.muted : selected ? colors.burgundy : colors.line}
        />
      )}
    </Pressable>
  );
}

/** Ligne interrupteur (actif/inactif, filtres). */
export function SwitchRow({ label, description, value, onValueChange, disabled = false, style }) {
  return (
    <View style={[styles.switchRow, style]}>
      <View style={{ flex: 1 }}>
        <Txt variant="bodyMedium" style={{ fontFamily: 'DMSans_600SemiBold' }}>
          {label}
        </Txt>
        {description ? (
          <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
            {description}
          </Txt>
        ) : null}
      </View>
      <Switch
        value={Boolean(value)}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.sand, true: colors.burgundy }}
        thumbColor={colors.cream}
        ios_backgroundColor={colors.sand}
      />
    </View>
  );
}

/** Notation par étoiles (lecture ou saisie). */
export function StarRating({ value = 0, onChange, size = 16, color = colors.gold, count = 5, style }) {
  const rounded = Math.round(Number(value) || 0);
  return (
    <View style={[styles.stars, style]}>
      {Array.from({ length: count }, (_, i) => {
        const index = i + 1;
        const icon = index <= rounded ? 'star' : index - 0.5 <= Number(value) ? 'star-half' : 'star-outline';
        if (!onChange) {
          return <Ionicons key={index} name={icon} size={size} color={color} />;
        }
        return (
          <Pressable key={index} onPress={() => onChange(index)} hitSlop={6} accessibilityLabel={`${index} étoile(s)`}>
            <Ionicons name={icon} size={size} color={color} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chipsRow: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  chipCount: {
    minWidth: 20,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: colors.creamDark,
    alignItems: 'center',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.creamDark,
    borderRadius: radius.md,
    padding: 4,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: radius.sm + 2,
  },
  segmentItemActive: { backgroundColor: colors.paper, ...shadow.soft },
  segmentCount: {
    minWidth: 18,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: colors.sand,
    alignItems: 'center',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: radius.md,
    backgroundColor: colors.paper,
    borderWidth: 1.2,
    borderColor: colors.line,
    flexGrow: 1,
  },
  toggleSelected: { backgroundColor: colors.goldPale, borderColor: colors.gold },
  toggleDisabled: { backgroundColor: colors.cream, borderColor: colors.line, opacity: 0.72 },
  toggleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.creamDark,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
