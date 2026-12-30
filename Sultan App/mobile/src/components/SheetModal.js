import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Txt from './Txt';
import { IconButton } from './Button';
import { colors, radius, shadow } from '../theme';

/** Feuille modale depuis le bas (sélecteurs, formulaires rapides, filtres). */
export function SheetModal({ visible, title, subtitle, onClose, children, footer, maxHeight = '88%' }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer la feuille" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.avoider}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 14) + 8, maxHeight }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{title}</Txt>
                {subtitle ? (
                  <Txt variant="small" color={colors.muted} style={{ marginTop: 2 }}>
                    {subtitle}
                  </Txt>
                ) : null}
              </View>
              <IconButton icon="close" onPress={onClose} variant="soft" size={34} iconSize={17} />
            </View>
            <View style={{ flexShrink: 1 }}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end', alignItems: 'center' },
  avoider: { width: '100%', maxWidth: 700, alignItems: 'center' },
  sheet: {
    width: '100%',
    backgroundColor: colors.paper,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    ...shadow.float,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.sand,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  footer: { paddingTop: 12, marginTop: 4 },
});

export default SheetModal;
