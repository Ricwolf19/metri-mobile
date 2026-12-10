import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';

import { AlarmIcon, CheckIcon, SkipNextIcon, TimerIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import { useT } from '@/i18n';
import { announce } from '@/lib/announce';
import { mmss } from '@/lib/duration';
import { haptic } from '@/lib/haptics';
import { useTheme } from '@/theme/theme-context';

import { readRestAction, restActions, shiftToReach, shownAfterShift } from '../rest-adjust';
import { restLeft } from '../rest-state';
import { RestAdjustSheet } from './RestAdjustSheet';

type Props = {
  /** When the rest began (epoch ms): the progress line reads what is left of it. */
  startedAt: number;
  /** Wall-clock target (epoch ms) from the persisted rest state. */
  endsAt: number;
  /** Positive extends, negative shortens; the owner ends the rest when it hits zero. */
  onExtend: (seconds: number) => void;
  onDone: () => void;
};

const ICON = 18;
/** The clock's share of the bar at most: the rest is the two side zones'. */
const CLOCK_MAX = '36%';

/**
 * The rest, as the top of the session's docked bar (owner's calls, 2026-12-01
 * to 2026-12-03): shown while a rest runs, on one line under a progress line
 * along its top edge — what is left of the rest, shrinking as it runs out.
 * Three zones: ONE ± on the left, the clock CENTRED on the bar, and the way
 * out on the right. The two side zones share the room left over equally, so
 * the clock sits on the bar's middle whatever either side holds, and nothing
 * moves as the countdown ticks. The ± (owner's call, 2026-12-10: the "−" / "+"
 * pair on a preset went) opens `RestAdjustSheet` — quick shifts, "Set rest
 * to" presets and a custom time, each one tap — and carries the shifts and
 * presets as a screen reader's actions; every change is announced with the
 * time it leaves.
 * The way out is a Skip glyph while the rest runs; once it is over, the
 * clock's zone says so in words — "Rest over" and the overrun counting up, as
 * the notification counts it — and Ready, filled, takes Skip's place. Every
 * target sits at the 44 dp floor. Derives the remaining time from `endsAt` (never decrements), so it
 * stays exact across background/foreground; the matching lock-screen
 * notification is owned by `features/notifications/rest-notification`, and the
 * 5:00 cap by `rest-state` (`MAX_REST_SECONDS`), where the end is set.
 */
export const RestTimer = ({ startedAt, endsAt, onExtend, onDone }: Props) => {
  const t = useT();
  const { brand, brandContrast } = useTheme();
  const [remaining, setRemaining] = useState(() => Math.ceil((endsAt - Date.now()) / 1000));
  const firedRef = useRef(false);
  const over = remaining <= 0;
  /** The ± sheet is open. */
  const [adjusting, setAdjusting] = useState(false);
  const restLabel = t('training.rest');

  useEffect(() => {
    firedRef.current = false;
    const tick = () => {
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      setRemaining(left);
      // Reaching zero alerts but does NOT clear the rest: the alarm keeps going
      // until the lifter says they are back. The sound and the repeating buzz
      // belong to the rest foreground service, which is the only thing still
      // running once the screen goes off; this screen just changes its face.
      if (left <= 0 && !firedRef.current) {
        firedRef.current = true;
        // Said once per rest, by the same latch: the countdown and the overrun
        // are never live regions (a tick every half second would talk over
        // everything), and Ready taking Skip's place says nothing of its own.
        announce(t('training.restOver'));
      }
    };
    const interval = setInterval(tick, 500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    tick();
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [endsAt, t]);

  // A shortened or extended rest keeps its start: the line reads against the new length.
  const left = restLeft(startedAt, endsAt, remaining);
  /** How long the lifter has been over ("0:12"); "0:00" while the rest runs. */
  const overrun = mmss(Math.max(0, -remaining));

  // A change from the sheet or a screen reader's action: the clock shows it,
  // so it is spoken, never toasted (root AGENTS.md, Editors).
  const shiftBy = (seconds: number) => {
    const after = shownAfterShift(endsAt, Date.now(), seconds);
    haptic('tap');
    onExtend(seconds);
    announce(
      after == null ? t('training.restEnded') : t('training.restLeftNow', { time: mmss(after) }),
    );
  };
  const setTo = (target: number) => {
    const delta = shiftToReach(target, endsAt, Date.now());
    haptic('tap');
    if (delta !== 0) onExtend(delta);
    announce(t('training.restLeftNow', { time: mmss(target) }));
  };

  // ONE ±, opening every change at once. Its frame is the old "+"'s, at the
  // 44 dp floor, and it never changes with the time, so nothing moves.
  const adjust = (
    <Pressable
      onPress={() => setAdjusting(true)}
      accessibilityRole="button"
      accessibilityLabel={t('training.restAdjust')}
      accessibilityHint={t('training.restAdjustHint')}
      accessibilityActions={restActions(over, t)}
      onAccessibilityAction={(e) => {
        const action = readRestAction(e.nativeEvent.actionName);
        if (action?.kind === 'shift') shiftBy(action.seconds);
        else if (action) setTo(action.seconds);
      }}
      className="min-h-11 min-w-11 items-center justify-center rounded-field border border-brand/30 bg-brand/10 px-2 active:bg-brand/20"
    >
      <Text
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="text-xl font-sans-bold leading-6 text-brand"
      >
        ±
      </Text>
    </Pressable>
  );

  // The clock's zone, the bar's middle: the countdown, or — once it reaches
  // zero — the words that say the rest is over, with a glyph (never colour
  // alone) beside the overrun counting up. It takes its own width and the side
  // zones share the rest; each text shrinks rather than push them out.
  const clock = over ? (
    <View
      accessible
      accessibilityLabel={`${t('training.restOver')}, ${t('training.restOvertime', { time: overrun })}`}
      className="items-center"
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="text-sm font-sans-semibold text-ink-50"
      >
        {t('training.restOver')}
      </Text>
      <View className="flex-row items-center gap-1">
        <AlarmIcon color={brand} size={16} />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          className="shrink text-base font-sans-bold tabular-nums text-ink-300"
        >
          {`+${overrun}`}
        </Text>
      </View>
    </View>
  ) : (
    <View className="flex-row items-center gap-1.5">
      <TimerIcon color={brand} size={ICON} />
      <Text
        accessibilityLabel={`${restLabel}: ${mmss(Math.max(0, remaining))}`}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="shrink text-3xl font-sans-bold tabular-nums text-brand"
      >
        {mmss(Math.max(0, remaining))}
      </Text>
    </View>
  );

  // The way out: Skip as a glyph that keeps its word for a screen reader, or
  // Ready, filled, once the rest is over. Both end the rest (`onDone`).
  const exit = over ? (
    <Pressable
      onPress={onDone}
      accessibilityRole="button"
      accessibilityLabel={t('training.restReady')}
      className="min-h-11 shrink flex-row items-center justify-center gap-1 rounded-full bg-brand px-3"
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={CONTROL_FONT_SCALE}
        className="shrink text-sm font-sans-semibold text-brandContrast"
      >
        {t('training.restReady')}
      </Text>
      <CheckIcon color={brandContrast} size={16} />
    </Pressable>
  ) : (
    <Pressable
      onPress={onDone}
      accessibilityRole="button"
      accessibilityLabel={t('training.skipRest')}
      className="min-h-11 min-w-11 items-center justify-center rounded-full bg-brand/15"
    >
      <SkipNextIcon color={brand} size={20} />
    </Pressable>
  );

  // The middle at its own width, capped so the side zones keep the room the
  // ± and Ready need on a narrow phone (a long "Descanso terminado" shrinks).
  const clockZone = (
    <View
      testID="rest-clock"
      style={{ maxWidth: CLOCK_MAX }}
      className="min-h-11 shrink-0 justify-center"
    >
      {clock}
    </View>
  );

  return (
    <View>
      <View testID="rest-progress" className="h-1 bg-ink-700">
        <View className="h-full bg-brand" style={{ width: `${left * 100}%` }} />
      </View>
      <View className="flex-row items-center gap-2 px-4 py-1">
        <View testID="rest-adjust" className="min-w-0 flex-1 flex-row items-center">
          {adjust}
        </View>
        {clockZone}
        <View testID="rest-exit" className="min-w-0 flex-1 items-end">
          {exit}
        </View>
      </View>
      <RestAdjustSheet
        visible={adjusting}
        onClose={() => setAdjusting(false)}
        shown={Math.max(0, remaining)}
        over={over}
        overrun={overrun}
        onShift={(seconds) => {
          setAdjusting(false);
          shiftBy(seconds);
        }}
        onSet={(seconds) => {
          setAdjusting(false);
          setTo(seconds);
        }}
      />
    </View>
  );
};
