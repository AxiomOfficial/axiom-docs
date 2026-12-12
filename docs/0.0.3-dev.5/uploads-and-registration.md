# Flexible uploads and registration

This guide describes the current source update. Use a CLI built with this update;
older 0.0.3-dev.3 archives can still report the old 8 MiB/parser errors. The syntax
below is checked by the compiler and the provider is selected in configuration.

## Registration is an application policy

```axiom
identity {
  enabled true;
  roles [member];
  session 604800;
  registration public;
}
```

```toml
[auth]
provider = "native"
```

No `native true;` is required in `.ax`. That legacy option remains accepted for
compatibility but no longer duplicates provider selection. Your app declares
identity, roles and registration; TOML selects an adapter that can fulfill them.
Public AXIOM-managed signup is currently implemented by the native adapter. OIDC
credential entry/signup stays at its provider, with authoritative local invitations;
unsupported combinations give an actionable configuration error.

| Policy | Native behavior |
|---|---|
| `registration public;` | New users can register without operator invitations; login follows the declared emailVerification mode (required by default) |
| `registration invitationOnly;` | No public account creation; an operator creates invitations and the invitee uses recovery to prove the mailbox/set a password |
| `registration disabled;` | The self-registration endpoint rejects requests; operators can still manage accounts, and existing/invited accounts can recover access |

Omitted policy defaults to invitations, except that the older explicit
`registrationRole member;` syntax retains its public-signup behavior. For public
registration the sole declared non-operator role is selected automatically. If
there are multiple choices, choose explicitly:

```axiom
identity {
  enabled true;roles [customer,creator,operator];operators [operator];
  registration public;registrationRole customer;
}
```

The role is compiled, never taken from a signup request. Operator/anonymous roles
are rejected. `registrationRole` conflicts with explicit invitationOnly/disabled.
The declared verification policy, Argon2id, expiring single-use tokens, CSRF/Origin checks,
persistent rate limits and session controls still apply. This does not introduce
MFA/passkeys/social login or external-provider user provisioning.

Use the editable auth starter's `/register`, `/verify`, `/login`, recovery and
account pages, or author equivalent checked auth forms. Change its invitation-only
explanatory text when you deliberately enable public signup. Local mail is captured
privately; production requires a real SMTP relay.

See the [complete authentication reference](native-authentication.md) for required/optional/disabled
email verification, every form operation, token handling and trusted feature gates.

## Application file policies versus operational capacity

`maxSize` is an application limit in bytes. `accepts` selects what the app accepts.
`verification` selects the guarantees required before approval. Provider and
resource settings are separate; operational config cannot downgrade the contract.

```axiom
asset EventPhoto on Event {
  allow [member];read [member];accepts [png,jpeg,webp,gif];
  maxSize 52428800;quota 2147483648;retention 31536000;
  verification structural;
}
asset EventVideo on Event {
  allow [member];read [member];accepts [mp4];
  maxSize 2147483648;quota 10737418240;retention 31536000;
  verification basicAndMalware;
}
```

These are declaration examples: define Event, roles and appropriate read/update
owner policies first. The named upload route `/uploads/EventPhoto/OWNER_UUID`
selects that exact contract. `ax-upload="EventPhoto"` adds the route/CSRF fields.
Legacy owner-type upload routes work only when there is one unambiguous policy.

There is no fixed 8 MiB structural or 128 MiB buffered-transfer cap. Limits use
64-bit counters and signed-64-bit DB byte metadata. Effective incoming size is
`min(asset.maxSize, uploads.max_file_bytes)`, subject to disk, proxy and storage/
scanner capacity. Declaring 2 GiB is supported; it does not prove a particular
provider/deployment can receive or scan 2 GiB. Validation limits also apply to
an image's decoded content, independently of compressed file size.

### Verification capabilities

| `verification` | Required checks |
|---|---|
| `basic` | Declared size/type, known signature or text/opaque policy, ownership, private storage and safe delivery; no structural decoder or antivirus promise |
| `basicAndMalware` | Basic checks plus mandatory successful ClamAV scan |
| `structural` | Basic checks plus bounded structural image decode; no antivirus promise |
| `structuralAndMalware` | Structural checks plus mandatory successful ClamAV scan |
| `malware` or omitted | Compatibility policy: basic checks plus mandatory ClamAV |

| Format in `accepts` | Basic validation | Structural validation |
|---|---|---|
| `png`, `jpeg`, `webp`, `gif` | Signature | Established image decoder; animated PNG/GIF/WebP frames checked with budgets |
| `heic` | Recognized HEIC-compatible file-type brand | Not implemented |
| `pdf` | PDF signature | Not implemented; not a PDF sanitizer |
| `mp4` | Recognized MP4-compatible file-type brand | Not implemented; no transcoding/media parser |
| `zip` | ZIP signature | Not implemented; no extraction/decompression is performed |
| `csv` | Matching extension, valid UTF-8, no binary control characters | CSV grammar/column/schema parsing not implemented |
| `txt` | Matching extension, valid UTF-8, no binary control characters | No additional structural parser |
| `bin` | Explicit opaque-byte acceptance, attachment-only delivery | Not implemented |

