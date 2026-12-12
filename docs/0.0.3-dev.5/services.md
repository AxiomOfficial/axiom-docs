# Available application services

Declare capabilities/contracts in `.ax`; choose operational providers in
`axiom.config.toml`. Configuration cannot add roles, bypass ownership or downgrade
an application's malware requirement. Unused services do not need credentials or
attempt connections. All supported keys are in the [configuration reference](configuration.md).

| Service | Supported choices | Default in a new standard schema-2 app |
|---|---|---|
| Database | SQLite, PostgreSQL, MySQL 8.4/InnoDB | SQLite when state is needed |
| Authentication | Native; OIDC with PostgreSQL | Native provider selected; identity off in public starter |
| Sessions | Opaque server sessions in the selected DB | No Redis/JWT session server required |
| Cache | Bounded in-process memory derivation cache | 512 entries, 60 seconds |
| Files | Private local filesystem; S3-compatible storage | Local, metadata in selected DB |
| Validation | Configurable PNG/JPEG/WebP/GIF structural decode; basic and mandatory ClamAV policies | Existing/default assets require malware verification |
| Mail | Private local `log` capture; SMTP | Local capture in development/testing |
| Background work | Durable DB outbox and internal leased worker | Same process, no queue server |
| Diagnostics | Local bounded logs, stderr, none | Local in development, stderr production overlay |
| Third-party integrations | Declared checked HTTP/mail effects; trusted browser libraries | External development delivery disabled |

## Databases and their boundaries

SQLite requires no server/account/credentials. Stateful development initializes a
new framework-owned private file and receipt; static apps create no database.
Unowned files and schema mismatches are rejected without conversion. Keep the DB,
WAL, receipt and auth mail key private and back them up consistently. Production
initialization is an explicit approved migration. Use local writable disk and a
single deployment; do not share a SQLite file across network/multi-writer servers.

PostgreSQL requires a supplied server, a separately privileged migration owner
and restricted runtime account. The runtime role is `axiom_runtime`; the operator
must provision it and give runtime credentials a login that uses its grants. Use
an initial migration in an empty dedicated application DB. PostgreSQL retains
FORCE RLS in addition to checked action execution; runtime credentials must not own
the schema or bypass RLS. Managed Docker provisioning is not a schema-2 feature.

MySQL requires a supplied reachable MySQL 8.4 service, InnoDB, a separate schema
owner and CRUD-only runtime grants. It rejects elevated runtime credentials.
Production connections require verified TLS (`ssl-mode=verify_identity` and trusted
CA configuration). MySQL DDL commits implicitly: stop writers/back up before
migration and investigate partial failures. AXIOM never silently moves data when
you change a provider string.

SQLite/MySQL enforce authorization through checked runtime execution, parameters,
current identity, tenant/row/field/reference checks and physical constraints. A
trusted DB/file operator is outside that boundary. This is not an independent
PostgreSQL-style RLS defense. Portable writes serialize through a global guard and
cache invalidation uses a global revision. Portable workflows/arithmetic SQL
predicates and OIDC are rejected; User/Membership references are self/current
membership only. All three providers support reviewed up/down proposal files, custom operator SQL,
forward history and explicit rollback. Automatic planning remains conservative:
nullable non-reference additions and compatible policy/metadata changes. See
[database migrations](database-migrations.md) for boundaries and recovery.

## Native authentication and sessions

Use `axiom create new-directory --auth` for ordinary editable auth pages. To enable
existing projects, declare identity/roles/registration, select native in config and author
forms/pages as shown in the [tutorial](customer-feature.md). There is no command
that safely merges auth files into an existing clone automatically.

Invitations are the default. With an initialized development DB:

```sh
axiom identity invite --profile development --email person@example.test --role member
axiom mail list
axiom mail show --id MESSAGE_UUID
```

The invited user opens `/forgot` to prove mailbox ownership and set a password;
inviting does not send mail automatically. Explicit public registration uses
`registration public;` in `.ax`; `invitationOnly` and `disabled` are also supported.
The sole non-operator role is inferred; select `registrationRole` if ambiguous.
See [registration policies](uploads-and-registration.md). Never grant an operator role through signup.
Operator commands default to production; use `--profile development` deliberately.
External DB operator commands need owner credentials; SQLite uses private file/OS
ownership. Memberships are managed with identity `tenant`, `join`, `leave`.

The native actions implement register, verify/resend, login/logout, forgotten/reset
password, password change, confirmed email change, deactivate, revoke-all, tenant
selection and individual session revocation. Operators use `identity activate` to
reactivate an account. Passwords use salted Argon2id; session IDs/tokens are opaque
and hashed at rest, with CSRF/Origin checks, expiry, persistent rate limits and
session rotation/revocation. Add ingress per-client abuse limits for internet use.
No MFA/passkeys/social login or idle-session timeout is implemented.

GET `/auth/state` establishes/reuses prelogin state and returns CSRF/current user;
GET `/auth/sessions` lists non-replayable display IDs. GET `/auth/tenants` lists
active own memberships, and `/tenants` is an optional selector. POST
`/auth/{action}` accepts JSON or a form, matching Origin, cookies and `csrf`:

| Action | Business fields (plus `csrf`, optional local `redirect`) |
|---|---|
| `register`, `login` | `email`, `password` |
| `forgot`, `resend` | `email` |
| `verify`, `email-confirm` | `token` |
| `reset` | `token`, `new_password` |
| `password` | `password`, `new_password` |
| `email` | `password`, `email` |
| `deactivate` | `password` |
| `revoke`, `logout` | No business fields |
| `tenant` | `tenant` UUID; must be an existing active membership |
| `revoke-session` | `session_id` display ID owned by current user |

