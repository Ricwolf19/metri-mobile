# Sign-in and sign-up (`src/features/auth/`)

The server is metrifitness.com's Better Auth (the web's `lib/auth/server.ts`). These rules mirror it, so
change both sides together.

- **What the server enforces is checked before the request**, so a refusal reads in the person's language
  under its field. `display-name.ts` copies the web's `lib/auth/display-name.ts`, and the password bounds
  the web's `lib/auth/password.ts`. Each copy keeps the server's test cases.
- **A new server error code gets its field and words in `auth-errors.ts`.** The server's English is never
  shown.
- **No copy says whether an account exists.** Sign-up, resend and reset answer the same either way, so
  the screens say "if…".
- **The server's limits are per IP and small**, so a button that sends an email goes through
  `useCooldown`.
- Signing in to an unconfirmed account sends no email, so the sign-in screen offers a new link.
- A reset is finished on the website (`resetPasswordPath`): that path stays there, or redirects.
- Every address goes through `normalizeEmail`.
