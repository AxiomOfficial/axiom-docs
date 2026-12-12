# Queries and relationships

Use `query` for typed single records, collections, paginated results and related
records. The same bindings work in inline `html` and external `.ax.html` templates.
Legacy `data`/`record` bindings remain available and keep their collection behavior.

## Single records and reusable queries

This declaration selects an authorized Album by its route UUID:

```axiom
query AlbumById {
  input id:uuid;
  from Album;
  select [name,description];
  where row.id == input.id;
  firstOrFail;
}
page "/albums/{id}" {
  title "Album";allow [host];
  query album AlbumById {id route.id;};
  html {
    <main><h1>{{album.name}}</h1><p>{{album.description}}</p></main>
  }
}
```

Add these declarations to an app whose Album has the selected fields and whose
read policy permits host. `firstOrFail` returns a single object and a 404 when no
visible row matches. A hidden row and a missing row have the same result. `first`
returns an object or null; guard optional objects with `ax-if="album != null"`.
There is no need to iterate over a single object. `id` and `version` are included
as read-only metadata alongside the explicit selected fields.

A page may instead define its entire query inline:

```axiom
query album {
  from Album;select [name,description];
  where row.id == route.id;
  firstOrFail;
}
```

`route.id` exists on `/{id}` routes. Page query expressions may use `query.q`
(text), `query.page` (zero-based integer), route and trusted actor bindings.
Reusable declarations use typed `input` parameters and actor/row expressions;
all arguments must be supplied exactly at the page binding. Parameter values are
checked before execution and bound as data, never interpolated as SQL. Inputs are
scalar types; list/record parameters are unavailable. Reusable queries can declare
`allow [host];` to narrow their allowed page roles. This never grants entity access.

`where` supports typed comparisons and `and`/`or`; null comparisons use null-safe
semantics. Conditions may combine optional search, actor and route values. They
cannot read unselected private fields unless those fields are themselves readable
to every page role. There is no arbitrary request-key or SQL-string binding.

## Explicit and inferred relationships

```axiom
entity Album {
  name:text(1,120);description:text(0,500);owner:ref User;
  hasMany photos Photo via album;
  read [host] owned owner;
}
entity Photo {
  name:text;album:ref Album;owner:ref User;
  read [host] owned owner;
}
```

`hasMany photos Photo via album;` declares that Photo.album references Album.id.
Omit `via` only when there is exactly one matching reference. Ambiguity is an error.
`hasOne cover Cover via album;` requires a unique index on Cover.album. A reference
such as Photo.album automatically defines a belongs-to include named album. Use
`belongsTo parent Album via album;` to give it an explicit different name.
Relationships describe existing references; they do not add hidden write fields,
create related rows, cascade deletes or grant read permissions.

Fetch related data with explicit projections and per-parent limits:

```axiom
query album {
  from Album;select [name,description];
  where row.id == route.id;firstOrFail;
  include photos {
    select [name];orderBy name ascending;limit 20;
    include album {select [name];}
  }
}
```

```html
<h1>{{album.name}}</h1>
<p>{{album.photos.count}} loaded photos</p>
<figure ax-each="photo in album.photos">
  <figcaption>{{photo.name}} in {{photo.album.name}}</figcaption>
</figure>
```

Includes may filter/order their target rows and use the enclosing query's inputs.
They preserve declared cardinality: hasMany is an array, hasOne/belongsTo is an
object or null. A missing or unauthorized related record produces an empty array
or null. Every include independently applies role, tenant, ownership, conditional
read policy and field disclosure rules. Identity-internal User/Membership records
are not general query entities; use an application profile entity for public data.
Managed files can also be queried/included through the approved metadata projection below.

Includes fetch one batch per relationship node using parent IDs and a per-parent
window limit, rather than one database query per parent row. Nested includes are
bounded. This avoids N+1 queries for this include path; it is not a universal SQL
optimizer or a promise about unrelated legacy queries. Inverse reference indexes
remain the developer's responsibility (`index [album];` on Photo).

## Managed-file relationships

Managed assets expose read-only filename, url, content_type, size and owner fields,
plus id/version/created_at metadata. Declare an inverse relationship using owner:

```axiom
asset Photograph on Album {
  allow [host];read [host];accepts [png,jpeg];
  maxSize 16777216;quota 268435456;retention 604800;
  verification structural;inline true;
}
```

Inside the existing Album entity add `hasMany photographs Photograph via owner;`.
Album needs both its read policy and an explicit authorized update policy for
uploaders (for example `update [host] owned owner;`). An asset declaration does not
grant permission to mutate its owner. Configure storage/upload capacity as usual.