Unknown fields are rejected. Email/registration/recovery responses are intentionally
generic. Password/reset/email/account changes revoke sessions as appropriate;
roles and memberships remain authoritative in the DB, never browser fields.
Recovery outbox contents are encrypted with `storage/auth/mail.key`. Preserve that
key with DB backups: missing/replaced keys fail startup rather than discarding jobs.
Local captured mail contains private plaintext links; it is privileged developer data.

OIDC is optional on PostgreSQL: configure exact issuer/client, invite the matching
provider subject with `identity invite --issuer ... --subject ...`, and let the
provider own credential entry. Provider role/email claims do not grant app roles.

## Files: public resources versus private uploads

`public/` is always public, embedded at build time and served at `/public/...`.
Supported static extensions: png/jpg/jpeg/webp/gif/svg/ico/woff/woff2/css/txt.
Budgets: 2 MiB/file, 16 MiB total, 256 files. Do not put user uploads or secrets there.

Managed uploads declare their owner and verification contract:

```axiom
asset Photo on Customer {
  allow [member];read [member];accepts [png,jpeg];
  maxSize 1048576;quota 10485760;retention 31536000;
  verification structural;
}
```

The owner entity and read/update policies must exist. Bind `ax-upload="Photo"` to
an authorized Customer row with an input named `file`. `data photos Photo
[filename,url,size,content_type,owner];` is a read-only approved/unexpired projection.
On an owner detail route the binding is restricted to that owner. Downloads use
protected `/files/{id}`; they recheck authority/checksum and use restrictive headers.
POST there with CSRF deletes the owned file; custom JS can call it then `refresh()`.
Remove tracked attachments before deleting the owner.

Structural policies decode PNG/JPEG/WebP/GIF with configurable input, dimensions,
decoded bytes, animation frame count, deadlines and concurrency. There is no fixed
8 MiB input ceiling. `verification basic;` explicitly requires basic acceptance
without structural or antivirus guarantees; `basicAndMalware` adds mandatory ClamAV.
`structuralAndMalware` requires both; `malware` (the legacy/default) still requires
ClamAV. Accepted formats also include HEIC/PDF/MP4/ZIP/CSV/TXT/BIN, with the precise
basic checks and unsupported structural guarantees listed in the
[upload guide](uploads-and-registration.md). Unsupported requirements fail
compilation. Scanner errors/limits fail closed in quarantine; configuration cannot
change a required scan to optional. Anonymous guest uploads remain unsupported.

Local files use private paths, safe identifiers, no traversal/symlink/hardlink
escape, quotas and cleanup. S3 needs explicit endpoint/bucket/credentials; private
metadata and authorization remain in the application DB. No public bucket URL
replaces application authorization. Unsupported asset/backend combinations fail.

## Mail and third-party effects

```axiom
effect CustomerAdded {
  mail;to "team@example.test";subject "Customer added";
  body "A customer was created. Open the application to review it.";
  attempts 3;
}
```

Add `emit CustomerAdded;` to a create/update transition. The checked mail contract
is queued in the same transaction; a rollback publishes no job. The worker runs
after commit. Local `log` writes private captured messages, never sends them, and
`axiom mail list/show` and the separate loopback-only `axiom mail inbox` tool inspect it. No mailbox route is mounted on the application.
SMTP indicates relay acceptance, not guaranteed final delivery. Mail templates
support typed plaintext and checked HTML templates; see [mail and templates](mail-and-templates.md).

Parameterized contracts can be emitted from PostgreSQL workflows; ordinary transitions also support typed mail arguments on all databases:

```axiom
effect SendNotice {
  input recipient:email;input title:text(1,200);input content:text(1,1000);
  mail;to input.recipient;subject input.title;body input.content;attempts 3;
}
effect RequestIntent {
  input amount:integer;output reference:text(1,80);
  http;url "https://provider.example.test/intents";method "POST";
  bearer "PROVIDER_TOKEN";timeout 5000;maxResponse 65536;
  idempotency true;attempts 3;
}
```

These are adapter contracts, not actual provider accounts. Supply a real endpoint
with its expected protocol and secret mapping, then emit the declared inputs.
HTTP methods: GET/POST/PUT/PATCH/DELETE; GET sends query values, others JSON. URLs
are fixed, redirects/proxies disabled, production requires HTTPS/public resolved
addresses. Timeout 100–30000 ms; response 1–1048576 bytes; attempts 1–10.
Outputs are flat checked JSON persisted on the job; they do not automatically
change entities. There is no arbitrary server code/network/SQL escape hatch.

The durable worker uses leases, bounded retries/backoff and explicit ambiguous
outcomes. An external provider may accept a request just before a crash; unknown
outcomes require reconciliation. `idempotency true` asserts provider support, not
exactly-once delivery. External development effects need explicit delivery opt-in;
private local capture does not. HTTP delivery is separately gated in schema 2.
Built-in `/effects` and `/audit` operator HTML panels are PostgreSQL-only.

## Cache, logs and unavailable providers

The derivation cache validates current identity and database revisions; it is not
a general arbitrary application cache. Each process has its own bounded memory.
No Redis provider is implemented. Logs use a closed redacted event vocabulary;
authoritative business/auth audits remain in the DB. Supervisor log retention is
your responsibility with stderr. No cloud service auto-provisioner, public mailbox,
external queue provider or privileged plug-in loader is included.
