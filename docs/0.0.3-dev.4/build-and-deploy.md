# Test, build, deploy and update

## Check and test locally

```sh
axiom check
axiom test
axiom dev
```

`check` validates source/imports/templates/types/policies and configuration without
service connections. `test` loads sorted JSON files from `tests/` through the real
router with an isolated testing profile. SQLite uses private temporary storage;
external DBs require explicit dedicated test URLs/creation opt-in. Development and
production DB URLs are never test targets. No effect worker runs automatically.

A test file is a JSON array. `path` and `status` are required. Optional fields:
`method` (`GET`/`POST`), `contains`, `not_contains`, partial expected `json`, `actor`
(`name`, declared `role`, optional `tenant` label), business `input`, `save_as`,
versioned `record`, explicit UUID `key`. Mutation paths are `/actions/Name`.
`{"$result":"customer.id"}` binds a saved response field; `{id}` in a GET path
requires `record` naming a saved result. See the [complete tutorial](customer-feature.md).
Fixtures create synthetic users/sessions; they do not exercise real auth/provider
login, file chooser interactions, DOM updates or external delivery. Test those
separately in a browser and with your chosen provider. Use test-only addresses/data.

If developing inside the supplied Docker template, prefix commands with
`docker compose exec app`. Keep that container running for exec. Ordinary native
CLI work does not require Docker. The blank starter does not need external services.

## Compile a native application

```sh
# A local smoke build using development provider selection:
axiom build --profile development
# Stop dev before using the same port:
axiom run --local
# Or choose a separate matching origin/listen address:
axiom run --local --origin http://localhost:3010 --bind 127.0.0.1:3010
```

Build needs Rust/Cargo 1.91.1 and a C linker. Dependencies are locked; Cargo fetches
missing dependencies unless you use `--offline`. The CLI embeds its SDK; no private
framework repository is needed. `run` validates an existing build, never rebuilds,
provisions or migrates it. It rejects stale source or a tampered binary/manifest.

`axiom build --emit-only --output review` emits plans, graph, manifest, selected
backend SQL (`0001.sql`), CSS and build inputs, but no valid native server.
A normal build also produces `dist/server`. The plan, authored static resources,
templates and optional client assets are embedded. Generated `dist/native/sdk`
is build machinery; do not edit it or put credentials there.

Build on the deployment OS/architecture. Native macOS output cannot run in a Linux
container. Linux builds include a runtime Dockerfile; the template's development
Dockerfile runs the CLI/dev environment and is not a production deployment recipe.
The supplied packages are ARM64. No automatic cross-compilation/deployment service
or x86-64 release is promised.

## Prepare production configuration and infrastructure

Production needs a compatible host, native executable/system libraries, HTTPS
reverse proxy/ingress, process supervisor, appropriate writable private disk,
secrets, backups and monitoring. Rust/Cargo/application source are build inputs;
Node/Redis/Docker are not mandatory production runtimes. External providers are
needed only when selected: a DB server for PostgreSQL/MySQL, OIDC provider for
OIDC, S3 endpoint for S3, ClamAV for required malware policies, SMTP for mail/native
auth. SQLite/native/structural-only files can use one writable local deployment.

Set production overlays deliberately; do not share development DB/files/mail or
run `--local` for an internet deployment. Merge with the scaffold's existing
sections rather than declaring them twice. For a SQLite production example:

```toml
[profiles.production.app]
url = "${AXIOM_ORIGIN}"
[profiles.production.server]
bind = "127.0.0.1:3000"
[profiles.production.database]
path = "/var/lib/my-app/database.sqlite"
[profiles.production.storage]
path = "/var/lib/my-app/files"
[profiles.production.mail]
driver = "smtp"
host = "${SMTP_HOST}"
from = "${SMTP_FROM}"
tls = "starttls"
port = 587
[profiles.production.logging]
driver = "stderr"
```

Provision that private directory and a dedicated service OS user. Supply real
production environment values through the supervisor/secret store, never committed
dotenv. Production does not load `.env`. Choose a private persistent location for
the operational config/root; the auth mail key under `storage/auth/mail.key`
relative to that root must survive deployment/restarts. If a DB already has a bound
key, moving the config/root requires restoring the same key, not generating another.
Back up the database/WAL/receipt, key and protected files consistently.

External DB production instead selects the named production connection and
separate restricted runtime URL. Keep owner credentials out of the server process.
Use verified MySQL TLS and PostgreSQL restricted runtime grants. Never change a
provider string and expect data conversion.

## Explicit initialization and deployment

From the application project with production configuration:

```sh
axiom build --profile production --emit-only --output review
# Read review/0001.sql and review/manifest.json.
# Use the selected database.schema_hash shown in that manifest:
axiom migrate --profile production --approve REVIEWED_SCHEMA_HASH
axiom build --profile production --output dist
```

Replace `REVIEWED_SCHEMA_HASH` with the reviewed value; do not paste the placeholder.
For external DBs the owner must supply an empty dedicated DB and migration URL.
For SQLite this approves a new private production file. No destructive adoption or
provider conversion is implicit. Static apps require no migration.

Deploy the same-platform server/config to the host, configure persistent private
paths and production environment, and supervise the process. For example:

```sh
AXIOM_CONFIG=/var/lib/my-app/axiom.config.toml AXIOM_PROFILE=production /srv/my-app/server
```

Copy the reviewed operational config to that location with private permissions;
it must select the same database/private paths migrated above. Inject HTTPS
`AXIOM_ORIGIN`, SMTP values and active-provider secrets through the supervisor.
Do not expose port 3000 to the internet without the intended ingress arrangement.
Direct binaries default to production; `axiom run` can also launch a valid build.
Check `/health`, then real login/action/file/mail flows through HTTPS. A health
response alone does not certify all providers, backups or production readiness.

## Change an existing application

Keep the prior executable, plan/config and a database backup. Edit authored files,
run check/tests/browser checks, then build a new output directory. UI/business-only
changes normally retain schema; deploy/restart the new process with the same
compatible data and private key. Do not edit generated plans, SQL receipts or hashes.

For a supported PostgreSQL nullable-field addition, registration policy change,
or upload size/quota/retention change:

```sh
axiom schema-diff --from /path/to/previous/plan.json --output migrations/change.json
# Review proposal, SQL, blocked reasons and approval value.
axiom migrate --profile production --proposal migrations/change.json --approve PROPOSAL_APPROVAL
```

`schema-diff` currently selects the development-config backend and supports only
PostgreSQL proposals; keep that provider selection consistent when preparing one.
SQLite/MySQL proposals are unavailable: inspect selected backend SQL/hash and use
explicit approved migrate for conservative nullable non-reference additions,
registration policy/default role, and upload size/quota/retention changes. Existing
user roles and stored object expirations are retained. Asset type/verification/owner
changes need separate review and possible re-verification; see the [upload guide](uploads-and-registration.md).
Other entity/type/policy/index/authority changes require separately reviewed work
and are blocked by the supplied migration tooling. Do not wipe data to bypass it.
MySQL DDL is not transactional; stop writers and handle partial failures explicitly.

Drain/stop the old process around migration and deploy matching schema/executable.
Restart, smoke-test and retain migration history. Restoring an older executable is
safe only with a compatible schema/data contract; there is no automatic database
rollback or cross-provider migration. Pending outbox work and its private key must
survive restarts; ambiguous external outcomes still need reconciliation.
