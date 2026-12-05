// The nights of one lunar month around the Moon, clockwise from the top. Nights you came are small
// prints (ringed when he was caught, with a dot when you wrote a line); missed nights are faint dots;
// coming nights are open rings, quarter glyphs, or a star for a rare night. The centre holds children.
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Look } from '../nights/look';
import type { Night } from '../nights/NightsProvider';
import { MoonStamp } from '../moon/MoonStamp';
import type { Quarter } from '../sky/month';
import { shortDay } from '../sky/when';
import { colors, fonts } from '../theme';
import { Glyph } from './NightDial';

export const STAR = '✦';

type Props = {
  size: number;
  nights: string[];
  tonight: string;
  kept: Record<string, Night>;
  looks: Record<string, Look>;
  quarters: Record<string, { kind: Quarter }>;
  rare: Record<string, string[]>;
  selected: string;
  onSelect: (night: string) => void;
  children?: ReactNode;
};

const STAMP = 30;
const TARGET = 36; // touch size of a night; neighbours are 31 pt apart, so the ring is also walked from the card

export function MonthRing({ size, nights, tonight, kept, looks, quarters, rare, selected, onSelect, children }: Props) {
  const radius = size / 2 - TARGET / 2 - 2;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.centre, { width: size, height: size }]}>{children}</View>
      {nights.map((night, i) => {
        const angle = -Math.PI / 2 + (2 * Math.PI * i) / nights.length;
        return (
          <NightMark
            key={night}
            night={night}
            x={size / 2 + Math.cos(angle) * radius - TARGET / 2}
            y={size / 2 + Math.sin(angle) * radius - TARGET / 2}
            past={night < tonight}
            isTonight={night === tonight}
            kept={kept[night]}
            look={looks[night]}
            quarter={quarters[night]?.kind}
            rare={rare[night]}
            selected={night === selected}
            onSelect={onSelect}
          />
        );
      })}
    </View>
  );
}

type MarkProps = {
  night: string;
  x: number;
  y: number;
  past: boolean;
  isTonight: boolean;
  kept?: Night;
  look?: Look;
  quarter?: Quarter;
  rare?: string[];
  selected: boolean;
  onSelect: (night: string) => void;
};

const NightMark = memo(function NightMark({ night, x, y, past, isTonight, kept, look, quarter, rare, selected, onSelect }: MarkProps) {
  const visited = kept !== undefined;
  const label = [
    isTonight ? 'Tonight' : shortDay(night),
    visited ? (kept.caught_at ? 'caught' : 'visited') : past ? 'missed' : 'to come',
    kept?.line ? 'with a line' : '',
    quarter ? `${quarter === 'new' ? 'new moon' : quarter === 'full' ? 'full moon' : `${quarter} quarter`}` : '',
    ...(rare ?? []),
  ].filter(Boolean).join(', ');

  let mark: ReactNode;
  if (visited && look) {
    mark = (
      <View style={[styles.print, kept.caught_at && styles.caught, isTonight && styles.tonight]}>
        <MoonStamp sun={look.sun} turn={look.turn} size={STAMP} />
      </View>
    );
  } else if (past) {
    mark = <View style={styles.missed} />;
  } else if (rare?.length) {
    mark = <Text style={styles.star}>{STAR}</Text>;
  } else if (quarter) {
    mark = <Glyph kind={quarter} size={14} />;
  } else {
    mark = <View style={[styles.coming, isTonight && styles.tonightOpen]} />;
  }

  return (
    <Pressable
      style={[styles.target, { left: x, top: y }]}
      onPress={() => onSelect(night)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      {selected && <View style={styles.selected} />}
      {mark}
      {kept?.line ? <View style={styles.wrote} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  centre: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  target: { position: 'absolute', width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' },
  selected: { position: 'absolute', width: TARGET, height: TARGET, borderRadius: TARGET / 2, backgroundColor: colors.band },
  print: { width: STAMP + 4, height: STAMP + 4, borderRadius: (STAMP + 4) / 2, alignItems: 'center', justifyContent: 'center' },
  caught: { borderWidth: 1.5, borderColor: colors.ink },
  tonight: { borderWidth: 3, borderColor: colors.ink, width: STAMP + 6, height: STAMP + 6, borderRadius: (STAMP + 6) / 2 },
  tonightOpen: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
  missed: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.line },
  coming: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.dim },
  star: { color: colors.ink, fontFamily: fonts.body, fontSize: 18, lineHeight: 20 },
  wrote: { position: 'absolute', right: 0, top: 2, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink },
});
