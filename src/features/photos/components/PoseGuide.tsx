import { View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import type { ProgressPose } from '@/db/schema';
import { tokenHex } from '@/theme/tokens';

import { GUIDE_BOX, guideLook, poseFigure } from '../pose-guide';

const LIGHT = tokenHex('--ink-50');
const DARK = tokenHex('--ink-900');
/** In the figure's 300-wide box: on a phone's frame about 6 dp of dark under 3 dp of light. */
const EDGE = 5;
const LINE = 2.4;

/**
 * The pose guide over the camera: how to stand for `pose`, drawn as a light
 * outline on a dark edge (readable on a bright wall or a dark room) with a faint
 * fill, at `strength` (`guideLook`). Flipped with the front camera's mirrored
 * preview, like last time's photo. Decorative and touch-through: the hint under
 * the frame says the same in words.
 */
export const PoseGuide = ({
  pose,
  strength,
  mirrored,
}: {
  pose: ProgressPose;
  strength: number;
  mirrored: boolean;
}) => {
  const figure = poseFigure(pose);
  const look = guideLook(strength);
  const shapes = (stroke: string, width: number) => (
    <>
      <Path d={figure.body} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
      {figure.over ? (
        <Path d={figure.over} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
      ) : null}
      <Ellipse {...figure.head} stroke={stroke} strokeWidth={width} />
    </>
  );
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="absolute inset-0"
      testID="pose-guide"
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${GUIDE_BOX.width} ${GUIDE_BOX.height}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <G transform={mirrored ? `translate(${GUIDE_BOX.width} 0) scale(-1 1)` : undefined}>
          <G fill={LIGHT} fillOpacity={look.fill}>
            <Path d={figure.body} />
            <Ellipse {...figure.head} />
          </G>
          <G fill="none" opacity={look.line}>
            <G strokeOpacity={0.7}>{shapes(DARK, EDGE)}</G>
            {shapes(LIGHT, LINE)}
          </G>
        </G>
      </Svg>
    </View>
  );
};
