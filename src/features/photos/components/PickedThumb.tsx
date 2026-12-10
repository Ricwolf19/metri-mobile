import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { VideoIcon } from '@/components/icons';
import { CONTROL_FONT_SCALE } from '@/components/ui/typography';
import type { ProgressMediaKind } from '@/db/schema';
import { useTheme } from '@/theme/theme-context';

import { clipLengthText } from '../format';

/**
 * A file picked from the gallery, before it is saved: the photo itself as a
 * 3:4 tile, or a clip's glyph with its length (a poster is read only once the
 * clip is saved). Decorative — its row names it.
 */
export const PickedThumb = ({
  uri,
  kind,
  durationMs,
}: {
  uri: string;
  kind: ProgressMediaKind;
  durationMs: number | null;
}) => {
  const { muted } = useTheme();
  return (
    <View className="overflow-hidden rounded-field bg-ink-800" style={{ aspectRatio: 3 / 4 }}>
      {kind === 'photo' ? (
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          recyclingKey={uri}
        />
      ) : (
        <View className="flex-1 items-center justify-center gap-1">
          <VideoIcon color={muted} size={20} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={CONTROL_FONT_SCALE}
            className="font-mono-medium text-[10px] text-ink-200"
          >
            {clipLengthText(durationMs) ?? ''}
          </Text>
        </View>
      )}
    </View>
  );
};
