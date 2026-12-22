import { SectionLabel } from '@/components/ui';
import { siteLabelKey } from '@/features/body/sites';
import { fromCm, lengthUnitFor } from '@/features/body/units';
import { useT } from '@/i18n';
import { useNumberFormat } from '@/lib/useNumberFormat';
import { useUnits } from '@/lib/useUnits';

import type { Highlights } from '../highlights';
import { HighlightCard } from './HighlightCard';
import { LiftRows } from './LiftRows';

/** Lifts that dropped and a site that went the wrong way: worth a look, never a failure. */
export const OtherWay = ({ h, nameOf }: { h: Highlights; nameOf: (id: string) => string }) => {
  const t = useT();
  const { num } = useNumberFormat();
  const { units } = useUnits();
  const length = lengthUnitFor(units);
  const wrong = h.tape?.wrongWay ?? null;
  if (!h.drops.length && !wrong) return null;
  return (
    <>
      <SectionLabel label={t('highlights.otherWay')} hint={t('highlights.otherWayHint')} />
      {h.drops.length ? (
        <HighlightCard eyebrow={t('highlights.drops')}>
          <LiftRows changes={h.drops} nameOf={nameOf} />
        </HighlightCard>
      ) : null}
      {wrong ? (
        <HighlightCard
          eyebrow={t('highlights.tapeWrong')}
          body={t('highlights.tapeBody', {
            site: t(siteLabelKey(wrong.site)),
            from: num(fromCm(wrong.fromCm, units)),
            to: num(fromCm(wrong.toCm, units)),
            unit: length,
          })}
        />
      ) : null}
    </>
  );
};
