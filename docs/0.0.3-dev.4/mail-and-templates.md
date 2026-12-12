# Branded mail and reusable templates

Application authors control email content, subject, HTML/text design, sender and
reply-to. `axiom.config.toml` selects private capture or SMTP and holds secret
references; the framework creates tokens and owns validation/encryption/durable
queue execution. Templates cannot read arbitrary files, credentials or databases.

## A reusable template

```axiom
component EmailLayout {
  prop title:text;
  html {
    <main><h1>{{props.title}}</h1><ax-slot></ax-slot></main>
  }
}
email WelcomeEmail {
  input name:text(1,120);
  subject "Welcome, " + input.name;
  text "Thank you for joining us, " + input.name;
  from "Gather <hello@example.test>";
  replyTo "support@example.test";
  html {
    <ax-use component="EmailLayout" title="Welcome to Gather">
      <p>Hello {{input.name}}. We are glad you are here.</p>
    </ax-use>
  }
}
```

`input` fields declare the typed rendering contract; up to 64 inputs are supported.
`subject` is required and renders to at most 200 bytes without header controls.
`text` is optional; its fallback is the rendered subject for application emails.
Supply a real plain-text alternative for accessibility and non-HTML clients.
`from` and `replyTo` are optional literal mailboxes. Omitted from uses mail.from;
an SMTP provider may restrict/replace sender identities. No dynamic header values
or newline injection is accepted.

Replace the HTML block with `template "emails/welcome.ax.html";` for an external
file containing the same markup. Both paths use the HTML5 loader and checked UI
tree. Pure components/layouts/slots and typed conditions work. Browser/auth/action/
upload directives and client modules do not execute in an email. Text and dynamic
attributes are escaped. Use absolute HTTPS links in real mail; development can
render HTTP links. JavaScript/data/credentialed unsafe links are rejected.

Trusted literal email CSS can use style attributes/style blocks; interpolated CSS
is rejected. Browser page templates retain their separate CSP/attribute rules.
Scalar lists are typed and bounded, for example `input items:list text(1,120) limit 20;`.
Iterate with `<li ax-each="item in input.items">{{item.value}}</li>`. List limits
are 1–10000 (default 1000); item types and the overall message/node budget still
apply. Nested list templates and file attachments remain unsupported.

## Transactional application mail

```axiom
effect SendWelcome {
  input recipient:email;
  input name:text(1,120);
  mail;
  to input.recipient;
  template WelcomeEmail;
  attempts 3;
}
```

Each template input must be present with a matching name/type/nullability on the
effect. Additional effect inputs can select recipients or provide other values.
Emit typed arguments explicitly from an ordinary transition on any database:
`emit SendWelcome {recipient input.email;name row.name;};`. Input expressions use
that transition's actual input projection; row expressions refer to the resulting
record (or the deleted record for delete effects). Field/role disclosure remains
checked. PostgreSQL workflows can also emit typed values with their existing
emit syntax. Scalar-list arguments can come from typed workflow inputs. Portable
workflows remain unsupported; use ordinary transitions for portable business mail.

The runtime validates arguments and renders bounded content before queueing it in
the business transaction. A rollback emits no job. Delivery retries use captured
content; they do not rerender a template against later data. Contract changes can
block older jobs for operator review, as with other effect changes. Retry attempts
are 1–10; SMTP relay acceptance is not proof the message reached a human inbox.
External outcomes can be ambiguous and need reconciliation.

## Native authentication templates

```axiom
email VerificationEmail {
  input verificationUrl:text;
  input appName:text;
  subject "Verify your " + input.appName + " account";
  text "Confirm your email at " + input.verificationUrl;
  from "Gather <hello@example.test>";
  html {
    <h1>Welcome to Gather</h1>
    <p>Confirm your email to unlock publishing.</p>
    <a href="{{input.verificationUrl}}">Confirm email</a>
  }
}
identity {
  enabled true;roles [host];registration public;
  emailVerification optional;
  verificationEmail VerificationEmail;
}
```

Keep identity at the root app. Email/layout definitions may be inline or imported
modules; namespaced references are explicit. Configure the native provider. A
hook can declare only the framework variables available for that event:

| Hook | Queued when | URL variable |
|---|---|---|
| verificationEmail | Successful new public account requiring/allowing verification, or resend | verificationUrl |
| recoveryEmail | Forgotten-password request for a known active account | resetUrl |
| emailChangeEmail | Authenticated request to confirm a new address | confirmationUrl |
| welcomeEmail | Successful public account creation, if configured | No token URL |
| passwordChangedEmail | Password change or successful reset, if configured | No token URL |
| invitationEmail | Operator native invitation, if configured | resetUrl |
| securityEmail | Login/logout, verification/reset/email confirmation, account/security changes and tenant/session operations, if configured | No token URL |

All events can declare `email:email`, `appName:text`, `event:text` and `url:text`.
For token events url is the secure action URL; other notifications use the public
application origin. Token URLs are generated by the framework, not accepted from
registration requests. The template cannot change token purpose, destination,
expiry, user or validation rules. A purpose-specific URL variable is rejected on
the wrong event. Omitted hooks retain secure default confirmation/recovery emails;
welcome/security/password-change extra notifications are sent only when configured.

A template without text retains the framework's plain-text action URL alternative
for token messages. Native mail jobs encrypt rendered content and links; the
private key must accompany backups. Auth hooks queue inside their native action's
transaction. Operator invitation account creation commits before its optional
email queue step; a queue error states that the account already exists. Use recovery
or repair configuration, rather than overwriting an existing account/role.

## Local capture and capacity

```toml
[mail]
driver = "log"
path = "storage/mail"
from = "Gather <noreply@localhost.invalid>"
max_message_bytes = 1048576
max_messages = 500
max_bytes = 16777216
retention_seconds = 604800
```

`max_message_bytes` bounds combined text/HTML content, 1024–4194304 bytes within
the template rendering budget. The source/node/expansion limits still apply.
Mailbox max_bytes includes JSON framing/escaping, so its capacity must cover the
messages you want to retain. SMTP/provider limits may be lower. Capture is private
and development/testing only; production requires SMTP rather than pretending mail
was delivered. Store credentials in private environment references.

```sh
axiom mail list
axiom mail show --id MESSAGE_UUID
```

These commands reveal privileged private links; never expose their output through
application pages or commit captured messages. An accepted SMTP result means the
relay accepted the message. DNS/domain authorization, bounce handling, recipient
inbox placement and provider delivery webhooks are not managed by this contract.

## Preview and private browser inbox

```sh
# values.json contains a JSON object matching the chosen template inputs:
axiom mail preview --template WelcomeEmail --data values.json
# An explicit development tool, separate from application routes:
axiom mail inbox --bind 127.0.0.1:3025
```

Preview returns subject/text/HTML/header JSON without sending or queueing a message
and without connecting to a database/SMTP server. Input JSON is limited to 64 KiB.
The selected profile's message limit and URL restrictions apply.
The inbox command prints a private fragment-capability URL. Open that URL locally;
the key is exchanged for an HttpOnly SameSite cookie and removed from browser
history. APIs require this capability. HTML previews run in a sandbox with scripts,
forms, remote images and top-level navigation blocked. Plain text can be copied
for opening a confirmation link in your app. Refresh lists newly captured mail.

Only development/testing log capture and loopback binds are permitted. There is
no production mail inbox route or unauthenticated application mailbox. Keep the
printed URL private; Ctrl-C terminates the tool and invalidates its session.
