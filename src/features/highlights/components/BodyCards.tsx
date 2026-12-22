import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';

import { LockIcon } from '@/components/icons';
import { PressableScale, SectionLabel, TextLink } from '@/components/ui';
import { META_TEXT } from '@/components/ui/typography';
import { siteLabelKey } from '@/features/body/sites';
import { fromCm, lengthUnitFor } from '@/features/body/units';
import { MediaThumb } from '@/features/photos/components/MediaThumb';
import { usePhotosLocked } from '@/features/timeline/usePhotosLocked';
import { kgToUnit } from '@/features/training/load';
import { useT } from '@/i18n';
import { useDateFormat } from '@/lib/useDateFormat';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useUnits } from '@/lib/useUnits';
import { useTheme } from '@/theme/theme-context';

import type { Highlights } from '../highlights';
import { HighlightCard } from './HighlightCard';

/** The body: weight against the phase, the tape's most improved site, the first and last photos. */
export const BodyCards = ({ h }: { h: Highlights }) => {
  const t = useT();
  const router = useRouter();
  const { num, signed } = useNumberFormat();
  const { dateKey } = useDateFormat();
  const { units } = useUnits();
  const locked = usePhotosLocked();
  const { muted } = useTheme();
  const length = lengthUnitFor(units);
  const kg = (value: number) => num(kgToUnit(value, units), { maxDecimals: 1 });
  if (!h.weight && !h.tape?.best && !h.photos) return null;
  const w = h.weight;
  const best = h.tape?.best ?? null;

  const weightBody = (): string | null => {
    if (!w) return null;
    const vars = { from: kg(w.startKg), to: kg(w.endKg), unit: units };
    const phase = w.phase ? t(`goal.phase.${w.phase}`) : '';
    const line = !w.verdict
      ? t('highlights.weightNoPhase', vars)
      : t(
          w.verdict === 'onTrack'
            ? 'highlights.weightOnTrack'
            : w.verdict === 'otherWay'
              ? 'highlights.weightOtherWay'
              : 'highlights.weightFlat',
          { ...vars, phase },
        );
    const planned =
      w.plannedKg != null
        ? t('highlights.weightPlanned', {
            kg: signed(kgToUnit(w.plannedKg, units), { maxDecimals: 1 }),
            unit: units,
          })
        : null;
    return [line, planned].filter(Boolean).join(' ');
  };

  return (
    <>
      <SectionLabel label={t('highlights.body')} />
      {w ? (
        <HighlightCard
          eyebrow={t('highlights.weight')}
          value={signed(kgToUnit(w.changeKg, units), { maxDecimals: 1 })}
          unit={units}
          body={weightBody()}
        />
      ) : null}
      {best ? (
        <HighlightCard
          eyebrow={t('highlights.tape')}
          value={signed(fromCm(best.changeCm, units))}
          unit={length}
          body={t('highlights.tapeBody', {
            site: t(siteLabelKey(best.site)),
            from: num(fromCm(best.fromCm, units)),
            to: num(fromCm(best.toCm, units)),
            unit: length,
          })}
        />
      ) : null}
      {h.photos ? (
        <HighlightCard
          eyebrow={t('highlights.photos')}
          body={t('highlights.photosBody', { n: h.photos.checkins })}
        >
          {locked ? (
            // The privacy lock holds: no photo is read or drawn outside the unlocked section.
            <View className="mt-3 gap-2">
              <View className="flex-row items-center gap-1.5">
                <LockIcon size={14} color={muted} />
                <Text className={META_TEXT}>{t('timeline.photosLocked')}</Text>
              </View>
              <TextLink
                label={t('highlights.photosOpen')}
                onPress={() => router.push('/progress/compare')}
              />
            </View>
          ) : (
            <View className="mt-3 flex-row gap-3">
              {[h.photos.first, h.photos.last].map((end, i) => (
                <PressableScale
                  key={end.checkinId}
                  className="flex-1"
                  onPress={() =>
                    router.push({
                      pathname: '/progress/checkin/[id]',
                      params: { id: end.checkinId },
                    })
                  }
                  accessibilityLabel={t(i ? 'highlights.photoLast' : 'highlights.photoFirst', {
                    date: dateKey(end.date),
                  })}
                >
                  <MediaThumb media={end.media} />
                  <Text className={`mt-1 ${META_TEXT}`} numberOfLines={1}>
                    {dateKey(end.date)}
                  </Text>
                </PressableScale>
              ))}
            </View>
          )}
        </HighlightCard>
      ) : null}
    </>
  );
};
