# AXIOM application developer guide

These official versioned guides document the public language, CLI
and service/configuration contracts for 0.0.3-dev.5. It requires no framework-source
checkout and contains no operator credentials or private repository links.

| What you want to do | Read |
|---|---|
| Start a GitHub template, understand folders and commands | [Getting started](getting-started.md) |
| Understand `app.ax`, types, permissions and business logic | [Application language](application-language.md) |
| Retrieve single records, collections and related objects | [Queries and relationships](queries-and-relationships.md) |
| Build a complete small feature with file paths and tests | [Customer feature](customer-feature.md) |
| Split the same app into features, imports and namespaces | [Modules](modules.md) |
| Keep HTML/CSS/JS inline in app.ax | [Inline development](inline-development.md) |
| Implement native accounts and all authentication operations | [Native authentication](native-authentication.md) |
| Build HTML layouts/components, forms and browser interactions | [Pages and client code](pages-and-client.md) |
| Design branded HTTP error responses | [Error pages](error-pages.md) |
| Configure large files, verification and signup modes | [Uploads and registration](uploads-and-registration.md) |
| Compose branded authentication and transactional mail | [Mail and templates](mail-and-templates.md) |
| Understand compilation, runtime and security boundaries | [Application architecture](architecture.md) |
| Choose database, auth, sessions, storage, mail and workers | [Services](services.md) |
| Look up supported keys, defaults, values and secret handling | [Configuration reference](configuration.md) |
| Review database changes, rollback and seed data | [Database migrations](database-migrations.md) |
| Test, build, deploy and change an existing app | [Build and deploy](build-and-deploy.md) |

You write your model, policies, constraints, actions, templates, styles, trusted
browser integrations and application tests. AXIOM checks declarations, generates
queries, validates and authorizes actions, manages sessions/transactions/versions,
handles declared file policies and durable effects, and serves the compiled UI.
There is no AI requirement at runtime and no mandatory JavaScript framework.

You still operate production disk/database, HTTPS ingress, secrets, backups,
process supervision and external providers you select. Hiding UI never grants or
revokes server access; policies and authenticated server actions do that.

## Current limits

SQLite/MySQL reject multi-entity workflows and arithmetic SQL predicates; use
PostgreSQL for those features. OIDC and built-in audit/job administration HTML
are PostgreSQL-only. Reviewed migration proposals, custom SQL, history and explicit rollback work on
all three providers. Automatic planning covers conservative nullable additions and
compatible policy/metadata changes; broader changes need complete operator-authored
SQL. Automatic provider conversion, backups and online migrations are unavailable. Reactive updates fetch authorized full SSR HTML;
server-push subscriptions are not implemented. MFA/passkeys/social login are not
implemented. See [service boundaries](services.md) before choosing a provider.

The public template contains application source and a short README linking to this separate documentation. Current native
builds also emit the embedded SDK into ignored `dist/native/sdk` for compilation.
This does not require framework repository access, but it does mean the current
SDK implementation is available to someone performing a native build. Do not
store secrets in generated code or treat that directory as confidential.
