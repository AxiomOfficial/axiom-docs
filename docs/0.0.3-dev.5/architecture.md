# Application lifecycle and security model

You author application requirements in `.ax`: entities, relationships, selected
fields, role/ownership rules, constraints, transitions, workflows, page data,
templates, assets and effects. Inline and imported declarations produce one
application model. Folders do not create routes or automatically load `.ax` files.
Operational configuration selects providers and capacity; it cannot grant roles,
weaken ownership or silently remove a required file scan.

## Check, build and serve

`axiom check` loads explicit imports and external templates/assets, resolves names,
checks types and permissions, and prepares provider plans. It does not provision
services or connect to ordinary optional providers. `axiom build` generates an
inspectable plan, SQL/schema fingerprints and a native executable. Configuration
values and secrets are loaded for the selected environment at runtime; never put
secrets into browser source, public resources or literal application code.

The server handles HTTP routes, sessions, request bounds, CSRF, typed inputs,
transactions and authorized data retrieval. The executable includes the UI and
assets, so production does not require a JS framework or Node process. Stateful
apps need writable private state and the selected database/services. Builds are
OS/architecture-specific; use the documented target build environment.

## A request through the application

For a protected page the server resolves a current session/user and, if applicable,
selected tenant/membership. Native required verification rejects unverified
sessions. Page role/require conditions determine access, then every query applies
entity/field/ownership/tenant permissions. A page allowing a role does not bypass
its data policies. Selected values enter a checked template and are escaped.

For a mutation the server checks current authority and CSRF/Origin, validates typed
inputs, begins a transaction and rechecks authority/preconditions/version. Entity
constraints and reference rules still apply. A successful transaction commits
business changes, audit/invalidation metadata and declared effect jobs together.
Failures roll back those changes. Idempotency keys guard retries with the same
command fingerprint; they do not give external providers exactly-once behavior.

## Database boundaries

PostgreSQL adds FORCE RLS and transaction-local identity context independently of
the ordinary query renderer. SQLite/MySQL use the private runtime plan executor,
fresh identity and parameterized SQL with explicit tenant/row/field/reference
checks. These portable providers do not provide a second PostgreSQL-style RLS
boundary. Operators or trusted Rust code holding raw DB/file access are trusted;
application pages and arbitrary browser fields never receive that access.
Portable writers serialize through a guard; cache revision invalidation is global.
Choose PostgreSQL when the documented portable workflow/query limits do not fit.

## Effects and files

Effects capture typed arguments/rendered mail content as durable intent inside the
business transaction. A background worker claims work, applies bounded retries
and reports captured, relay-accepted, permanent/transient or ambiguous outcomes.
Relay acceptance is not delivery to a human inbox. HTTP integrations declare fixed
endpoints and response/timeout/idempotency contracts; unknown outcomes need review.

Managed files first enter private bounded staging with authenticated ownership and
CSRF checks. Size/type and declared decoder/scanner policies control approval.
Private object storage does not itself authorize a download. The file route
rechecks authority/expiry, validates a checksum snapshot and serves bounded chunks.
Do not treat a storage provider URL or an object id as a public capability token.

## Browser execution and customization

Ordinary HTML/CSS and optional ES modules belong to the application. The default
page chrome is off; use authored templates for application branding and controls.
Reactive forms/navigation fetch authorized SSR HTML and reconcile DOM state.
The browser can hold UI state and call typed actions, but cannot grant itself a
role, verified address, membership, trusted record or arbitrary database query.
Custom JavaScript runs in the browser security boundary, not the server engine.

Performance limits are explicit contracts and deployment capacity. Input byte
limits, decoded image budgets, frame/concurrency limits, staging disk, cache size,
worker intervals and deadlines serve different purposes. Compiler knowledge does
not currently imply a universal optimizer, automatic N+1 elimination, server push,
or minimal dependency scheduling. Consult current provider/query documentation
rather than assuming an ORM operation exists.

## Upgrades and operations

Retain a prior executable/plan and database/private-key backup. Apply reviewed
migrations with the schema owner, drain writers where required and deploy matching
source/schema/executable. Never reset a populated DB or edit internal fingerprints
to bypass an incompatibility. Migration support and manual-review boundaries are
provider-specific. Operate HTTPS ingress, restricted secrets, persistent disk,
backups/restore, supervision and monitoring independently of application UI.
See [deployment and updates](build-and-deploy.md).
