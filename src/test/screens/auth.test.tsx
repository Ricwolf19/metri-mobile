import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react-native';

import ForgotPassword from '@/app/(auth)/forgot-password';
import SignIn from '@/app/(auth)/sign-in';
import SignUp from '@/app/(auth)/sign-up';
import { AuthRejectedError } from '@/features/auth/auth-errors';
import { settings } from '@/lib/storage';
import { renderWithProviders } from '@/test/render';

// Sign-in, sign-up and the reset request against metrifitness.com's rules: what the
// form refuses before the request, and how each server answer reads. Nothing
// reaches the network: the auth calls are mocked.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual<{ default: object }>('react-native-safe-area-context/jest/mock').default,
);
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useFocusEffect: () => {},
  useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
const mockSignIn = jest.fn<(email: string, password: string) => Promise<{ restored: boolean }>>();
const mockSignUp =
  jest.fn<
    (email: string, password: string, name?: string) => Promise<{ needsVerification: boolean }>
  >();
jest.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({
    signInRemote: mockSignIn,
    signUpRemote: mockSignUp,
    isLocalOnly: false,
  }),
}));
const mockResetLink = jest.fn<(email: string, locale: string) => Promise<void>>();
// The cooldowns outlive a screen (module memory), so each test waits on keys of its own.
let mockRun = 0;
jest.mock('@/features/auth/email-links', () => ({
  get VERIFY_COOLDOWN() {
    return `verify:screen-${mockRun}`;
  },
  get RESET_COOLDOWN() {
    return `reset:screen-${mockRun}`;
  },
  sendVerificationLink: jest.fn(),
  sendResetLink: (email: string, locale: string) => mockResetLink(email, locale),
}));
jest.mock('@/components/ui', () => ({
  ...jest.requireActual<object>('@/components/ui'),
  useToast: () => ({ success: jest.fn(), error: jest.fn(), info: jest.fn() }),
  // An SVG asset, which Jest does not load.
  BrandMark: () => null,
}));
const mockCapture = jest.fn();
jest.mock('@/lib/telemetry', () => ({ captureError: (e: unknown) => mockCapture(e) }));

beforeEach(() => {
  mockRun += 1;
  mockParams = {};
  mockReplace.mockReset();
  mockPush.mockReset();
  mockSignIn.mockReset();
  mockSignUp.mockReset();
  mockResetLink.mockReset();
  mockCapture.mockReset();
  settings.setLocale('en');
});

const type = async (label: string, text: string) => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
};

