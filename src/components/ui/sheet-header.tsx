import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';

/** The ✓: a sheet that applies something names what it does; one that does not has none. */
type Apply =
  | {
      /**
       * The header's ✓ (owner's call, 2026-12-10: Apply and Cancel in the header,
       * which never scrolls away): the accent disc at its trailing end, applying
       * what the sheet holds — Save, Apply, Add — and closing it. With it the X
       * moves to the leading end as the Cancel. A form passes
       * `() => form.submit()`: shut from the press until the render after the
       * save, so a double tap writes once.
       */
      onApply: () => void;
      /** The ✓'s spoken name: the words its button used to show ("Save", "Add to Lunch"). */
      applyLabel: string;
      /** Shut and dimmed: `!form.canSave`, nothing chosen yet. */
      applyDisabled?: boolean;
      /**
       * Where the ✓ sits. `header` (the default) ends the header in it. `thumb`
       * lifts it out to a round lime button in the sheet's bottom-right corner,
       * over the body, clear of the safe area and the keyboard (owner's request,
       * 2026-12-21: a sheet used one-handed between sets — the session's load
       * sheet — had its ✓ at the top, out of the thumb's reach). Then the header
       * keeps only the X, in the corner, spoken "Cancel": one ✓, never two.
       */
      applyAt?: ApplyAt;
    }
  | { onApply?: never; applyLabel?: never; applyDisabled?: never; applyAt?: never };

/** Where a sheet's ✓ sits: the header's trailing end, or the bottom-right thumb zone. */
type ApplyAt = 'header' | 'thumb';

/**
 * What a sheet's header holds besides its X and its chevron. Set on `<Sheet>`
 * by the sheet's owner, or from INSIDE it — a form keyed by the open, a body
 * that changes with a mode — on `<SheetForm>` or through `useSheetHeader`; the
 * body's wins.
 */
export type SheetHeaderProps = Apply & {
  /** What the sheet is, on the left of the header. */
  title?: string;
  /**
   * Unsaved changes (`form.isDirty`): the X, the scrim, hardware back and a
   * pull down ask before they discard them — Save and leave (while the ✓ is
   * open), Discard (held), Cancel — `useUnsavedGuard`'s words.
   */
  dirty?: boolean;
};

/** A header as the sheet draws it: plain data, compared before a body's is stored. */
type HeaderState = {
  title?: string;
  hasApply: boolean;
  applyLabel?: string;
  applyDisabled: boolean;
  applyAt: ApplyAt;
  dirty: boolean;
};

type Host = {
  /** The body's header, or null once it leaves (unmounts, or claims nothing). */
  register: (next: HeaderState | null) => void;
  /** The body's latest ✓, read only when it is pressed. */
  setApply: (apply: () => void) => void;
};

/** Provided by every `<Sheet>` around its body. */
export const SheetHeaderContext = createContext<Host | null>(null);

const same = (a: HeaderState | null, b: HeaderState | null): boolean =>
  a === b ||
  (a != null &&
    b != null &&
    a.title === b.title &&
    a.hasApply === b.hasApply &&
    a.applyLabel === b.applyLabel &&
    a.applyDisabled === b.applyDisabled &&
    a.applyAt === b.applyAt &&
    a.dirty === b.dirty);

/**
 * Hands the nearest `<Sheet>`'s header what this body holds: its title, its ✓
 * and whether leaving would lose changes. For a body that is not a
 * `<SheetForm>` (which calls it with its own props): the copy calendar in a
 * plain `ScrollArea`. Outside a sheet it does nothing. The callback is kept
 * from the latest render and read only on a press, so a form re-rendering per
 * keystroke re-renders nothing of the header but what changed.
 */
export const useSheetHeader = ({
  title,
  onApply,
  applyLabel,
  applyDisabled = false,
  applyAt = 'header',
  dirty = false,
}: SheetHeaderProps) => {
  const host = useContext(SheetHeaderContext);
  const hasApply = onApply != null;
  const claims = hasApply || dirty || title != null;
  // Only a body with a ✓ hands one over: a bare `SheetForm` nested in a body
  // that has one would otherwise blank it on its own re-render. The ✓ is drawn,
  // and so pressed, only while the registered header has one (`hasApply`).
  useLayoutEffect(() => {
    if (onApply) host?.setApply(onApply);
  });
  useLayoutEffect(() => {
    host?.register(claims ? { title, hasApply, applyLabel, applyDisabled, applyAt, dirty } : null);
  }, [host, claims, title, hasApply, applyLabel, applyDisabled, applyAt, dirty]);
  useLayoutEffect(() => (host ? () => host.register(null) : undefined), [host]);
};

/**
 * The sheet's side: the `host` it provides as `SheetHeaderContext`, and the
 * header it draws — the body's where the body claimed one, else the sheet's
 * own props, the title falling back to the sheet's. `apply` runs whichever ✓
 * is drawn; a press calls it, never a render.
 */
export const useSheetHeaderHost = (own: SheetHeaderProps) => {
  const [body, setBody] = useState<HeaderState | null>(null);
  const bodyApply = useRef<(() => void) | null>(null);
  const [host] = useState<Host>(() => ({
    register: (next) => setBody((prev) => (same(prev, next) ? prev : next)),
    setApply: (next) => {
      bodyApply.current = next;
    },
  }));
  const header: HeaderState = body
    ? { ...body, title: body.title ?? own.title }
    : {
        title: own.title,
        hasApply: own.onApply != null,
        applyLabel: own.applyLabel,
        applyDisabled: own.applyDisabled ?? false,
        applyAt: own.applyAt ?? 'header',
        dirty: own.dirty ?? false,
      };
  const ownApply = own.onApply;
  const apply = () => (body ? bodyApply.current : ownApply)?.();
  return { host, header, apply };
};
