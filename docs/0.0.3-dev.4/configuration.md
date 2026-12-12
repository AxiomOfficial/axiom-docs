# Configuration reference

This is the complete schema-2 application configuration surface for 0.0.3-dev.4.
Keys are TOML, case-sensitive; unknown keys fail. `.ax` declares capabilities and
security contracts. TOML selects providers/settings and cannot grant permissions.
New standard projects explicitly select SQLite/native plus internal services;
missing old configuration retains compatibility defaults, not automatic conversion.

## Profiles, resolution and private values

Resolution: defaults → base TOML → `profiles.<profile>` overlay → local dotenv →
process environment → supported CLI overrides. Environment overrides apply to the
recognized runtime values below, not to arbitrary provider keys. Change
`database.driver` or `mail.driver` through TOML/profile overlays, not an invented
environment variable. `${UPPERCASE_NAME}` must occupy the entire string value;
no interpolation inside URLs, shell expansion or command execution is supported.

| Profile | Local files | Default commands |
|---|---|---|
| `development` | `.env`, then `.env.development` | `dev`, `run --local`, `doctor` |
| `testing` | `.env.testing` only | `test`; synthetic fixtures, no automatic worker |
| `production` | None | `build`, `run`, direct server, `migrate`, `identity` |

`--profile` selects a profile only on commands that expose it (`COMMAND --help`).
`dev` always uses development; JSON tests use testing; `run --local` uses development.
`AXIOM_PROFILE` selects a direct server profile; `AXIOM_CONFIG` selects its config
file. Otherwise the server searches for central config from its working directory.
CLI project commands load the application's own `axiom.config.toml`.

Do not commit `.env*` values except safe `.env.example`. Keep secret values out of
`.ax`, HTML, client assets and public files. Unused credentials are not resolved;
`check`/`build` validate config without requiring service credentials/connections.

## A small local configuration

```toml
version = 2
[app]
url = "http://localhost:3000"
[server]
bind = "127.0.0.1:3000"
[database]
driver = "sqlite"
path = "storage/database.sqlite"
[auth]
provider = "native"
[storage]
driver = "local"
path = "storage/files"
[mail]
driver = "log"
path = "storage/mail"
```

Identity is still optional and must be enabled in `.ax`. Native auth requires enabled identity; the provider is selected only here. SQLite is initialized when state is first
needed in development/testing, not for a static page. Production creation requires
approved migration; production native auth/mail requires actual SMTP delivery.

## All supported keys

Defaults below describe schema-2 resolution/new scaffold where stated. An em dash
means optional/no fixed value. Relative private paths resolve against the project
root. Sizes are bytes; retention/lifetime/shutdown fields are seconds; polling and
HTTP timeouts are milliseconds. Do not add illustrative `[session]` fields: session
storage is already the application DB and no separate section exists.

### Root, application, server and build

| Key | Type / default | Allowed meaning |
|---|---|---|
| `version` | integer; new scaffold `2` | `2` for this workflow; `1` is legacy compatibility |
| `app.url` | string; dev fallback `http://localhost:3000` | Exact public origin, no path/query/credentials; production HTTPS |
| `server.bind` | string; `127.0.0.1:3000` development | IP:port; production scaffold `0.0.0.0:3000` |
| `build.output` | string; `dist` | Nonempty build-output directory; CLI `--output` overrides |

### Database and named connections

| Key | Type / default | Allowed meaning |
|---|---|---|
| `database.driver` | string; scaffold `sqlite` (legacy fallback `postgresql`) | `sqlite`, `postgresql`, `mysql` with documented capability limits |
| `database.path` | string; SQLite fallback `storage/database.sqlite` | Private local SQLite file, separate from public/project root |
| `database.connection` | string; `local` | Name of external connection to select |
| `database.connections.NAME.url` | string; — | Complete runtime URL or `${DATABASE_URL}` |
| `database.connections.NAME.migration_url` | string; — | Complete separate owner URL or `${MIGRATION_DATABASE_URL}` |
| `database.connections.NAME.managed` | boolean; `false` | Legacy schema-1 service management; leave false in schema 2 |

