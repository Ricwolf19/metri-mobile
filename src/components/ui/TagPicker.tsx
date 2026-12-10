import { useRef, useState } from 'react';
import { Pressable, Text, View, type ScrollView } from 'react-native';

import { CheckIcon, ChevronDownIcon } from '@/components/icons';
import { useTheme } from '@/theme/theme-context';

import { revealOffset } from './reveal-offset';
import { ScrollArea } from './ScrollArea';
import { PICKER_STOPS, Sheet } from './Sheet';

import { CONTROL_FONT_SCALE, HINT_TEXT, LABEL_TEXT } from './typography';

type TagItem = { value: string; label: string };
export type TagSection = { title: string; items: TagItem[] };

type Props = {
  label?: string;
  sections: TagSection[];
  value: string[];
  onChange: (next: string[]) => void;
  /** Guidance under the field ("Pick at least one muscle"); it wraps, never clips. */
  hint?: string;
  doneLabel: string;
};

/**
 * Multi-select of preset tags: chips in the field, sectioned check list in a
 * sheet; commits on the header's ✓ (`doneLabel`), and the X, the backdrop or
 * back discard — asking first once the picks changed. Nothing picked yet is an
 * empty box — no placeholder, like `Input`: its name is the `label`, read
 * with the picks, and what it needs is its `hint`.
 */
export const TagPicker = ({ label, sections, value, onChange, hint, doneLabel }: Props) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(value);
  const { brand, muted } = useTheme();
  const listRef = useRef<ScrollView>(null);
  // Opening scrolls once to the first checked option; toggling must not jump.
  // The option's y is relative to its section, and the two onLayout events
  // arrive in no guaranteed order — reveal once both are known.
  const revealed = useRef(false);
  const sectionY = useRef(new Map<string, number>());
  const target = useRef<{ section: string; y: number } | null>(null);
  const reveal = () => {
    const base = target.current && sectionY.current.get(target.current.section);
    if (revealed.current || !target.current || base == null) return;
    revealed.current = true;
    listRef.current?.scrollTo({ y: revealOffset(base + target.current.y), animated: false });
  };
  const firstChecked = sections
    .flatMap((s) => s.items.map((i) => ({ section: s.title, value: i.value })))
    .find((i) => value.includes(i.value));

  const labelOf = new Map(sections.flatMap((s) => s.items.map((i) => [i.value, i.label])));
  const selected = value.filter((v) => labelOf.has(v));

  const show = () => {
    setDraft(value);
    revealed.current = false;
    sectionY.current.clear();
    target.current = null;
    setOpen(true);
  };
  const toggle = (v: string) =>
    setDraft((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  const done = () => {
    onChange(draft);
    setOpen(false);
  };
  const changed = draft.length !== value.length || draft.some((v) => !value.includes(v));

  return (
    <View className="w-full">
      {label ? (
        <Text
          maxFontSizeMultiplier={CONTROL_FONT_SCALE}
          // The trigger below carries this as its name; read once, not twice.
          importantForAccessibility="no"
          accessibilityElementsHidden
          className={`mb-1.5 ${LABEL_TEXT}`}
        >
          {label}
        </Text>
      ) : null}

      <Pressable
        onPress={show}
        accessibilityRole="button"
        accessibilityLabel={
          label
            ? [label, selected.map((v) => labelOf.get(v)).join(', ')].filter(Boolean).join(': ')
            : undefined
        }
        accessibilityState={{ expanded: open }}
        className="min-h-11 w-full flex-row items-center rounded-field border border-ink-500 bg-ink-900 px-3 py-2"
      >
        <View className="min-w-0 flex-1 flex-row flex-wrap gap-1.5">
          {selected.map((v) => (
            <View key={v} className="rounded-full bg-brand/15 px-2.5 py-1">
              <Text
                maxFontSizeMultiplier={CONTROL_FONT_SCALE}
                className="text-xs font-sans-medium text-brand"
              >
                {labelOf.get(v)}
              </Text>
            </View>
          ))}
        </View>
        <ChevronDownIcon color={muted} size={18} />
      </Pressable>

      {hint ? <Text className={`mt-1.5 ${HINT_TEXT}`}>{hint}</Text> : null}

      <Sheet
        visible={open}
        onClose={() => setOpen(false)}
        snapPoints={PICKER_STOPS}
        title={label}
        onApply={done}
        applyLabel={doneLabel}
        dirty={changed}
      >
        <ScrollArea inSheet ref={listRef}>
          {sections.map((section) => (
            <View
              key={section.title}
              className="mb-2"
              onLayout={(e) => {
                sectionY.current.set(section.title, e.nativeEvent.layout.y);
                reveal();
              }}
            >
              <Text className={`mb-1 mt-2 px-2 ${LABEL_TEXT}`}>{section.title}</Text>
              {section.items.map((item) => {
                const active = draft.includes(item.value);
                return (
                  <Pressable
                    key={item.value}
                    onLayout={
                      firstChecked?.value === item.value
                        ? (e) => {
                            target.current = { section: section.title, y: e.nativeEvent.layout.y };
                            reveal();
                          }
                        : undefined
                    }
                    onPress={() => toggle(item.value)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    className="flex-row items-center justify-between rounded-field px-3 py-3 active:bg-ink-700"
                  >
                    <Text
                      className={[
                        'flex-1 pr-3 text-base',
                        active ? 'font-sans-semibold text-ink-50' : 'text-ink-200',
                      ].join(' ')}
                    >
                      {item.label}
                    </Text>
                    {active ? <CheckIcon color={brand} size={18} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollArea>
      </Sheet>
    </View>
  );
};
