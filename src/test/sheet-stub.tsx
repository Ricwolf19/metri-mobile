import { Pressable, Text } from 'react-native';

import {
  SheetHeaderContext,
  useSheetHeader,
  useSheetHeaderHost,
  type SheetHeaderProps,
} from '@/components/ui/sheet-header';

type Props = SheetHeaderProps & {
  visible: boolean;
  onClose: () => void;
  children?: React.ReactNode;
  snapPoints?: string[];
  openFull?: boolean;
  fill?: boolean;
  expandable?: boolean;
};

/**
 * The real module's stops, for the pickers that import them. `@public`: a test reaches this
 * and `SheetForm` only through `jest.requireActual`, which knip does not follow.
 */
export const PICKER_STOPS: string[] = [];

/**
 * `<Sheet>` without its surface — no Modal, gestures or keyboard — for a test
 * of what a sheet HOLDS: its title, its children while visible, and its
 * header's X and ✓ named as the real header names them and fed the same way
 * (the sheet's props, or what its body hands over through `SheetForm`). The X
 * closes at once; the discard prompt is `Sheet.test.tsx`'s.
 *
 *   jest.mock('@/components/ui/Sheet', () => jest.requireActual('@/test/sheet-stub'));
 *   jest.mock('@/components/ui/SheetForm', () => jest.requireActual('@/test/sheet-stub'));
 */
export const Sheet = ({ visible, onClose, children, ...own }: Props) => {
  const { host, header, apply } = useSheetHeaderHost(own);
  if (!visible) return null;
  return (
    <SheetHeaderContext value={host}>
      {header.title ? <Text>{header.title}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={header.hasApply ? 'Cancel' : 'Close'}
        onPress={onClose}
      />
      {header.hasApply ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={header.applyLabel}
          disabled={header.applyDisabled}
          onPress={apply}
        />
      ) : null}
      {children}
    </SheetHeaderContext>
  );
};

/** `<SheetForm>` without its scroll: hands its header props to the sheet, draws its children. @public */
export const SheetForm = ({
  children,
  ...header
}: { children: React.ReactNode } & SheetHeaderProps) => {
  useSheetHeader(header);
  return children;
};