Example selecting an external PostgreSQL database (merge into existing TOML;
do not declare the same section twice):

```toml
[database]
driver = "postgresql"
connection = "development"
[database.connections.development]
managed = false
url = "${DATABASE_URL}"
migration_url = "${MIGRATION_DATABASE_URL}"
```

Private `.env.development` values would be complete URLs such as
`DATABASE_URL=postgres://runtime_login:CHANGE_ME@localhost:5432/my_app` and a
separate owner URL. Use an appropriately provisioned runtime role, not the owner.
For MySQL choose `mysql` and a `mysql://...` URL. Production MySQL requires
`ssl-mode=verify_identity` plus trusted CA settings supported by the SQL driver.
Changing provider never migrates data. External DBs are supplied by the developer.

### Authentication

| Key | Type / default | Allowed meaning |
|---|---|---|
| `auth.provider` | string; scaffold `native`, legacy fallback `oidc` | `native` with enabled identity, or PostgreSQL `oidc` |
| `auth.managed` | boolean; `false` | Legacy management; leave false in schema 2 |
| `auth.issuer` | string; — | Exact OIDC issuer URL when OIDC is selected |
| `auth.client_id` | string; — | Registered OIDC client ID |
| `auth.client_secret` | string; — | Optional OIDC confidential-client secret/reference |
| `auth.dns_override` | string; — | Development-only OIDC connectivity override; never production |
| `auth.session_max_seconds` | integer; — | 60–31536000; only shortens `.ax` session lifetime |
| `auth.reset_page` | string; `/reset` fallback | Native reset-link page, local absolute path |
| `auth.verification_page` | string; `/verify` fallback | Native email-verification page, local absolute path |
| `auth.email_change_page` | string; `/confirm-email` fallback | Native email-confirmation page; use a local absolute path |

Do not use query/fragment/external URLs for token page configuration. Generic
protected-route links and default native login destinations use `/login`; preserve
that route/alias when authoring other login URLs. Public registration/roles belong
in `.ax`: `registration public;`, `invitationOnly;` or `disabled;` (each prefixed by `registration`).
Do not add an `auth.enabled` or registration TOML setting. OIDC remains external
credential entry and PostgreSQL-only. Native needs no OIDC configuration.

### Storage and verification

| Key | Type / default | Allowed meaning |
|---|---|---|
| `storage.driver` | string; schema 2 `local` | `local` or `s3` when assets are declared |
| `storage.path` | string; scaffold `storage/files` | Private local file directory |
| `storage.endpoint` | string; — | S3-compatible endpoint; production HTTPS |
| `storage.region` | string; `us-east-1` fallback | S3 region |
| `storage.bucket` | string; — | Private S3 bucket |
| `storage.access_key` | string; — | S3 credential/reference |
| `storage.secret_key` | string; — | S3 secret/reference |
| `scanner.driver` | string; `clamav` | Required ClamAV provider for any malware-required asset |
| `scanner.address` | string; — | Reachable ClamAV host:port |
| `scanner.managed` | boolean; `false` | Legacy management; leave false in schema 2 |

No scanner connection is needed when all assets explicitly use `basic` or
`structural` validation. There is no `scanner.disabled`/`verification=false` bypass.
Verification requirements are `.ax` asset contracts; structural image support is
PNG/JPEG/WebP/GIF. Unsupported structural requirements fail explicitly.
Local production storage is supported in schema 2, with private OS ownership.

### Upload and decoding resource limits

Provider-neutral application acceptance/verification is described in
[uploads and registration](uploads-and-registration.md). These are operational
caps and cannot loosen an application's declared maxSize or verification policy.