```axiom
query album {
  from Album;select [name];where row.id==route.id;firstOrFail;
  include photographs {
    select [filename,url,content_type,size];
    orderBy created_at descending;limit 30;
  }
}
```

```html
<figure ax-each="photo in album.photographs">
  <img src="{{photo.url}}" alt="{{photo.filename}}" loading="lazy">
  <figcaption>{{photo.filename}}</figcaption>
</figure>
```

Only approved, unexpired files with a currently readable owner enter the query.
Both asset read roles and owner role/tenant/ownership/conditional policies apply.
Quarantined/verifying/rejected/deleting files, storage keys, checksums and internal
state are unavailable. A direct `from Photograph` query follows the same rules;
`include owner {select [name];}` can fetch its authorized application owner.
`url` always points at the authenticated application file route. That route
rechecks current authority/expiry/content integrity when used; the URL itself
is not a public capability. Legacy asset `data` bindings remain supported.

## Collections, counts and authored pagination

```axiom
query albums {
  from Album;select [name];orderBy name ascending;
  paginate;limit 20;
}
query total {from Album;count;}
```

```html
<p>{{total.count}} visible albums</p>
<article ax-each="album in albums.items"><h2>{{album.name}}</h2></article>
<a ax-if="albums.hasPrevious" href='{{"/albums?page="+albums.previousPage}}'>Previous</a>
<a ax-if="albums.hasNext" href='{{"/albums?page="+albums.nextPage}}'>Next</a>
```

Pagination exposes items, page, pageSize, hasPrevious, hasNext, previousPage and
nextPage. Page indices start at 0. A lookahead row determines hasNext and is removed
before related data is fetched or rendered. A separate `count` query counts only
authorized rows, without includes/order/select. Apply the same where condition to
both queries if the count should describe a filtered result. `.count` on an array
counts loaded items, which can be limited; it is not an implicit database count.

Omit paginate for a plain array (`many` is the default); iterate with
`ax-each="album in albums"`. `orderBy FIELD ascending|descending;` accepts readable
scalar fields. Default order is created_at ascending, with id as a stable tie
breaker. Default limit is 25, allowed range 1–1000. Single-record queries fetch at
most one record. New query ordering is independent of legacy page ordering.

## Mutation and reactive boundaries

Selected records retain their declared entity type. An authored update/delete
form can use `ax-record="album"`, a loop alias or an included object path. AXIOM
supplies record id/version and CSRF/idempotency fields. The action still performs
its own current authorization/version checks; a read binding is not write authority.
Uploads similarly need an authorized record of the asset's owner entity. Null
optional records must be guarded before rendering a record action.

When reactive mode is enabled, the view region depends on all its declared query
entities and include targets. Refreshes still fetch authorized full SSR pages;
server push and minimal query rescheduling are unavailable. Pagination, empty
states, cards, tables and loading/error controls are authored application HTML/JS.

## Bounds and remaining query work

Read trees are limited to depth 8 and 64 nodes per page (and per reusable declaration). A page's new query
executor permits 10,000 fetched rows and 4 MiB of result data in total, with a
1 MiB per-row JSON ceiling; a resource error is explicit rather than returning a
silently incomplete result. Include limits are intentional per-parent selections.
Legacy read bounds and the separate interface output/node limits also apply.
`query.q` is at most 200 bytes and page indices at most 10,000.

This edition implements first/firstOrFail/many/paginate/count, typed scalar
parameters, checked filters, explicit projections, ordering and batched nested
reference includes on SQLite, PostgreSQL and MySQL 8. General-purpose joins,
grouping/having, reusable query composition, arbitrary relationship predicates,
relationship aggregates and advanced aggregates remain
outstanding. Existing derivations support count and integer sum. Portable arithmetic
predicates remain unavailable. Do not assume an ORM method exists unless documented.

## Complete application example

Start with the editable authentication scaffold:

```sh
axiom create album-demo --auth
cd album-demo
```

Keep its configuration, auth HTML files and design.css. Replace app.ax with the
complete code below. This example deliberately chooses optional verification and
public member registration; the [native auth reference](native-authentication.md)
explains the access implications. Photo is an application record here, not a
managed upload asset.

