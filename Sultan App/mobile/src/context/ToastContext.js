import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, radius, shadow } from '../theme';

const ToastContext = createContext(null);

const TONES = {
  success: { icon: 'checkmark-circle', color: colors.success, bg: colors.successBg, border: '#BFE3CF' },
  error: { icon: 'alert-circle', color: colors.danger, bg: colors.dangerBg, border: '#F2C4BF' },
  info: { icon: 'information-circle', color: colors.info, bg: colors.infoBg, border: '#C4DCEC' },
  gold: { icon: 'sparkles', color: colors.goldDeep, bg: colors.goldPale, border: '#E8D29A' },
};

let toastSeq = 0;

export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (message, tone = 'info', duration = 3200) => {
      if (!message) return;
      const id = ++toastSeq;
      setToasts((list) => [...list.slice(-2), { id, message: String(message), tone }]);
      const timer = setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      show,
      success: (message, duration) => show(message, 'success', duration),
      error: (message, duration) => show(message, 'error', duration ?? 4200),
      info: (message, duration) => show(message, 'info', duration),
      gold: (message, duration) => show(message, 'gold', duration),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={toast}>
      <View style={styles.root}>
        {children}
        {toasts.length > 0 ? (
          <View pointerEvents="box-none" style={[styles.stack, { top: Math.max(insets.top, 10) + 6 }]}>
            {toasts.map((item) => {
              const tone = TONES[item.tone] || TONES.info;
              return (
                <View
                  key={item.id}
                  accessibilityLiveRegion="polite"
                  style={[styles.toast, { backgroundColor: tone.bg, borderColor: tone.border }]}
                >
                  <Ionicons name={tone.icon} size={20} color={tone.color} />
                  <Text style={[styles.text, { color: colors.ink }]} numberOfLines={4}>
                    {item.message}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé dans ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stack: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    gap: 8,
    zIndex: 9999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 560,
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    ...shadow.float,
  },
  text: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13.5,
    lineHeight: 19,
  },
});
