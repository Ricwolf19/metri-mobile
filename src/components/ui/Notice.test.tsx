import { beforeEach, describe, expect, it } from '@jest/globals';
import { screen } from '@testing-library/react-native';

import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

import { BulletList } from './BulletList';
import { FieldLabel } from './FieldLabel';
import { Notice } from './Notice';
import { ScreenLead } from './ScreenLead';
import { CONTROL_FONT_SCALE } from './typography';

describe('the reading primitives', () => {
  beforeEach(() => settings.setLocale('en'));

  // State is never colour alone: amber text was the whole warning.
  it('speaks a notice with its tone first', async () => {
    await renderWithProviders(<Notice tone="warn" text="Don't uninstall first." />);
    expect(screen.getByLabelText("Warning. Don't uninstall first.")).toBeTruthy();
  });

  it('draws a bullet list as one list', async () => {
    await renderWithProviders(<BulletList items={['One thing.', 'Another.']} />);
    type Node = { parent: Node | null; props: Record<string, unknown> } | null;
    const roles = (node: Node): unknown[] =>
      node ? [node.props.accessibilityRole, ...roles(node.parent)] : [];
    expect(roles(screen.getByText('One thing.') as unknown as Node)).toContain('list');
  });

  // A disclaimer run into the lead with a colon fused two ideas.
  it('gives a lead its note as a block of its own', async () => {
    await renderWithProviders(
      <ScreenLead text="Tell us where it hurts." note="Not a diagnosis." />,
    );
    expect(screen.getByText('Tell us where it hurts.')).toBeTruthy();
    expect(screen.getByText('Not a diagnosis.')).toBeTruthy();
  });

  it('caps a field label against the font scale', async () => {
    await renderWithProviders(<FieldLabel label="Side" />);
    expect(screen.getByText('Side').props.maxFontSizeMultiplier).toBe(CONTROL_FONT_SCALE);
  });
});