describe('sign-in', () => {
  const signIn = async (email: string, password: string) => {
    await type('Email', email);
    await type('Password', password);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
  };

  it('reads a wrong password as one, and never reports it', async () => {
    mockSignIn.mockRejectedValue(
      new AuthRejectedError(401, 'INVALID_EMAIL_OR_PASSWORD', 'Invalid email or password', null),
    );
    await renderWithProviders(<SignIn />);
    await signIn('ana@example.com', 'wrong-pass');
    expect(await screen.findByText('Wrong email or password.')).toBeTruthy();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('offers a new confirmation link when the address is not confirmed yet', async () => {
    mockSignIn.mockRejectedValue(
      new AuthRejectedError(403, 'EMAIL_NOT_VERIFIED', 'Email not verified', null),
    );
    await renderWithProviders(<SignIn />);
    await signIn(' Ana@Example.com ', 'correct-pass');
    expect(await screen.findByText('Confirm your email')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send a new link' })).toBeTruthy();
  });

  it('gives the wait a 429 asked for, never the server English', async () => {
    mockSignIn.mockRejectedValue(new AuthRejectedError(429, null, 'Too many requests.', 120));
    await renderWithProviders(<SignIn />);
    await signIn('ana@example.com', 'some-pass');
    expect(await screen.findByText('Too many attempts. Try again in 2 min.')).toBeTruthy();
    expect(screen.queryByText('Too many requests.')).toBeNull();
  });

  it('does not call a lost connection a wrong password', async () => {
    mockSignIn.mockRejectedValue(new TypeError('fetch failed: offline'));
    await renderWithProviders(<SignIn />);
    await signIn('ana@example.com', 'some-pass');
    expect(
      await screen.findByText("Couldn't reach the server. Check your connection and try again."),
    ).toBeTruthy();
  });

  it('reports a server failure (a 5xx is a defect, not an answer)', async () => {
    const failure = new AuthRejectedError(500, null, 'Internal Server Error', null);
    mockSignIn.mockRejectedValue(failure);
    await renderWithProviders(<SignIn />);
    await signIn('ana@example.com', 'some-pass');
    expect(await screen.findByText('Something went wrong. Please try again.')).toBeTruthy();
    expect(mockCapture).toHaveBeenCalledWith(failure);
  });

  it('arrives from sign-up with the address filled and the link on its way', async () => {
    mockParams = { email: 'ana@example.com', verify: '1' };
    await renderWithProviders(<SignIn />);
    expect(
      screen.getByText(
        'We sent a link to ana@example.com. Open it to confirm your account, then sign in here.',
      ),
    ).toBeTruthy();
    expect(screen.getByLabelText('Email').props.value).toBe('ana@example.com');
  });

  it('gives "Forgot your password?" a 44 dp row, not the words alone', async () => {
    await renderWithProviders(<SignIn />);
    const link = screen.getByRole('link', { name: 'Forgot your password?' });
    expect(link.props.className).toContain('min-h-11');
  });

  it('opens the reset request with what was typed', async () => {
    await renderWithProviders(<SignIn />);
    await type('Email', ' ana@example.com ');
    await fireEvent.press(screen.getByText('Forgot your password?'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(auth)/forgot-password',
      params: { email: 'ana@example.com' },
    });
  });
});

describe('sign-up', () => {
  const fill = async (name: string, password: string) => {
    await type('Name', name);
    await type('Email', 'Ana@Example.com');
    await type('Password', password);
    await type('Confirm password', password);
    await fireEvent.press(screen.getByRole('checkbox'));
  };
  const create = () => fireEvent.press(screen.getByRole('button', { name: 'Create account' }));

  // The server takes 8–128; the form used to accept 6.
  it('holds a 7-character password back, with the rule in words', async () => {
    await renderWithProviders(<SignUp />);
    await fill('Ana', '1234567');
    await create();
    expect(await screen.findByText('Password needs at least 8 characters.')).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('holds a name the server would refuse back, under the name', async () => {
    await renderWithProviders(<SignUp />);
    await fill('Deals at cheap.shop', 'correct horse');
    await create();
    expect(
      await screen.findByText(
        'Enter just your name, with no links, email addresses or special symbols.',
      ),
    ).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it('sends the normalized address and moves on to confirming it', async () => {
    mockSignUp.mockResolvedValue({ needsVerification: true });
    await renderWithProviders(<SignUp />);
    await fill('Ana', 'correct horse');
    await create();
    expect(mockSignUp).toHaveBeenCalledWith('ana@example.com', 'correct horse', 'Ana');
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/(auth)/sign-in',
      params: { email: 'ana@example.com', verify: '1' },
    });
  });

  it("shows the server's name refusal in the person's language", async () => {
    mockSignUp.mockRejectedValue(
      new AuthRejectedError(400, 'NAME_TOO_LONG', 'invalid name: too_long', null),
    );
    await renderWithProviders(<SignUp />);
    await fill('Ana', 'correct horse');
    await create();
    expect(await screen.findByText('Name must be at most 100 characters.')).toBeTruthy();
    expect(mockCapture).not.toHaveBeenCalled();
  });
});

describe('forgot password', () => {
  it('asks once, answers the same whatever the address, and waits before the next', async () => {
    mockParams = { email: 'ana@example.com' };
    mockResetLink.mockResolvedValue();
    await renderWithProviders(<ForgotPassword />);
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));
    expect(mockResetLink).toHaveBeenCalledWith('ana@example.com', 'en');
    expect(
      await screen.findByText(
        'If an account exists for that email, a reset link is on its way. Choose your new password on the page it opens, then sign in here with it.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send a new link in 1:00' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send a new link in 1:00' }));
    expect(mockResetLink).toHaveBeenCalledTimes(1);
  });

  it('refuses a malformed address before asking', async () => {
    await renderWithProviders(<ForgotPassword />);
    await type('Email', 'ana');
    await fireEvent.press(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Enter a valid email.')).toBeTruthy();
    expect(mockResetLink).not.toHaveBeenCalled();
  });
});
