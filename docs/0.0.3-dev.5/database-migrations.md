# Database migrations, rollback and seeds

This guide describes the reviewed migration format in 0.0.3-dev.5. PostgreSQL,
SQLite and MySQL use the same commands and review format, with provider-specific
SQL. Run `axiom migrate --help` for options. Nothing runs merely because a file
appears in `migrations/`.

## What is implemented

| Capability | Current behavior |
|---|---|
| First database | Explicit approved initialization; SQLite development can initialize a new owned file |
| Nullable non-reference columns | Generate forward `ADD COLUMN` and reverse `DROP COLUMN` SQL |
| Registration defaults and compatible metadata changes | Reviewed policy/fingerprint updates; existing accounts retain roles |
| Renames, required fields, backfills, indexes, references, entity/policy changes | Supply complete custom SQL; these are blocked by automatic planning |
| Rollback | Apply the retained proposal's `down` direction against the older compiled application |
| History | `migrate --status` reports fingerprint and up to 1000 recorded migration events |
| Seed/data-only scripts | Custom reviewed migrations; history prevents rerunning the same applied direction |
| Backups/restores | Operator responsibility using database/file backup tools; no AXIOM backup/restore command |
| Provider conversion or framework schema-generator upgrades | No automatic conversion or upgrade planner |
| Apply a directory of migrations | No automatic ordering, discovery or batch runner |
| Online schema updates | No zero-downtime migration protocol; stop/drain application processes and workers |

Initial setup and legacy PostgreSQL proposal files do not create history entries.
The current `schema-diff` format records successful up/down applications. Older
SQLite/MySQL conservative update commands also use the new executor and record
forward history, but do not generate rollback SQL. Keep your review files in
version control; the database history does not replace those files or a backup.

## Prepare a nullable field addition

Start with an existing migrated application. Save its old executable, source,
configuration and emitted `plan.json` **before editing the model**. Keep the old
build outside the next build's output directory. For example:

```sh
axiom build --emit-only --profile development --output /tmp/my-app-before
mkdir -p migrations
cp /tmp/my-app-before/plan.json migrations/before-plan.json
```

Suppose the existing declaration is:

```axiom
entity Customer {
    name: text(1,120);
    read [member];
    create [member];
}
```

Add a nullable field to your declaration in `app.ax` (or an imported `.ax` file):

```axiom
entity Customer {
    name: text(1,120);
    label: text(1,80)?;
    read [member];
    create [member];
}
```

Keep all other declarations. Check/test your changed application, then generate
a proposal. Specify the production provider explicitly when development uses a
different provider:

```sh
axiom check
axiom schema-diff --from migrations/before-plan.json \
  --driver sqlite --name add-customer-label --output migrations/add-label.json
```

Choose `postgresql`, `sqlite` or `mysql`. The default is the development-config
provider. This command does not connect to a database. It writes snapshots,
starting/target fingerprints, `up`, `down`, change descriptions, blocked reasons,
data-loss notices and an `approval` hash. Review the entire file. A blocked file
is saved for inspection but the command exits unsuccessfully and cannot be applied.
Snapshots must use the current compiler's schema generator; generator differences
require a separately reviewed framework upgrade, not this automatic planner.

Record the `approval` value printed by the command. Stop the application's server
and background workers, take/verify a backup, then apply with the same provider
selected in the production configuration:

```sh
axiom migrate --profile production --proposal migrations/add-label.json \
  --approve APPROVAL_FROM_PROPOSAL
axiom migrate --profile production --status
```

`APPROVAL_FROM_PROPOSAL` is a placeholder for the exact hash. Use `--profile
development` to rehearse against your development database. PostgreSQL/MySQL need
the explicit migration-owner connection; runtime credentials must remain
restricted. SQLite uses its private owned file and receipt. `--status` uses the
same operator authority and reports JSON; it does not apply SQL.

Build and deploy the matching executable, start it, and smoke-test authenticated
reads/writes. Old executables refuse incompatible schema fingerprints. This is a
compatibility gate, not an online migration coordinator: stop every process that
can write data or execute background work before running migrations.

## Roll back a reviewed change

Stop the server/workers. Check out the previous application source into a separate
checkout, with the same provider configuration and private database authority.
Retain the original migration JSON. Compile **the old target application**, then
apply that file with `--down`:

```sh
# Run from the old application's checkout, pointing at the same database.
axiom check
axiom migrate --profile production --proposal /absolute/path/migrations/add-label.json \
  --approve ORIGINAL_APPROVAL --down --allow-data-loss
```

Dropping `label` removes every value written into that field. That is why this
rollback requires `--allow-data-loss`. Rollback preserves other rows; it does not
restore lost field values or undo external effects. Restart the older executable
only after the rollback succeeds. A migration with no supplied custom `down`
script cannot be rolled back through this command.

Approval covers both directions and their snapshots. Modifying a proposal after
review invalidates its hash. Regenerate/review it rather than editing a hash or
changing `_axiom_schema` manually.

## Custom schema changes and backfills

