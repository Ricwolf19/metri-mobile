import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form';

import { Select, type SelectItem } from '@/components/ui';

type Props<T extends FieldValues, N extends FieldPathByValue<T, string | undefined>> = {
  control: Control<T>;
  name: N;
  label?: string;
  items: SelectItem<string>[];
  /** Guidance under the field, never a placeholder inside it. */
  hint?: string;
  /** Its spoken name when a section label above names it instead of `label`. */
  accessibilityLabel?: string;
};

/** `Select` bound to a form field (`undefined` = nothing chosen yet: an empty box). */
export const ControlledSelect = <
  T extends FieldValues,
  N extends FieldPathByValue<T, string | undefined>,
>({
  control,
  name,
  label,
  items,
  hint,
  accessibilityLabel,
}: Props<T, N>) => (
  <Controller
    control={control}
    name={name}
    render={({ field }) => (
      <Select
        label={label}
        items={items}
        value={field.value}
        hint={hint}
        accessibilityLabel={accessibilityLabel}
        onChange={(next) => {
          if (next !== field.value) field.onChange(next);
        }}
      />
    )}
  />
);
