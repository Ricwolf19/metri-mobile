import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { tokenRgba } from '@/theme/tokens';

import { siteColor, type SiteId } from '../sites';

type Band = { x1: number; x2: number; y: number };

// viewBox 0 0 40 76: head at the top, feet at the bottom; x 20 is the midline.
const BANDS: Record<SiteId, Band> = {
  neck: { x1: 15.5, x2: 24.5, y: 13.5 },
  shoulders: { x1: 4.5, x2: 35.5, y: 18.5 },
  chest: { x1: 8.5, x2: 31.5, y: 23 },
  arm_right: { x1: 29.5, x2: 35.5, y: 22 },
  arm_left: { x1: 4.5, x2: 10.5, y: 22 },
  arm_flexed: { x1: 30, x2: 36, y: 25 },
  forearm: { x1: 31.5, x2: 37.5, y: 34 },
  waist: { x1: 9.5, x2: 30.5, y: 33 },
  hips: { x1: 9, x2: 31, y: 41 },
  leg_right: { x1: 20.5, x2: 30, y: 49 },
  leg_left: { x1: 10, x2: 19.5, y: 49 },
  calf: { x1: 21, x2: 30, y: 62 },
};

const ASPECT = 76 / 40;

type Props = { site: SiteId; width?: number };

/**
 * Where the tape goes, on a small figure: the body in a faint ink, one band in
 * the site's region colour (`--region-*`). The figure is the lifter's own body
 * seen from behind, so its right arm and leg are on the right of the drawing —
 * the side the check-in measures. Decoration: hidden from screen readers, and
 * never alone, since the site's name and its hint sit beside it.
 */
export const SiteMarker = ({ site, width = 30 }: Props) => {
  // A faint figure, so the band is what the eye finds.
  const body = tokenRgba('--ink-500', 0.5);
  const band = BANDS[site];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={width * ASPECT} viewBox="0 0 40 76">
        <Circle cx={20} cy={7} r={5} fill={body} />
        <Rect x={17.5} y={11} width={5} height={5} fill={body} />
        <Path
          d="M10 16 Q20 14 30 16 L28.5 34 Q28 38 29.5 44 L10.5 44 Q12 38 11.5 34 Z"
          fill={body}
        />
        <Line
          x1={8}
          y1={17.5}
          x2={4.5}
          y2={42}
          stroke={body}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        <Line
          x1={32}
          y1={17.5}
          x2={35.5}
          y2={42}
          stroke={body}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        <Line
          x1={15}
          y1={44}
          x2={14.5}
          y2={73}
          stroke={body}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <Line
          x1={25}
          y1={44}
          x2={25.5}
          y2={73}
          stroke={body}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <Line
          x1={band.x1}
          y1={band.y}
          x2={band.x2}
          y2={band.y}
          stroke={siteColor(site)}
          strokeWidth={3}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
};
