import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Txt from './Txt';
import { colors } from '../theme';
import { formatMoneyCompact, formatNumber } from '../lib/format';

/** Graphique à barres horizontales (sans dépendance native de charting). */
export function HorizontalBars({ data = [], formatValue = formatMoneyCompact, color = colors.burgundy, gradient, style, emptyLabel = 'Aucune donnée disponible.' }) {
  const rows = data.filter((d) => Number(d.value) > 0);
  const max = Math.max(...rows.map((d) => Number(d.value) || 0), 1);
  if (!rows.length) {
    return (
      <Txt variant="small" color={colors.muted} style={[{ paddingVertical: 10 }, style]}>
        {emptyLabel}
      </Txt>
    );
  }
  return (
    <View style={style}>
      {rows.map((row, index) => {
        const pct = Math.max(2, Math.round(((Number(row.value) || 0) / max) * 100));
        return (
          <View key={`${row.label}-${index}`} style={[styles.row, index === rows.length - 1 && { marginBottom: 0 }]}>
            <View style={styles.head}>
              <Txt variant="smallMedium" color={colors.ink} numberOfLines={1} style={{ flex: 1, fontFamily: 'DMSans_600SemiBold' }}>
                {row.label}
              </Txt>
              <Txt variant="smallMedium" color={colors.burgundy} style={{ fontFamily: 'DMSans_700Bold' }}>
                {formatValue(row.value)}
              </Txt>
            </View>
            <View style={styles.track}>
              <View style={{ width: `${pct}%`, height: '100%', borderRadius: 5, overflow: 'hidden' }}>
                {gradient ? (
                  <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
                ) : (
                  <View style={{ flex: 1, backgroundColor: color, opacity: 1 - index * 0.07 }} />
                )}
              </View>
            </View>
            {row.sublabel ? (
              <Txt variant="small" color={colors.muted} style={{ fontSize: 11, marginTop: 3 }}>
                {row.sublabel}
              </Txt>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Mini histogramme vertical (évolution mensuelle). */
export function VerticalBars({ data = [], formatValue = formatMoneyCompact, style }) {
  const rows = data.length ? data : [];
  const max = Math.max(...rows.map((r) => Number(r.value) || 0), 1);
  return (
    <View style={[styles.vWrap, style]}>
      {rows.map((row, index) => {
        const h = Math.max(4, Math.round(((Number(row.value) || 0) / max) * 96));
        return (
          <View key={`${row.label}-${index}`} style={styles.vCol}>
            <Txt style={{ fontFamily: 'DMSans_600SemiBold', fontSize: 10, color: colors.inkSoft }} numberOfLines={1}>
              {Number(row.value) > 0 ? formatValue(row.value) : '—'}
            </Txt>
            <View style={styles.vTrack}>
              <LinearGradient
                colors={index === rows.length - 1 ? ['#8A1826', '#690811'] : ['#E2BF68', '#C8A038']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={{ width: '100%', height: h, borderRadius: 7 }}
              />
            </View>
            <Txt style={{ fontFamily: 'DMSans_500Medium', fontSize: 10.5, color: colors.muted }} numberOfLines={1}>
              {row.label}
            </Txt>
          </View>
        );
      })}
    </View>
  );
}

export function formatCount(value) {
  return formatNumber(value, 0);
}

const styles = StyleSheet.create({
  row: { marginBottom: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 },
  track: { height: 9, borderRadius: 5, backgroundColor: colors.creamDark, overflow: 'hidden' },
  vWrap: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 },
  vCol: { flex: 1, alignItems: 'center', gap: 4 },
  vTrack: { height: 100, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
});

export default HorizontalBars;
