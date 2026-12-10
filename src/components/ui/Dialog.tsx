import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import { useT } from '@/i18n';

import { DialogView, type DialogOptions } from './DialogView';

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
};

type DialogContextValue = {
  /** Imperative themed replacement for `Alert.alert` (same mental model). */
  show: (options: DialogOptions) => void;
  /** Standard gate: one emphasized confirm + a ghost cancel beneath it. Prefer over a hand-rolled two-button `show()`. */
  confirm: (options: ConfirmOptions) => void;
  /**
   * Whether a dialog is up right now. There is ONE dialog at a time and `show`
   * replaces it, so a caller that opens one unprompted (the update popup) asks
   * first, rather than swap out a question the lifter is still answering.
   */
  isOpen: () => boolean;
};

const DialogContext = createContext<DialogContextValue | null>(null);

/**
 * Themed dialog over `Modal` — the native `Alert.alert` box can't be styled at
 * all (and looks it, especially on Android). Mount once; call via `useDialog`.
 */
export const DialogProvider = ({ children }: { children: React.ReactNode }) => {
  const t = useT();
  const [options, setOptions] = useState<DialogOptions | null>(null);
  // Mirrors `options !== null` for `isOpen`, read from callbacks and effects, never in render.
  const open = useRef(false);

  const present = useCallback((next: DialogOptions | null) => {
    open.current = next !== null;
    setOptions(next);
  }, []);
  const show = useCallback((next: DialogOptions) => present(next), [present]);
  const close = () => present(null);
  const isOpen = useCallback(() => open.current, []);

  const confirm = useCallback(
    (o: ConfirmOptions) =>
      present({
        title: o.title,
        message: o.message,
        actions: [
          {
            label: o.confirmLabel,
            style: o.destructive ? 'destructive' : 'confirm',
            onPress: o.onConfirm,
          },
          { label: o.cancelLabel ?? t('common.cancel'), style: 'cancel' },
        ],
      }),
    [present, t],
  );

  const value = useMemo<DialogContextValue>(
    () => ({ show, confirm, isOpen }),
    [show, confirm, isOpen],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      <DialogView options={options} onClose={close} />
    </DialogContext.Provider>
  );
};

export const useDialog = (): DialogContextValue => {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used within <DialogProvider>.');
  return ctx;
};
