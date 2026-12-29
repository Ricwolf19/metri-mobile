import { AccessibilityInfo } from 'react-native';

/**
 * Say `message` through the screen reader. It carries what a toast would have drawn over a
 * screen that already shows it (docs/ui.md "Editors"), a toast's own words, and a
 * step a control took out of sight (a ± bump, a set logged, a chip moved). The one path to
 * the platform's announcement: every spoken line goes out the same way, and ESLint keeps it so.
 */
export const announce = (message: string): void => {
  AccessibilityInfo.announceForAccessibility(message);
};