Automatic planning deliberately does not infer renames, required-field backfills,
references, tables, policies or index changes. For those changes, write reviewed
SQL for the chosen provider and pass the files to the planner. SQL files must be
UTF-8, at most 4 MiB each, without NUL bytes. The CLI accepts proposals up to 16 MiB.

For example, after adding `label: text(1,80);` as a **required** field, SQLite can
populate existing rows through `migrations/label-up.sql`:

```sql
ALTER TABLE "Customer" ADD COLUMN "label" TEXT NOT NULL DEFAULT 'Uncategorised'
    CHECK(length("label") BETWEEN 1 AND 80);
```

The temporary schema default remains in SQLite; AXIOM's actions still require
that field for newly created customers. If you need to remove the physical
default, supply an explicit table rebuild that preserves every index, constraint
and AXIOM trigger. Compare the old/new emitted backend SQL to identify these.
`migrations/label-down.sql`:

```sql
ALTER TABLE "Customer" DROP COLUMN "label";
```

Generate and review the complete proposal:

```sh
axiom schema-diff --from migrations/before-plan.json --driver sqlite \
  --name required-label --up migrations/label-up.sql --down migrations/label-down.sql \
  --output migrations/required-label.json
axiom migrate --profile production --proposal migrations/required-label.json \
  --approve APPROVAL_FROM_PROPOSAL --allow-data-loss
```

All custom SQL directions require `--allow-data-loss`, conservatively, because
AXIOM cannot infer their full effects. Custom SQL is trusted, privileged operator
code. The planner hashes the scripts and validates the target application; it
**does not prove** that your SQL implements the target physical schema. You own
all data transforms, constraints, grants, RLS policies, indexes, invalidation
triggers and relationships needed by the new model. The executor updates its
fingerprint and, on SQLite/MySQL, stored plan/security metadata after the SQL.
Do not modify internal metadata directly in your scripts.

Do not put `BEGIN`, `COMMIT`, `ROLLBACK`, session commands or database selection
in scripts; the executor controls them. Nested/executable comments are rejected
because providers interpret them differently. PostgreSQL function bodies can
use dollar quoting; the database still enforces transaction restrictions.
Rehearse against a restored copy and test real application permissions and
operations before applying the reviewed file to production.

## Repeatable seed/data-only migrations

Use the same workflow without changing the application schema. For example,
create `migrations/normalise-up.sql`:

```sql
-- normalise-up.sql (SQLite example)
UPDATE "Customer" SET "name" = trim("name");
```

Whitespace removed by this script cannot be recovered from the database. Supply
a genuine inverse only when one exists; an empty down file is not a rollback.
Generate a one-way reviewed migration instead:

```sh
axiom schema-diff --from migrations/before-plan.json --driver sqlite \
  --name normalise-customer-names --up migrations/normalise-up.sql \
  --output migrations/normalise.json
axiom migrate --profile production --proposal migrations/normalise.json \
  --approve APPROVAL_FROM_PROPOSAL --allow-data-loss
```

When source and target fingerprints are equal, the same proposal's already
applied direction is skipped using history. After a real `down`, `up` can run
again. This is local migration idempotency; it does not make external API calls
or email delivery exactly once. Seeds must also preserve tenancy, references,
validation rules and authorization. PostgreSQL FORCE RLS still applies unless
the migration account has appropriate operator authority.

## Failures, backups and recovery

PostgreSQL executes reviewed SQL, its fingerprint update and history entry in
one transaction. SQLite does the same under an immediate writer transaction
and checks foreign keys before commit. Failed SQL rolls back schema/data/history;
failed attempts are not persisted in these two providers. An empty history table
may still be initialized before a later SQL failure. SQLite's private
ownership receipt is updated after commit; a receipt write failure is reported
as **committed**, so do not blindly rerun or assume the database rolled back.

MySQL DDL can commit implicitly. Before executing SQL, AXIOM commits an
`incomplete:UUID` fingerprint and `running` history event under its migration lock.
Success stores the target fingerprint and `applied` history; failure retains an
incomplete fingerprint and marks `failed` when possible. A crash can leave
`running`. Both old/new executables reject the incomplete fingerprint. Later
migrations are blocked pending operator recovery. Earlier DDL/data may already
have committed; MySQL rollback cannot undo it. Capture the error/status, inspect
the physical schema and restore the verified backup or perform a separately
reviewed operator recovery. There is no force/retry/reset-fingerprint command.

Take a consistent backup of the database plus private authentication/mail key,
local objects or external object store, operational configuration and matching
source/executable. A DB-only restore can leave missing files or unreadable
queued authentication mail. Use your PostgreSQL/MySQL backup tools, or SQLite's
online backup/VACUUM INTO facility with a protected destination. Copying only an
open SQLite main file can lose WAL changes; never treat that as a full backup.
Test restoring into a separate environment before relying on the backup.

Cross-provider conversion and automatic framework-internal schema upgrades
remain unimplemented. Do not change a provider string, wipe production data or
forge metadata to bypass an incompatible schema.
