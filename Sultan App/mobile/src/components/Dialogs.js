import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Txt from './Txt';
import Button from './Button';
import { colors, radius, shadow } from '../theme';

/**
 * Boîte de confirmation multiplateforme (web, Android, iOS).
 * Remplace Alert.alert, non fiable sur le web.
 */
export function ConfirmModal({
  visible,
  title = 'Confirmer',
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  tone = 'primary',
  icon,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const toneMap = {
    primary: { bg: colors.burgundy, fg: colors.goldLight, icon: 'help-circle-outline' },
    danger: { bg: colors.dangerBg, fg: colors.danger, icon: 'alert-circle-outline' },
    success: { bg: colors.successBg, fg: colors.success, icon: 'checkmark-circle-outline' },
  };
  const t = toneMap[tone] || toneMap.primary;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={loading ? undefined : onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={loading ? undefined : onCancel} accessibilityLabel="Fermer" />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={[styles.iconWrap, { backgroundColor: t.bg }]}>
            <Ionicons name={icon || t.icon} size={26} color={t.fg} />
          </View>
          <Txt variant="h3" align="center" style={{ marginTop: 12 }}>
            {title}
          </Txt>
          {message ? (
            <Txt variant="small" color={colors.inkSoft} align="center" style={{ marginTop: 7, lineHeight: 19 }}>
              {message}
            </Txt>
          ) : null}
          <View style={styles.actions}>
            <Button
              title={cancelLabel}
              variant="soft"
              size="md"
              onPress={onCancel}
              disabled={loading}
              style={{ flex: 1 }}
            />
            <Button
              title={confirmLabel}
              variant={tone === 'danger' ? 'danger' : 'primary'}
              size="md"
              loading={loading}
              onPress={onConfirm}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 22,
    alignItems: 'center',
    ...shadow.float,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18, alignSelf: 'stretch' },
});

export default ConfirmModal;