Unsupported structural requirements fail compilation with supported alternatives;
there is no fallback from structural to basic. Basic acceptance is an explicit
business/security choice, not a promise that the whole document/media/archive is
valid. A ZIP bomb is never extracted by AXIOM; if you later extract it elsewhere,
that processor must enforce its own decompression/file-count/path budgets. No
custom document/archive/media parser, HEIC decoder or sanitization was added.

Existing scanning contracts stay mandatory. Scanner failures/limits/timeouts leave
files quarantined. A confirmed malware result rejects the object. Configure
ClamAV's own stream/scan limits for the sizes you want; AXIOM does not bypass them.
Opaque files and non-image formats cannot use inline delivery. Managed downloads remain authorized,
checksum-verified, sandboxed and protected against MIME sniffing.

## Operational transfer and image limits

```toml
[uploads]
max_file_bytes = 2147483648
max_spool_bytes = 4294967296
max_concurrent_transfers = 4
max_concurrent_verifications = 2
upload_timeout_seconds = 300
verification_timeout_seconds = 120
max_image_width = 16384
max_image_height = 16384
max_decoded_bytes = 134217728
max_image_frames = 100
temp_path = "storage/uploads"
```

These are defaults, not hard-coded business limits. Raise/lower them deliberately
for your deployment. `max_file_bytes` must fit signed-64-bit metadata/platform
address limits; staging capacity must cover at least one configured file.
Concurrency supports 1–64, deadlines 1–86400 seconds, frames 1–10000. Dimensions
must be positive; decoded-byte allocation must fit platform allocation limits.
All settings are also listed in the [configuration reference](configuration.md).

Uploads stream to a private temporary file in bounded chunks while hashing and
checking size. Local publication is atomic. S3 uses established multipart upload
with bounded in-flight parts (5 MiB parts, at most two in flight), not a full-file
buffer. Per-process staging accounting includes live verification file leases.
Application DB quotas are checked transactionally before object publication.
Provider errors remain fail-closed; configure S3 incomplete-multipart lifecycle
cleanup for process crashes or uncertain completion/abort outcomes.

Downloads first stream into a bounded private checksum-verified snapshot, recheck
authority, then stream the snapshot to the client in at most 64 KiB body chunks.
This costs additional private disk/read I/O, rather than whole-file memory, and
avoids returning unverified bytes. Transfers share configured concurrency/staging
budgets. Only file routes use the larger body limits; ordinary forms stay limited
to 64 KiB (native auth/business actions enforce their own smaller limits). File
requests allow their configured phases, rather than a fixed 30-second request cap;
the outer deadline is twice each transfer/verification timeout plus 30 seconds.
Timeouts/cancellation release owned staging resources; aged crash remnants
are reclaimed by the internal cleanup worker. Stored files and temporary snapshots
both need real disk capacity; the staging budget is not a whole-filesystem quota.
Budgets are per server process, not a distributed disk reservation service.

Image dimensions, decoded bytes, cumulative animation output and frame count are
checked separately. Decoder allocation limits are library-enforced/best-effort
for internal allocations; `max_decoded_bytes` is not a hard total-process RSS
cap. A timed-out blocking decoder cannot be forcibly killed in a Rust thread: its
verification permit and staging lease stay held until it exits, and it cannot
approve the file after timeout. Use OS/container CPU/memory limits if you need a
hard process boundary. Local filesystem I/O depends on the OS; do not use untrusted
network filesystems for private staging. Proxies/providers may impose lower limits.

### Manual upload requests and guests

A valid authenticated session and same-origin CSRF check are required before file
bytes consume staging. Send the multipart `csrf` field before `file` (typed forms
do this automatically), or a valid `X-CSRF-Token` header before the stream.
Unknown/duplicate fields and unsafe filenames fail. Credentials/roles/tenant IDs
in arbitrary request fields do not grant permission.

Anonymous guest uploads are **not implemented**. The compiler explicitly rejects
`allow [anonymous]` for writes; no unauthenticated owner or CSRF bypass was added.
Public reads can be declared for appropriate unscoped readable owners, while
uploads stay authenticated. Tenant-scoped anonymous downloads also remain rejected.
Guest upload capabilities would need a separately secured ownership/abuse model.

## Updating an existing application

Check/build with the matching new CLI and retain a backup/previous executable.
Operational limits can change in TOML without changing business authority.
Declaration changes use the backend's reviewed schema hash/migration workflow:
self-registration mode/default-role and upload size/quota/retention changes are
supported explicit migrations alongside conservative nullable-field additions.
When PostgreSQL SQL/schema hashes stay unchanged (for example, file limits alone),
review/rebuild/redeploy the application contract; no DB alteration is needed.
SQLite/MySQL bind these policies into their security fingerprint and require
explicit approved migration. Existing user roles are not changed. Existing object expiration/size records are
not rewritten; the new size/retention contract applies to new uploads.

Automatic planning blocks asset ownership/roles/accepted types/verification changes.
A custom reviewed migration must address prior approved files, re-verification and
policy changes; SQL alone does not perform object scanning. See
[database migrations](database-migrations.md). Do not reset the DB or edit internal hashes.
Old PostgreSQL OIDC-only schemas may need a separately reviewed auth-schema extension
when adopting the new provider-neutral account tables; old generator snapshots are
not silently migrated. The error preserves existing data and requests review.