<!-- file: app.ax -->
```axiom
app AlbumDemo {
  reactive true;
  identity {
    enabled true;roles [member];registration public;
    emailVerification optional;
  }
  entity Album {
    name:text(1,120);owner:ref User;
    hasMany photos Photo via album;
    read [member] owned owner;create [member] owned owner;
  }
  entity Photo {
    name:text(1,120);album:ref Album;owner:ref User;
    read [member] owned owner;create [member] owned owner;
    index [album];
  }
  transition AddAlbum on Album {
    allow [member];create;set owner=actor.user;
  }
  transition AddPhoto on Photo {
    allow [member];create;set owner=actor.user;
  }
  query AlbumById {
    input id:uuid;from Album;select [name];
    where row.id==input.id;firstOrFail;
    include photos {select [name];orderBy name ascending;limit 20;}
  }
  page "/albums" {
    title "Albums";allow [member];
    query albums {
      from Album;select [name];orderBy name ascending;paginate;limit 10;
    }
    html {
      <main>
        <nav><a href="/account">Account</a></nav><h1>Your albums</h1>
        <form ax-action="AddAlbum">
          <label>Name<input name="name" minlength="1" maxlength="120" required></label>
          <button>Create album</button><p data-ax-error role="alert"></p>
        </form>
        <p ax-if="albums.items.count==0">No albums on this page.</p>
        <article ax-each="album in albums.items">
          <a href='{{"/albums/"+album.id}}'>{{album.name}}</a>
        </article>
        <a ax-if="albums.hasPrevious" href='{{"/albums?page="+albums.previousPage}}'>Previous</a>
        <a ax-if="albums.hasNext" href='{{"/albums?page="+albums.nextPage}}'>Next</a>
      </main>
    }
  }
  page "/albums/{id}" {
    title "Album";allow [member];
    query album AlbumById {id route.id;};
    html {
      <main>
        <a href="/albums">All albums</a><h1>{{album.name}}</h1>
        <p>{{album.photos.count}} loaded photos</p>
        <ul><li ax-each="photo in album.photos">{{photo.name}}</li></ul>
        <form ax-action="AddPhoto">
          <input type="hidden" name="album" value="{{album.id}}">
          <label>Photo name<input name="name" minlength="1" maxlength="120" required></label>
          <button>Add photo record</button><p data-ax-error role="alert"></p>
        </form>
      </main>
    }
  }
  component AuthLayout {prop title:text;template "components/auth-layout.ax.html";}
  page "/" {title "Your application";allow [anonymous,member];template "pages/home.ax.html";}
  page "/login" {title "Sign in";allow [anonymous];guestRedirect "/account";template "pages/login.ax.html";}
  page "/register" {title "Register";allow [anonymous];guestRedirect "/account";template "pages/register.ax.html";}
  page "/forgot" {title "Recover access";allow [anonymous,member];template "pages/forgot.ax.html";}
  page "/reset" {title "Reset password";allow [anonymous,member];template "pages/reset.ax.html";}
  page "/verify" {title "Verify email";allow [anonymous,member];template "pages/verify.ax.html";}
  page "/confirm-email" {title "Confirm email change";allow [anonymous,member];template "pages/confirm-email.ax.html";}
  page "/check-email" {title "Check your email";allow [anonymous,member];template "pages/check-email.ax.html";}
  page "/account" {title "Your account";allow [member];template "pages/account.ax.html";}
}
```

Replace tests/home.json with this isolated application suite:

<!-- file: tests/home.json -->
```json
[
  {"path":"/","status":200,"contains":"Your application"},
  {"path":"/actions/AddAlbum","method":"POST","actor":{"name":"alice","role":"member"},"input":{"name":"Summer"},"status":200,"save_as":"album"},
  {"path":"/actions/AddPhoto","method":"POST","actor":{"name":"alice","role":"member"},"input":{"name":"Beach","album":{"$result":"album.id"}},"status":200},
  {"path":"/albums/{id}","record":"album","actor":{"name":"alice","role":"member"},"status":200,"contains":"Beach"},
  {"path":"/albums/{id}","record":"album","actor":{"name":"bob","role":"member"},"status":404},
  {"path":"/albums","actor":{"name":"bob","role":"member"},"status":200,"not_contains":"Summer"}
]
```

```sh
axiom check
axiom test
axiom dev
```

Register at http://localhost:3000/register, then log in and open
http://localhost:3000/albums. Create an album, open its link and add photo records.
The test runner uses an isolated database and trusted fixture sessions; test users
are not production accounts. Development records persist in private local SQLite.
Business rules, read projections, routes, markup and styles are yours. AXIOM
supplies checked queries, sessions, policy enforcement, transaction/reference
validation, action transport, escaping and reactive page refreshes.
