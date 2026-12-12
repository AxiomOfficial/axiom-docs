# Getting started

## Start from the GitHub template

Choose **Use this template** on the template repository, create your own repository,
clone it and enter its directory. You edit that application's files and commit
them to your own repository. No framework source checkout is needed.

If `Dockerfile` and `compose.yaml` are supplied, install Docker Desktop, or Docker
Engine plus Compose. From the project directory:

```sh
docker compose up --build
# In another terminal:
docker compose exec app axiom check
docker compose exec app axiom test
# Stop when finished:
docker compose down
```

Open http://localhost:3000. The container supplies AXIOM, Rust/Cargo and the C
linker. This template uses Linux ARM64; Docker on another architecture may use
emulation. The first image/build may download dependencies. Ordinary changes are
watched automatically. Container builds are Linux builds, even on a Mac.

The application directory is mounted into the container. Keep SQLite/storage
writable and private to the server account. SQLite should live on local writable
disk, not network/shared multi-writer storage. The native workflow below avoids
host/container filesystem differences. Schema-2 AXIOM itself does not provision
PostgreSQL, MySQL, OIDC, SMTP, S3 or ClamAV through these commands.

## Native CLI workflow

Download the matching AXIOM archive and its `.sha256` from the template repository's
**Releases** page. Choose `macos-aarch64` for Apple Silicon or `linux-aarch64` for
ARM64 Linux; no x86-64 package is promised. Check the downloaded checksum, extract
it and follow its `install.sh` instructions. The installer needs Python 3.9+ and a
POSIX shell. Native application builds need Rust/Cargo 1.91.1, a C linker and
compatible system libraries. Install those through your OS/toolchain provider.
Node is optional for external JavaScript tooling; it is not a production runtime.

```sh
axiom --version
# Existing cloned application:
cd /path/to/your-app
axiom check
axiom test
axiom dev
```

Or create a separate project with the installed CLI:

```sh
axiom create /path/to/my-app
# Optional editable native auth pages, in a NEW directory:
axiom create /path/to/account-app --auth
```

`create` refuses existing destinations. It does not add files to an existing
clone. `--minimal` creates only `app.ax`, `design.css` and `axiom.lock`; it cannot
be combined with `--auth`. Add central configuration before making a minimal app
stateful with SQLite; the three-file starter does not select schema-2 providers.

## What each file/folder does

| Path | Your responsibility |
|---|---|
| `app.ax` | Required entry point: app name, capabilities, declarations and explicit imports |
| `design.css` | App-wide authored CSS, served as `/style.css` |
| `axiom.config.toml` | Operational profiles, service choices, resource bounds and secret references |
| `axiom.lock` | Matching framework/compiler/runtime/SDK/format/toolchain versions; review upgrades explicitly |
| `state/` | Optional feature `.ax` modules; group related entities/actions/effects together |
| `pages/` | Optional `.ax` page modules and compiled `.ax.html` page templates |
| `components/` | Optional `.ax` component modules and `.ax.html` layouts/components |
| `public/` | Intentionally public embedded resources, requested at `/public/filename.ext` |
| `client/` | Optional trusted browser ESM/vendor code; declare a root client entry to embed it |
| `tests/` | Application-owned JSON router tests run by `axiom test` |
| `README.md` | Short startup instructions and a link to official versioned documentation |
| `migrations/` | Your retained reviewed proposals/migration history; files are not applied just by appearing here |
| `.env`, `.env.development`, `.env.testing` | Ignored private local values; never commit real secrets |
| `.env.example` | Public variable names and safe placeholders for colleagues |
| `storage/` | Ignored private SQLite file/receipt, files, mail, auth key and logs, created when needed |
| `.axiom/` | Ignored generated local tooling/legacy state; not authored business code |
| `dist/` | Ignored compiled output, manifest, SQL, plan, SDK and native server; do not edit generated code |

Folders do not register routes, entities or services. A `.ax` file is loaded only
by an explicit import. A template is loaded only by a page/component declaration.
You can keep the entire app in `app.ax`; [modules](modules.md) are optional.

## Daily loop

Edit source → `axiom check` → `axiom test` → inspect with `axiom dev` in a browser.
`check` compiles and validates configuration without opening services. `dev` uses
the development profile and watches imported source/templates, CSS, public/client
resources and configuration. Invalid edits retain the last valid running app.
Reactive apps also poll for development browser refresh. Test UI changes in a
browser; JSON router tests do not test DOM behavior or provider login.

Use `axiom doctor` for selected-provider/toolchain diagnostics. It does not install
or provision services. Opening an existing SQLite database may harden permissions
and enable WAL. See [configuration](configuration.md) for profiles and secrets,
and [build/deploy](build-and-deploy.md) for release commands.