| Key | Type / default | Allowed meaning |
|---|---|---|
| `uploads.max_file_bytes` | integer; `2147483648` | Effective per-file transfer cap; positive, within signed-64-bit DB/platform limits |
| `uploads.max_spool_bytes` | integer; `4294967296` | Shared per-process private staging bytes; >= max_file_bytes |
| `uploads.max_concurrent_transfers` | integer; `4` | 1–64 uploads/downloads |
| `uploads.max_concurrent_verifications` | integer; `2` | 1–64 blocking validators |
| `uploads.upload_timeout_seconds` | integer; `300` | 1–86400; network transfer and S3/snapshot deadlines |
| `uploads.verification_timeout_seconds` | integer; `120` | 1–86400; decoder/text validation and scanner deadlines |
| `uploads.max_image_width` | integer; `16384` | Positive decoded width bound |
| `uploads.max_image_height` | integer; `16384` | Positive decoded height bound |
| `uploads.max_decoded_bytes` | integer; `134217728` | Positive image output/cumulative frame budget (minimum 4), within platform allocation limits |
| `uploads.max_image_frames` | integer; `100` | 1–10000 animation frames |
| `uploads.temp_path` | string; `storage/uploads` | Private transfer staging directory, never public |

There is no fixed 8 MiB structural input ceiling. Library internal allocations
are best-effort bounded; decoded bytes are not a total process-memory guarantee.
See the focused guide for cancellation, filesystem, provider and guest limits.

### Mail

| Key | Type / default | Allowed meaning |
|---|---|---|
| `mail.driver` | string; schema 2 `log` | `log` local capture or `smtp`; production mail requires SMTP |
| `mail.path` | string; `storage/mail` fallback | Private log-provider capture directory |
| `mail.from` | string; log fallback `AXIOM <noreply@localhost.invalid>` | Sender; real SMTP needs explicit valid sender |
| `mail.max_messages` | integer; `500` | 1–10000 retained local messages |
| `mail.max_bytes` | integer; `16777216` | 65536–1073741824 retained local bytes |
| `mail.retention_seconds` | integer; `604800` | 60–31536000; expired captures reclaimed on capture |
| `mail.host` | string; — | SMTP hostname |
| `mail.max_message_bytes` | integer; 1048576 | 1024–4194304 combined text/HTML bytes; provider and mailbox capacity may be lower |
| `mail.port` | integer; mode-dependent | Default 1025 for local plaintext, 465 implicit TLS, 587 STARTTLS |
| `mail.tls` | string; `auto` | `auto`, `implicit`, `starttls`, local-only `none` |
| `mail.username` | string; — | Optional SMTP username |
| `mail.password` | string; — | Required if SMTP username is configured |
| `mail.managed` | boolean; `false` | Legacy management; leave false in schema 2 |

`auto` selects plaintext locally and implicit TLS in production; set `starttls`
explicitly for port 587. Local capture never delivers messages externally and is
rejected as an active production mail provider. A full unexpired mailbox leaves
work pending; it does not silently discard new recovery mail.

### Cache, queue and diagnostics

| Key | Type / default | Allowed meaning |
|---|---|---|
| `cache.driver` | string; `memory` | Only implemented cache provider |
| `cache.max_entries` | integer; `512` | 0–16384; zero disables |
| `cache.lifetime_seconds` | integer; `60` | 0–3600; zero disables |
| `queue.driver` | string; `database` | Same application DB durable outbox |
| `queue.worker` | string; `internal` | Only implemented worker mode |
| `queue.poll_interval_ms` | integer; `2000` | 500–30000 |
| `queue.shutdown_timeout_seconds` | integer; `30` | 1–120; bounded current-effect drain |
| `logging.driver` | string; scaffold `local`, production overlay `stderr` | `local`, `stderr`, `none` |
| `logging.path` | string; `storage/logs` fallback | Private local diagnostics directory |
| `logging.max_bytes` | integer; `1048576` | 4096–16777216 per local log |
| `logging.retained_files` | integer; `3` | 1–10 retained local files |

