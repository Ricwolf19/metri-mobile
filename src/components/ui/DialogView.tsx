import { Modal, Pressable, Text, View } from 'react-native';

import { Button } from './Button';
import { cancelLast, type DialogAction } from './dialog-actions';
import { HoldButton } from './HoldButton';
import { Scrim } from './Scrim';
import { usePresentAfterKeyboard } from './usePresentAfterKeyboard';
import { BODY_TEXT } from './typography';

export type DialogOptions = {
  title: string;
  message?: string;
  actions: DialogAction[];
};

const VARIANT: Record<
  Exclude<NonNullable<DialogAction['style']>, 'destructive'>,
  'brand' | 'secondary' | 'ghost'
> = {
  default: 'secondary',
  confirm: 'brand',
  cancel: 'ghost',
};

/**
 * The dialog itself: the provider's (`DialogProvider`, the app's one dialog at
 * a time) and a sheet's own "Unsaved changes" (`Sheet`), which asks from INSIDE
 * its Modal — on iOS a Modal at the root cannot present over a sheet's, and on
 * Android a nested one opens over it. An action closes the dialog, then runs.
 */
export const DialogView = ({
  options,
  onClose,
}: {
  options: DialogOptions | null;
  onClose: () => void;
}) => {
  const run = (action: DialogAction) => {
    onClose();
    action.onPress?.();
  };
  // Asked for with the keyboard up, it shows once the keyboard has hidden.
  const shown = usePresentAfterKeyboard(options !== null);
  return (
    <Modal visible={shown} transparent animationType="fade" onRequestClose={onClose}>
      <Scrim depth="medium">
        {/* Both Pressables only route touches (backdrop closes, card swallows).
            Left accessible — Pressable's default — each grouped everything
            inside into one element and VoiceOver never reached the buttons.
            Back / the escape scrub close it for a screen reader. */}
        <Pressable
          className="flex-1 items-center justify-center px-8"
          onPress={onClose}
          accessible={false}
        >
          <Pressable
            className="w-full rounded-card border border-ink-700 bg-ink-850 p-5"
            onPress={() => {}}
            accessible={false}
            onAccessibilityEscape={onClose}
          >
            {options ? (
              <>
                <Text accessibilityRole="header" className="text-lg font-sans-bold text-ink-50">
                  {options.title}
                </Text>
                {options.message ? (
                  <Text className={`mt-2 ${BODY_TEXT}`}>{options.message}</Text>
                ) : null}
                <View className="mt-5 gap-2">
                  {cancelLast(options.actions).map((action) =>
                    action.style === 'destructive' ? (
                      <HoldButton
                        key={action.label}
                        label={action.label}
                        onComplete={() => run(action)}
                      />
                    ) : (
                      <Button
                        key={action.label}
                        label={action.label}
                        variant={VARIANT[action.style ?? 'default']}
                        onPress={() => run(action)}
                      />
                    ),
                  )}
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Scrim>
    </Modal>
  );
};
