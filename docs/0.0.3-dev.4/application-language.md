# How `app.ax` works

AXIOM is a declarative application language. The compiler reads `app.ax`, follows
explicit imports, checks types/permissions/bindings and creates a native runtime
plan. The browser calls declared actions; it does not send SQL or trusted roles.

## File format

```axiom
app MyApplication {
  identity {enabled false;}
  page "/" {
    title "Home";
    allow [anonymous];
    html "<main><h1>Hello</h1></main>";
  }
}
```

Use `app Name { ... }` once at the entry point. Imported `.ax` files use
`module Name { ... }`. Identifiers use ASCII letters/digits/underscores (start with
an identifier character); strings use JSON double-quote escaping, `//` starts a
line comment, and statements end with `;`. Block declarations use braces.
Keywords/types are case-sensitive. Paths such as `/customers/{id}` are explicit
routes; no folder naming convention creates them.

The root owns `identity`, `tenancy`, `reactive` and `client`. Other declarations
can live in root or imported modules. See the [complete feature](customer-feature.md)
for code to paste, and [modules](modules.md) for an equivalent split.

## Authentication, roles and tenancy

```axiom
identity {
  enabled true;
  roles [member,operator]; operators [operator];
  session 86400;
  registration public;
}
// Optional tenant capability: tenancy true;
```

Identity/tenancy are off unless enabled. Select `[auth] provider="native"` in TOML
for native passwords; no provider flag is required in `.ax`. Registration supports
`public`, `invitationOnly` (default), and `disabled`. Public signup selects the sole
non-operator role; with several choices, set `registrationRole member;` explicitly.
See [registration policies](uploads-and-registration.md) for complete behavior.
Public registration cannot grant an operator role. `anonymous` is the
unauthenticated principal; `authenticated` expands to all declared app roles.
Operators control administration capability, not automatic universal row access.
`emailVerification required;` is the secure default; optional permits login before
confirmation and disabled omits signup verification. Gate selected features with
`require actor.emailVerified;`; see the [native reference](native-authentication.md).
Session lifetime defaults to 86400 seconds, with bounds 60–31536000; configuration
can shorten it. Native passwords require 12–1024 bytes and email addresses are
currently ASCII. See [services](services.md) for account/session operations.

With `tenancy true;`, add `scope tenant;` inside entities whose records must be
isolated by workspace. A user still needs an authoritative active membership and
must select that tenant. Capability declarations do not create users/memberships.
Tenant scope and ownership are separate controls; use the ones your model needs.

## Entities and types

```axiom
entity Customer {
  name:text(1,120);
  email:email;
  owner:ref User;
  privateMemo:text? sensitive [operator];
  read [member] owned owner;
  create [member] owned owner;
  update [member] owned owner;
  delete [member] owned owner;
  index [name];
}
```

| Syntax | Meaning |
|---|---|
| `text` | Text of 0–100000 characters |
| `text(min,max)` | Bounded character count |
| `email` | Validated email value |
| `integer` | Signed 64-bit integer |
| `boolean` | `true` or `false` |
| `timestamp` | Timestamp value, not arbitrary display text |
| `uuid` | UUID value |
| `ref Customer` | Checked relationship to a declared entity |
| `ref User`, `ref Membership` | Built-in identity/membership refs when the relevant capability is enabled |
| `enum("new","active","closed")` | One declared string value |
| `?` after a type | Nullable, for example `text?` or `ref Customer?` |

`id`, `version`, `created_at` are generated read-only record metadata. You cannot
set them through business inputs. A scoped entity also has private tenant metadata.
Model many-to-many relationships with a link entity and appropriate indexes.
`index [field,...] unique;` declares uniqueness; scoped indexes include tenant.
MySQL unique text indexes require a declared max length <=191 characters.

Sensitive fields can only be projected or directly accepted for permitted roles.
A page's `data ... [fields]` is an explicit projection, not every database column.
The compiler rejects unsafe disclosure rather than merely hiding the field in CSS.
The example field above needs additional operator policies before an operator can
read/write that entity; `sensitive` grants no row permission by itself.

## Default-deny permissions and constraints