There is no implemented Redis, external session server or external queue driver.
Stopping a worker does not drain all pending jobs. Uncertain external outcomes need
reconciliation. Diagnostics are redacted events, not full performance telemetry.

### Integration policy and test isolation

| Key | Type / default | Allowed meaning |
|---|---|---|
| `integrations.secrets.NAME` | string; — | Map a declared uppercase bearer name to a private `${ENV_NAME}` value |
| `integrations.allow_development_delivery` | boolean; `false` | Opt into actual external effects during development |
| `integrations.allow_http_delivery` | boolean; schema 2 `false` | Explicit HTTP-effect gate; local capture is independent |
| `testing.database_url` | string; — | Explicit dedicated external test runtime URL/reference |
| `testing.migration_url` | string; — | Explicit test owner URL/reference, separate from live service |
| `testing.allow_create_database` | boolean; `false` | Required opt-in for unique external test DB creation/removal |
| `testing.origin` | string; `http://localhost:3000` | Loopback HTTP origin with no path/query/credentials |
| `testing.managed_services` | boolean; `false` | Legacy schema 1 only; true rejected in schema 2 |

SQLite tests use temporary private databases with no external test URLs. External
PostgreSQL/MySQL tests ignore live DATABASE_URL/MIGRATION_DATABASE_URL and use only
the explicit testing service. The owner needs create/drop rights for isolated DBs;
MySQL also creates/removes a restricted fixture user. The supplied base DB is not
migrated or wiped. Test workers do not deliver effects automatically.

### Profile overlays and legacy-only controls

Any supported section can be overridden under `profiles.development`,
`profiles.testing`, `profiles.production`, using the same keys. Unknown profile names
fail. Example (merge with existing production sections rather than duplicate them):

```toml
[profiles.production.app]
url = "${AXIOM_ORIGIN}"
[profiles.production.server]
bind = "0.0.0.0:3000"
[profiles.production.mail]
driver = "smtp"
host = "${SMTP_HOST}"
from = "${SMTP_FROM}"
tls = "starttls"
port = 587
[profiles.production.logging]
driver = "stderr"
```

Legacy schema-1 accepts `development.auto_setup`, `development.auto_start_services`,
`development.auto_initialise_database`, `development.auto_safe_migrations` (booleans, false by default),
and `development.service_port_base` (optional integer port). Schema 2 rejects
managed auto-setup/start/initialization flags and `testing.managed_services=true`;
`auto_safe_migrations` is not a schema-2 startup migration mechanism. Leave these
legacy controls unset/false in new apps. They are not a way to provision cloud
providers or bypass explicit migration approval.

## Recognized runtime environment names

Use complete private values; config can also reference your own uppercase secret
names without making them a new config key.

| Environment | Purpose |
|---|---|
| `AXIOM_ORIGIN`, `AXIOM_BIND` | Public origin/listen address; supported command overrides win |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL` | Selected runtime/owner connection; ignored as live targets by test isolation |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Active OIDC provider values |
| `AXIOM_OIDC_DNS` | Development-only OIDC connectivity override |
| `AXIOM_STORAGE_DIR` | Private local storage directory |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Active S3 provider values |
| `CLAMAV_ADDRESS` | Required malware scanner address |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USERNAME`, `SMTP_PASSWORD` | Active SMTP values |
| `AXIOM_MAIL_DIR` | Private capture directory override |
| `AXIOM_CONFIG`, `AXIOM_PROFILE` | Direct-server central config/profile selection |
| `AXIOM_DEVELOPMENT=1` | Legacy direct-server development switch; never production |

Provider/limit settings without a documented environment override stay in TOML.
See `axiom COMMAND --help` for CLI options and [services](services.md) for which
credentials are actually required by each active capability.
