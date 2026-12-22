import type { ComponentType } from 'react';

import { CatalogIcon, GlobeIcon, UserIcon, type IconProps } from '@/components/icons';
import type { TranslationKey } from '@/i18n';

import type { ResultSource, SourceFilter } from '../food-sources';

/** Each source's glyph: the result rows' tag and the Search tab's chips. */
export const SOURCE_ICON: Record<ResultSource, ComponentType<IconProps>> = {
  catalog: CatalogIcon,
  mine: UserIcon,
  online: GlobeIcon,
};

/** Each source's word, said beside its glyph on a result row and in its spoken name. */
export const SOURCE_WORD: Record<ResultSource, TranslationKey> = {
  catalog: 'foodSource.catalog',
  mine: 'foodSource.mine',
  online: 'foodSource.online',
};

/** The Search tab's source chips: All, then each source by its glyph and word. */
export const SOURCE_CHIP: Record<SourceFilter, TranslationKey> = {
  all: 'foodSource.all',
  catalog: 'foodSource.catalog',
  mine: 'foodSource.mineChip',
  online: 'foodSource.online',
};
