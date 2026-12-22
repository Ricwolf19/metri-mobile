import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useSaveForm } from './useSaveForm';

const mockAnnounce = jest.fn<(text: string) => void>();
jest.mock('@/lib/announce', () => ({ announce: (text: string) => mockAnnounce(text) }));

type Draft = { name: string; email: string };

/** A create form of two required fields, registered in the order they are drawn. */
const useDraftForm = (onSave: (v: Draft) => void) => {
  const form = useSaveForm<Draft>({
    kind: 'create',
    defaultValues: { name: '', email: '' },
    onSave,
  });
  form.register('name', { required: 'Name needed' });
  form.register('email', { required: 'Email needed' });
  return form;
};

const flush = () => act(async () => await new Promise((r) => setTimeout(r, 0)));

describe('useSaveForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Senior review, 2026-12-21: `Input` announced every field's error on each change, so a
  // failed submit with two invalid fields spoke twice, and an error at mount spoke too.
  it('announces the first invalid field once on a refused submit, and nothing before', async () => {
    const onSave = jest.fn();
    const { result } = await renderHook(() => useDraftForm(onSave));
    await flush();
    expect(mockAnnounce).not.toHaveBeenCalled();

    await act(async () => result.current.submit());
    await flush();
    expect(onSave).not.toHaveBeenCalled();
    expect(mockAnnounce.mock.calls).toEqual([['Name needed']]);
  });

  it('keeps the fields in their order, whichever broke first while typing', async () => {
    const { result } = await renderHook(() => useDraftForm(() => {}));
    await act(async () => {
      result.current.setValue('email', 'a', { shouldValidate: true });
      result.current.setValue('email', '', { shouldValidate: true });
    });
    await flush();
    expect(mockAnnounce).not.toHaveBeenCalled();

    await act(async () => result.current.submit());
    await flush();
    expect(mockAnnounce.mock.calls).toEqual([['Name needed']]);
  });

  it('says nothing when the values are valid', async () => {
    const onSave = jest.fn();
    const { result } = await renderHook(() => useDraftForm(onSave));
    await act(async () => {
      result.current.setValue('name', 'Ana', { shouldValidate: true });
      result.current.setValue('email', 'ana@example.com', { shouldValidate: true });
    });
    await flush();
    await act(async () => result.current.submit());
    await flush();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(mockAnnounce).not.toHaveBeenCalled();
  });
});
