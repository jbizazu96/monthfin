import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect as SvgRect } from 'react-native-svg';

import { AppText, Button } from '@/components';
import { useT } from '@/lib/i18n';
import { colors, radius, space } from '@/theme';

import { appleBarSpot, cardSide, inAppleBar, spotlight, type Rect, type TourStep } from './logic';
import { measureTourTarget } from './store';

/** Corner radius of the lit-up hole. */
const HOLE_RADIUS = 18;

/** A rounded rectangle as a path, drawn the other way round so it cuts a hole in the dim. */
function holePath({ x, y, width: w, height: h }: Rect, radius: number): string {
  const r = Math.min(radius, w / 2, h / 2);
  return [
    `M${x + r},${y}`,
    `A${r},${r} 0 0 0 ${x},${y + r}`,
    `L${x},${y + h - r}`,
    `A${r},${r} 0 0 0 ${x + r},${y + h}`,
    `L${x + w - r},${y + h}`,
    `A${r},${r} 0 0 0 ${x + w},${y + h - r}`,
    `L${x + w},${y + r}`,
    `A${r},${r} 0 0 0 ${x + w - r},${y}`,
    'Z',
  ].join(' ');
}

/** How long the arrow to a tab or the + is. */
const ARROW_LENGTH = 48;

/** A down arrow from (x, top) to the tip ARROW_LENGTH below. */
function arrowPath(x: number, top: number): string {
  const tip = top + ARROW_LENGTH;
  return `M${x},${top} L${x},${tip} M${x - 12},${tip - 13} L${x},${tip} L${x + 12},${tip - 13}`;
}

/**
 * The first-open tour over everything (Josue's request): the screen dims, one place lights up
 * with a harvest ring, and a card says what it is, with Next and Skip. The welcome and the
 * last step have their own buttons. Places that aren't on screen are skipped.
 */
export function TourOverlay({
  steps,
  onFinish,
  onLogFirst,
}: {
  steps: TourStep[];
  /** Skipped or done (`skipped` is true when they left before the end). */
  onFinish: (skipped: boolean) => void;
  /** The last step's "Log your first expense". */
  onLogFirst: () => void;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [index, setIndex] = useState(0);
  // Kept in a ref so a new function from the parent doesn't measure again.
  const finishRef = useRef(onFinish);
  useEffect(() => {
    finishRef.current = onFinish;
  });
  // A measured place, kept with the step it belongs to.
  const [measured, setMeasured] = useState<{ index: number; rect: Rect } | null>(null);
  const step = steps[index];
  const last = index === steps.length - 1;
  const target = step?.target ?? null;
  const estimated = Platform.OS === 'ios' && inAppleBar(target);

  // The place for this step: undefined while measuring, null for none (the welcome).
  let spot: Rect | null | undefined;
  if (target === null) spot = null;
  else if (!size) spot = undefined;
  else if (estimated && inAppleBar(target)) {
    // Apple's tab bar can't be measured: its items sit at known places.
    // The phone's own bottom edge: inside a tab page the insets also hold Apple's tab bar.
    const bottomInset = initialWindowMetrics?.insets.bottom ?? insets.bottom;
    spot = appleBarSpot(target, { ...size, bottomInset });
  } else spot = measured?.index === index ? measured.rect : undefined;
  // Places on Home and the + light up (a circle for the round +); the tabs get an arrow.
  const arrow = inAppleBar(target) && spot ? spot : null;
  const hole = arrow ? null : spot && size ? spotlight(spot, size) : spot;
  const holeRadius = target === 'add' && hole ? hole.width / 2 : HOLE_RADIUS;
  const arrowTop = arrow ? arrow.y - ARROW_LENGTH - space.xs : 0;

  useEffect(() => {
    if (!size || target === null || estimated) return;
    let live = true;
    measureTourTarget(target).then((rect) => {
      if (!live) return;
      if (rect) setMeasured({ index, rect });
      // Not on screen (turned off, hidden): on to the next step, or the end.
      else if (index < steps.length - 1) setIndex((i) => i + 1);
      else finishRef.current(false);
    });
    return () => {
      live = false;
    };
  }, [size, target, estimated, index, steps.length]);

  if (!step) return null;
  const next = () => (last ? onFinish(false) : setIndex((i) => i + 1));
  const side = size && hole ? cardSide(hole, size.height) : null;
  const cardPlace = arrow
    ? size && { bottom: size.height - arrowTop + space.xs }
    : size && hole && side === 'below'
      ? { top: Math.min(hole.y + hole.height + space.md, size.height - 260) }
      : size && hole
        ? { bottom: Math.max(size.height - hole.y + space.md, insets.bottom + space.md) }
        : null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => onFinish(true)}
    >
      <View
        style={styles.fill}
        onLayout={(e) =>
          setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
        }
        accessibilityViewIsModal
      >
        {size ? (
          <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill}>
            <Path
              d={`M0,0 H${size.width} V${size.height} H0 Z ${hole ? holePath(hole, holeRadius) : ''}`}
              fill={colors.tourDim}
              fillRule="evenodd"
            />
            {hole ? (
              <SvgRect
                x={hole.x}
                y={hole.y}
                width={hole.width}
                height={hole.height}
                rx={Math.min(holeRadius, hole.width / 2, hole.height / 2)}
                fill="none"
                stroke={colors.harvest}
                strokeWidth={3}
              />
            ) : null}
            {arrow ? (
              <Path
                d={arrowPath(arrow.x + arrow.width / 2, arrowTop)}
                stroke={colors.harvest}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ) : null}
          </Svg>
        ) : null}
        {size && spot !== undefined ? (
          <Animated.View
            key={step.id}
            entering={spot ? FadeInDown.duration(220) : FadeIn.duration(220)}
            style={[
              styles.card,
              cardPlace ?? styles.cardCenter,
              { left: space.lg + insets.left, right: space.lg + insets.right },
            ]}
          >
            {step.id === 'welcome' ? null : (
              <AppText variant="label" color="amberInk">
                {t('tour.position', { n: index, count: steps.length - 1 })}
              </AppText>
            )}
            <AppText variant="h2" accessibilityRole="header">
              {t(step.title)}
            </AppText>
            <AppText color="inkMuted">{t(step.body)}</AppText>
            {step.id === 'welcome' ? (
              <View style={styles.buttons}>
                <Button label={t('tour.showMe')} onPress={next} />
                <Button variant="text" label={t('tour.notNow')} onPress={() => onFinish(true)} />
              </View>
            ) : last ? (
              <View style={styles.buttons}>
                <Button label={t('tour.logFirst')} onPress={onLogFirst} />
                <Button variant="text" label={t('tour.done')} onPress={() => onFinish(false)} />
              </View>
            ) : (
              <View style={styles.row}>
                <Button
                  variant="text"
                  label={t('tour.skip')}
                  onPress={() => onFinish(true)}
                  style={styles.flex}
                />
                <Button label={t('tour.next')} onPress={next} style={styles.flex} />
              </View>
            )}
          </Animated.View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  card: {
    position: 'absolute',
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.sm,
  },
  cardCenter: { top: '30%' },
  buttons: { gap: space.sm, marginTop: space.sm },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
});
