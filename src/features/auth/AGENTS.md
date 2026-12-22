# Sign-in and sign-up (`src/features/auth/`)

Read with the root `AGENTS.md`. The server is metrifitness.com's Better Auth (`lib/auth/server.ts`
there), and these rules mirror it: change both sides together.

- Check what the server enforces before the request, so a refusal reads in the person's language
  under its field. `display-name.ts` copies the web's `lib/auth/display-name.ts`, and
  `PASSWORD_MIN`/`PASSWORD_MAX` its `PASSWORD_LENGTH`. Each copy keeps the server's test cases.
- Map every refusal to a field and a translated message (`authErrorProblem`), offline and 429
  included. The server's own message is English and never shown.
- A 429 says how long to wait: read it from the headers (`readRetryAfter`), since the client's error
  carries only the body. The limits are per IP and small (one app sign-up an hour, three
  verification or reset emails), so a button that answered every tap would burn them.
- Only a 5xx or an unexpected failure reaches `captureError` (`isExpectedRefusal`). `captcha_failed`
  does too: the app skips the captcha, so it means the server no longer recognises the app.
- No copy says whether an account exists. The server answers sign-up, resend and reset the same
  either way, so the screens say "if…".
- Signing in to an unconfirmed account sends no email, so the sign-in screen offers a new link
  (`VerifyEmailNotice`).
- A reset is finished on metrifitness.com (`resetPasswordPath`): those web paths stay, or redirect.
- Send every address through `normalizeEmail`.
