import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import { colors, fonts, radius } from '../theme';

/** Champ de saisie premium avec libellé, icône, aide et message d'erreur. */
export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  icon,
  right,
  error,
  hint,
  multiline = false,
  editable = true,
  keyboardType,
  autoCapitalize = 'none',
  autoCorrect = false,
  maxLength,
  style,
  inputStyle,
  onFocus,
  onBlur,
  containerStyle,
  ...rest
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <Txt variant="label" style={styles.label}>
          {label}
        </Txt>
      ) : null}
      <View
        style={[
          styles.field,
          multiline && styles.fieldMultiline,
          focused && styles.fieldFocused,
          error && styles.fieldError,
          !editable && styles.fieldDisabled,
          containerStyle,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? colors.goldDeep : colors.muted}
            style={{ marginTop: multiline ? 3 : 0 }}
          />
        ) : null}
        <TextInput
          value={value === null || value === undefined ? '' : String(value)}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          secureTextEntry={hidden}
          multiline={multiline}
          editable={editable}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          maxLength={maxLength}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.inputMultiline, inputStyle]}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Afficher le mot de passe' : 'Masquer le mot de passe'}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.muted} />
          </Pressable>
        ) : (
          right || null
        )}
      </View>
      {error ? (
        <View style={styles.hintRow}>
          <Ionicons name="alert-circle" size={13} color={colors.danger} />
          <Txt variant="small" color={colors.danger} style={styles.hintText}>
            {Array.isArray(error) ? error.join(' · ') : error}
          </Txt>
        </View>
      ) : hint ? (
        <Txt variant="small" color={colors.muted} style={styles.hintOnly}>
          {hint}
        </Txt>
      ) : null}
    </View>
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
    backgroundColor: colors.paper,
    borderWidth: 1.2,
    borderColor: colors.line,
    borderRadius: radius.md,
  },
  fieldMultiline: {
    alignItems: 'flex-start',
    paddingVertical: 11,
    minHeight: 96,
  },
  fieldFocused: {
    borderColor: colors.gold,
    backgroundColor: colors.white,
  },
  fieldError: { borderColor: colors.danger },
  fieldDisabled: { backgroundColor: colors.creamDark, opacity: 0.75 },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14.5,
    color: colors.ink,
    paddingVertical: 11,
    ...(typeof document !== 'undefined' ? { outlineStyle: 'none' } : null),
  },
  inputMultiline: {
    minHeight: 74,
    textAlignVertical: 'top',
    paddingVertical: 0,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    marginTop: 5,
  },
  hintText: { flex: 1, color: colors.danger },
  hintOnly: { marginTop: 5, color: colors.muted },
});

export default Input;