No policy means deny. Each entity may declare `read`, `create`, `update`, `delete`
with roles and optional ownership/condition:

```axiom
read [anonymous,member] when row.published == true or row.owner == actor.user;
create [member] owned owner;
invariant nonnegative: row.quantity >= 0;
```

These are context snippets: fields must exist with matching types. Ownership uses
a non-sensitive `ref User` or `ref Membership`. Local policy expressions can use
row fields and authenticated actor values. Cross-row policy joins and sensitive
policy expressions are unsupported. Page access, transition roles and entity
policies all apply; allowing a transition cannot bypass an entity's policy.

Expressions use literals, `null`, paths, parentheses, `== != < <= > >=`, `and`/`or`
and checked integer `+ - * / %`. `now` is supported for ordinary transition
assignments. Business expressions do not execute arbitrary Rust/JS or perform I/O.
SQLite/MySQL reject arithmetic in SQL policies/filters rather than weakening it.

## Business actions: transitions

```axiom
transition AddCustomer on Customer {
  allow [member]; create;
  set owner=actor.user;
}
transition EditCustomer on Customer {
  allow [member]; update; inputs [name,email];
}
transition DeleteCustomer on Customer {allow [member];delete;}
```

A create accepts all fields not assigned by `set`. Assign ownership on the server;
never ask the browser to choose its trusted owner/role/tenant. If you add a nullable
field to a create contract, its input still needs to be supplied (possibly `null`)
unless an assignment supplies it. Updates list explicit inputs and/or assignments.
`require expression;` adds a precondition. Deletes have no business input fields.
There is no automatically public CRUD API: mutations must be declared, authenticated
and authorized. Updates/deletes carry an expected version; stale writes fail.
Actions use idempotency keys so retrying the same request does not duplicate work.

The transition example assumes the three fields in the complete customer tutorial;
adding `privateMemo` changes the create input contract and permitted input roles.

## Queries, pages and computed values

```axiom
derive CustomerCount on Customer {allow [member];count;}
page "/customers" {
  title "Customers";allow [member];limit 25;orderBy name ascending;
  data customers Customer [name,email];
  template "pages/customers.ax.html";
  metric CustomerCount;
}
```

`derive` supports count or `sum integerField;`, plus optional `where expression;`.
Queries/aggregates respect row/tenant/field rules. Query strings `?q=` and `?page=`
provide search/pagination. Default limit is 25 (1–1000 allowed), ordered by
created_at descending. `where Customer expression;` filters that entity on a page.
`record current Customer [name,email];` selects the authorized route UUID on a
`/{id}` page; `route.id` can filter related data. Optional generated blocks include
`list Customer [fields];`, `detail Customer [fields];`, `form AddCustomer;`,
`metric CustomerCount;`. `chrome true;` opts into the administration shell.

`html "...";` is trusted static HTML with no interpolation. Use external
[HTML templates](pages-and-client.md) or typed views for data bindings.

For direct single-object access, typed reusable queries, nested reference includes
and fully authored pagination, use the [query reference](queries-and-relationships.md).
Dynamic checked HTML also works directly as `html { ... }` in app.ax; see
[inline development](inline-development.md).

## Multi-entity workflows (PostgreSQL only)

Workflows express several authorized operations in one transaction. They are
explicitly rejected on SQLite/MySQL. For a Customer with a `name` field:

```axiom
workflow RenameCustomer {
  allow [member];
  input customer:ref Customer;
  input version:integer;
  input name:text(1,120);
  returns ref Customer;
  read current Customer input.customer version input.version;
  change current {name input.name;}
  return current.id;
}
```

Steps include `read`, `create alias Entity {field expression; ...}`, `change`,
`delete alias;`, `require`, immutable `let name=expression;` (use `local.name`),
`when condition { ... }`, `invoke Workflow as result { ... }` and `emit Effect`.
A final typed `return` is required. Reads check a positive expected version and
lock authorized records. Recursion, ambient network/SQL, user-defined loops and
unbounded execution are not supported. Calls cannot expand caller authority.

[Effects/files](services.md), [UI bindings](pages-and-client.md) and
[operational configuration](configuration.md) complete the application model.
