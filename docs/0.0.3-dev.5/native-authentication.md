# Native authentication reference

This reference describes the current 0.0.3-dev.5 source update. Older archives can
contain a different parser. Native authentication runs on SQLite, MySQL and
PostgreSQL; OIDC remains a separately configured PostgreSQL adapter.

## Capability declaration and configuration

```axiom
identity {
  enabled true;
  roles [member,operator];operators [operator];
  session 86400;
  registration public;
  emailVerification required;
}
```

```toml
[auth]
provider = "native"
verification_page = "/verify"
reset_page = "/reset"
email_change_page = "/confirm-email"
```

| Property | Type/default | Meaning |
|---|---|---|
| `enabled` | boolean, false | Enable identity/session capabilities |
| `roles` | role list, member when enabled/omitted | Application roles; anonymous/authenticated are reserved |
| `operators` | role list, empty | Explicit operator capability, never universal row authority |
| `session` | seconds, 86400 | 60–31536000; operational session_max_seconds can shorten it |
| `registration` | public/invitationOnly/disabled, invitationOnly | Application self-registration policy |
| `registrationRole` | role, absent | Legacy public signup or explicit safe role for public with ambiguous roles |
| `emailVerification` | required/optional/disabled, required | Login/access requirement; stored verification remains truthful |
| `native` | legacy boolean, false | Accepted for compatibility; select the provider only in TOML |

In optional mode users can log in before confirmation. Protect a feature with
`require actor.emailVerified;` on a page/transition/workflow, or an entity policy
such as `update [member] owned owner where actor.emailVerified;`. Required mode
also refuses existing unverified native sessions. Disabled mode omits signup
verification and rejects verify/resend; password recovery and sensitive email
changes still require mailbox proof. It never falsely marks an unverified address
verified. `actor.emailVerified` is a trusted boolean, not a role/request parameter.
Use `auth.emailVerified` or `actor.emailVerified` in checked HTML. OIDC proof is not
inferred from arbitrary claims; these native verification modes reject OIDC config.

## Shared request and response contract

Each form below works inside an inline `html { ... }` block or an external
`.ax.html` template. Declare the containing page and enabled identity. The checked
binding supplies method/action/CSRF; do not add them yourself. Every operation has
an optional hidden `redirect`, default `/`, restricted to a local absolute path
(no scheme, //, backslash, control characters or fragment).

Forms submit POST /auth/OPERATION as URL-encoded fields. Non-reactive success is
303 to redirect. With reactive true the bridge requests JSON, handles errors,
rotates auth state and follows the redirect. JSON callers first GET /auth/state,
retain its HttpOnly cookie, then send csrf in the JSON body plus exact same-origin
Origin and application/json. Native action bodies are limited to 16 KiB. Unknown
JSON fields are rejected, including role/verified/tenant-authority claims.

JSON success is 200 with `ok`, `redirect` and a generic `message`. It does not prove
an address exists or that a public account was created. Errors are bounded text
with 400 invalid input, 401 unavailable credentials, 403 CSRF/authority/token policy,
409 disabled verification or conflict, 429 persistent rate limiting, and provider/
staging/database failures where applicable. Show data-ax-error and loading state;
do not infer authority from a success message or hidden UI. Current failures do
not provide a localized per-field error object.

Email addresses currently use ASCII validation and a 254-byte bound; passwords
are 12–1024 bytes. Argon2id hashes, not passwords, are persisted. Confirmation/reset
links contain a 64-character token in the fragment, expire in 30 minutes and bind
purpose, user, destination and credential generation. Tokens are single-use and
hashed in the DB; native mail jobs encrypt the plaintext link. Never put tokens in
query strings, analytics, logs or public storage. The browser bridge fills token
inputs from the fragment and removes it from history. Without JS, let the user
paste the token; a server cannot read URL fragments.

Auth pages enable the browser bridge with `reactive true;` or a client entry.
These controls need HTTPS, SMTP and private persistent key/storage in production.
Keep storage/auth/mail.key with backups; losing/replacing it blocks pending native
mail. Rate limits persist in the DB; add ingress per-client controls for internet
use. No MFA/passkeys/social-login/idle-session policy is implemented.

## Which pages must exist?

Headless native APIs require no fixed HTML page set. For a browser UI, provide
/login because protected-route links use it, and a private destination/account UI
appropriate to the app. /register is needed only if you offer signup. Provide
/verify for required/optional signup, /reset for recovery/invitations, and
/confirm-email if email changes are exposed, or configure the corresponding
local page paths above. /forgot, /check-email, /account, /tenants and session/error
pages are developer-authored UI, not mandatory framework filenames. Registration
policy does not automatically rewrite their explanatory text. Guest-only pages
can use guestRedirect. Protected pages use allow and optional require; page UI
never overrides entity/action authority.

Use axiom create NEW_PATH --auth for editable starter pages. Existing apps must
add/edit their own files; create does not merge or overwrite a clone.

## Operation fields

All operations accept optional `redirect`. All require framework-supplied CSRF
and Origin, even logout/recovery. Required fields below are in addition to CSRF.
Empty or invalid fields fail; account/session operations require an active session.

| Binding | Required fields | Optional business fields |
|---|---|---|
| `ax-auth="register"` | `email`, `password` | None |
| `ax-auth="login"` | `email`, `password` | None |
| `ax-auth="logout"` | None | None |
| `ax-auth="verify"` | `token` | None |
| `ax-auth="resend"` | `email` | None |
| `ax-auth="forgot"` | `email` | None |
| `ax-auth="reset"` | `token`, `new_password` | None |
| `ax-auth="password"` | `password`, `new_password` | None |
| `ax-auth="email"` | `password`, `email` | None |
| `ax-auth="email-confirm"` | `token` | None |
| `ax-auth="deactivate"` | `password` | None |
| `ax-auth="revoke"` | None | None |
| `ax-auth="revoke-session"` | `session_id` | None |
| `ax-auth="tenant"` | `tenant` | None |

## Registration

Public registration; invitationOnly returns the same generic response without creating an account. Disabled registration returns 403. Required/optional verification queue a confirmation; disabled verification does not. No role or verification flag is accepted from the browser.

```html
<form ax-auth="register">
  <label>Email<input name="email" type="email" required></label>
  <label>Password<input name="password" type="password" required minlength="12" maxlength="1024"></label>
  <input type="hidden" name="redirect" value="/">
  <button>Registration</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Login

Active native account with a valid password. Required verification rejects unverified accounts with 401; optional/disabled permit login. Success rotates the session and CSRF value; call /auth/state again before subsequent API writes.

```html
<form ax-auth="login">
  <label>Email<input name="email" type="email" required></label>
  <label>Password<input name="password" type="password" required minlength="12" maxlength="1024"></label>
  <input type="hidden" name="redirect" value="/">
  <button>Login</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Logout

An active session is revoked. The session cookie is cleared. No password is required; same-origin CSRF remains required.

```html
<form ax-auth="logout">
  <input type="hidden" name="redirect" value="/">
  <button>Logout</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Email verification

Guest or signed-in browser with valid CSRF and an unexpired verification token. Disabled verification returns 409. Success proves the current mailbox, consumes tokens, advances credential generation and revokes sessions; sign in again.

```html
<form ax-auth="verify">
  <label>Token<input name="token" type="text" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Email verification</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Resend verification

Guest or signed-in browser; valid active account queues a fresh verification link. Unknown addresses receive the same generic response. Disabled verification returns 409. New tokens replace previous tokens for that purpose.

```html
<form ax-auth="resend">
  <label>Email<input name="email" type="email" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Resend verification</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Forgotten password

Guest or signed-in browser; active known accounts receive a reset link, unknown addresses receive the same generic response. This also provisions a first password for an operator-invited account. Invitations do not automatically send email.

```html
<form ax-auth="forgot">
  <label>Email<input name="email" type="email" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Forgotten password</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Reset password

Valid reset token proves mailbox ownership. Success sets the password, marks the mailbox verified, consumes outstanding tokens and revokes all sessions. Sign in afterward; there is no automatic login.

```html
<form ax-auth="reset">
  <label>Token<input name="token" type="text" required></label>
  <label>New Password<input name="new_password" type="password" required minlength="12" maxlength="1024"></label>
  <input type="hidden" name="redirect" value="/">
  <button>Reset password</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Change password

Active session and correct current password. Updates the password and generation, revokes sessions and outstanding tokens. Sign in with the new password.

```html
<form ax-auth="password">
  <label>Password<input name="password" type="password" required minlength="12" maxlength="1024"></label>
  <label>New Password<input name="new_password" type="password" required minlength="12" maxlength="1024"></label>
  <input type="hidden" name="redirect" value="/">
  <button>Change password</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Request email change

Active session and correct current password. Sends confirmation to the proposed address. The stored email remains unchanged until confirmation. Confirmation remains necessary even with emailVerification disabled.

```html
<form ax-auth="email">
  <label>Password<input name="password" type="password" required minlength="12" maxlength="1024"></label>
  <label>Email<input name="email" type="email" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Request email change</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Confirm email change

A valid email-change token binds the destination and credential generation. Success changes the address, verifies it, consumes tokens and revokes sessions. An expired/replayed/stale token is rejected.

```html
<form ax-auth="email-confirm">
  <label>Token<input name="token" type="text" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Confirm email change</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Deactivate account

Active session and correct password. Deactivates the account and revokes sessions/tokens. This does not delete business data. Only an operator can reactivate the account.

```html
<form ax-auth="deactivate">
  <label>Password<input name="password" type="password" required minlength="12" maxlength="1024"></label>
  <input type="hidden" name="redirect" value="/">
  <button>Deactivate account</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Revoke all sessions

Active session, CSRF and Origin are required. No password field is required. Revokes every session and outstanding token; the caller signs out.

```html
<form ax-auth="revoke">
  <input type="hidden" name="redirect" value="/">
  <button>Revoke all sessions</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Revoke one session

Active session. Use an opaque id from GET /auth/sessions, not a cookie/hash/user-supplied arbitrary account id. Only a session belonging to the current user can be revoked; revoking the current one clears its cookie.

```html
<form ax-auth="revoke-session">
  <label>Session Id<input name="session_id" type="text" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Revoke one session</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## Switch tenant

Requires tenancy true and an authoritative active membership. Use a tenant UUID from GET /auth/tenants; browser fields cannot create memberships or assign roles. Success rotates session and CSRF state.

```html
<form ax-auth="tenant">
  <label>Tenant<input name="tenant" type="text" required></label>
  <input type="hidden" name="redirect" value="/">
  <button>Switch tenant</button>
  <p data-ax-error role="alert"></p><span data-ax-pending hidden>Working…</span>
</form>
```

## State, sessions and tenant discovery

GET /auth/state returns authenticated, csrf and (when signed in) user id/email/role/
tenant/emailVerified. GET /auth/sessions returns sessions with opaque ids and
current/expiry metadata. GET /auth/tenants returns current-user memberships when
tenancy is enabled. These routes do not expose password hashes, raw session
cookies, pending tokens or operator credentials. Re-read state after login,
tenant selection and revocation. Explicitly handle signed-in users who have not
selected a tenant yet; this is separate from email verification.

Operator account/tenant/invitation controls are documented in [services](services.md).
Account invitation does not send mail automatically. Auth email customization and
mail capability limits are documented separately; do not assume every proposed
email event is currently emitted.

## Branded authentication emails

Choose reusable email templates with verificationEmail, recoveryEmail,
emailChangeEmail, welcomeEmail, passwordChangedEmail, invitationEmail and
securityEmail. Hooks are native capabilities, while generic application mail
works independently of the identity provider. See [mail templates](mail-and-templates.md)
for typed variables, event timing, complete markup and delivery/preview limits.

## Authored native workspace chooser

With native auth and `tenancy true;`, an explicit `page "/tenants"` replaces the
default workspace chooser. If you omit it, the default chooser remains. OIDC
currently retains its own tenant flow; selecting it with an authored /tenants
page is rejected instead of silently ignoring that page.

A signed-in user may not yet have a selected tenant. That user has no scoped data
actor, so allow anonymous access to the chooser and guard its contents with
`auth.authenticated`. This does not make membership discovery or switching public:
GET /auth/tenants and POST /auth/tenant always validate the real session/membership.
Never grant general entity access based on the chooser's page allow list.

Add the following to an enabled native identity app with tenancy:

```axiom
component WorkspaceChooser {
  client {
    export default async function(element, props, api) {
      const select = element.querySelector('select');
      const button = element.querySelector('button');
      const message = element.querySelector('[data-membership-status]');
      try {
        const response = await fetch('/auth/tenants', {
          credentials: 'same-origin', signal: api.signal
        });
        if (!response.ok) throw new Error('Membership discovery failed');
        const data = await response.json();
        if (api.signal.aborted) return;
        for (const membership of data.memberships) {
          const option = document.createElement('option');
          option.value = membership.id;
          option.textContent = membership.name + ' (' + membership.role + ')';
          select.append(option);
        }
        select.disabled = data.memberships.length === 0;
        button.disabled = select.disabled;
        message.textContent = select.disabled ? 'No active workspaces. Contact your administrator.' : '';
      } catch (error) {
        if (!api.signal.aborted) message.textContent = 'Could not load workspaces. Refresh to retry.';
      }
    }
  }
  html {
    <section>
      <form ax-auth="tenant">
        <label>Workspace<select name="tenant" required disabled></select></label>
        <input type="hidden" name="redirect" value="/">
        <button disabled>Continue</button><p data-ax-error role="alert"></p>
      </form>
      <p data-membership-status role="status">Loading workspaces…</p>
    </section>
  }
}
page "/tenants" {
  title "Choose workspace";allow [anonymous,authenticated];
  html {
    <main>
      <h1>Choose your workspace</h1>
      <section ax-if="auth.authenticated"><ax-use component="WorkspaceChooser"></ax-use></section>
      <a ax-if="auth.authenticated==false" href="/login">Sign in</a>
    </main>
  }
}
```

Inline component clients enable the browser bridge automatically. Change the
markup, loading/error/empty messages, layout, styles and post-selection redirect
for your application. Populate membership options with textContent rather than
untrusted HTML. The framework-generated auth form retains CSRF, same-origin checks,
validated membership selection and session rotation. The API returns only active
memberships for the current user; it does not list all tenants.
