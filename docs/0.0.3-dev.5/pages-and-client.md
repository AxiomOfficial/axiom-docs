# Pages, layouts, components and optional JavaScript

The [customer tutorial](customer-feature.md) contains complete page files. This
page explains their bindings and how to extend them. Modules are covered
[separately](modules.md); neither folders nor template filenames create routes.

Inline `html { ... }`, root `css { ... }` and `client { ... }` are also supported.
See the [complete inline example](inline-development.md); external organization is
optional. Both dynamic HTML forms use the same compiler.

## Declare data and a template

```axiom
page "/customers" {
  title "Customers";allow [member];
  data customers Customer [name,email];
  template "pages/customers.ax.html";
}
component Layout {prop title:text;template "components/layout.ax.html";}
```

`Customer` and its policies must already exist. The page declares exactly the
fields available to the template. Metadata `id`/`version` is provided for links
and action bindings. The compiler checks names/types and permitted disclosure;
templates cannot query internal credentials, sessions, secrets or arbitrary SQL.

```html
<!-- components/layout.ax.html -->
<main><h1>{{props.title}}</h1><ax-slot></ax-slot></main>
```

```html
<!-- pages/customers.ax.html -->
<ax-use component="Layout" title="Customers">
  <article ax-each="customer in customers">
    <a href="/customers/{{customer.id}}">{{customer.name}}</a>
    <p ax-if="auth.authenticated">{{customer.email}}</p>
  </article>
</ax-use>
```

`{{expression}}` escapes text/attributes. `ax-each="item in collection"` repeats an
ordinary element; wrap a component in such an element to repeat it. `ax-if` gates
markup with a typed boolean. Component props are explicit and typed (`text`,
integer, boolean, UUID); components cannot reach undeclared caller rows/collections.
Use `<ax-slot name="toolbar">` and caller `<ax-fill name="toolbar">` for named
content, or unnamed `ax-slot` for default content. Collection props are unavailable.

CSS is unrestricted authored `design.css`; use classes and ordinary HTML. Dynamic
URLs are checked, and CSP restricts actual loads. Scripts, event attributes, inline
style handlers, nested/unbound forms and raw executable HTML are rejected in typed
templates. Use the optional client entry for JS. Static `.ax` `html "..."` is trusted
literal markup with no interpolation, not a way to access dynamic fields.

## Actions and forms

```html
<form ax-action="AddCustomer">
  <label>Name<input name="name" required maxlength="120"></label>
  <label>Email<input name="email" type="email" required></label>
  <button>Add customer</button><p data-ax-error role="alert"></p>
  <span data-ax-pending hidden>Saving…</span>
</form>
```

Create/workflow forms omit a record. Update/delete forms add
`ax-record="customer"` inside a bound row. AXIOM supplies endpoint, CSRF, record ID,
version and idempotency fields. You supply the declared business inputs; browser
validation is a convenience, and server contracts/policies remain authoritative.
A declared nullable input must still be supplied as a value/null unless assigned
by the server. Use `data-ax-redirect="/customers"` for a success destination,
particularly after deleting a detail record. `data-ax-error` displays failures;
`data-ax-pending` and `aria-busy` expose progress.

`form ax-auth="login"` binds native auth actions. Its business field names are
`email`, `password`, optional hidden `redirect`, and action-specific token/new
password fields. The editable auth starter has complete forms. Use
`form ax-upload="Photo" ax-record="customer"` with `<input name="file" type="file">`
for a declared asset. These form bindings add security fields automatically.

## Identity, details and search

Bindings include `auth.authenticated`, `auth.email`, `auth.user`, `auth.role`,
`auth.tenant`, `auth.csrf`, `auth.error`; auth presence never grants row authority.
New `query` bindings provide direct single objects, nested relationships and
custom pagination; see [queries](queries-and-relationships.md).
For a legacy detail page, declare `record customers Customer [name,email];` on a
`/customers/{id}` route and iterate its one authorized record in the template.
`route.id` can filter related data, such as `where Note row.customer == route.id;`.
`allow [anonymous]; guestRedirect "/account";` makes a guest-only page. Generic
protected-route links use `/login`; retain that route/alias for custom login URLs.

```html
<label>Search<input type="search" name="q" data-ax-search value="{{query.q}}"></label>
```

Add `reactive true;` at the app root for async forms, search, navigation/history
and DOM updates. Responses remain server-authorized. Keyed lists, dirty inputs,
focus/selection and unchanged library components are preserved where relevant.
Stale GET responses are fenced; 401/403/404 updates clear stale private content.
There is no client-side database copy or trusted client role. Current updates
fetch full authorized SSR HTML and run the page queries; minimal query scheduling,
WebSockets and server-push subscriptions are not implemented.

Small browser-only primitive state can use
`data-ax-state='{"expanded":true}'`, a checkbox with `data-ax-model="expanded"`
and content with `data-ax-show="expanded"`. State values are bounded primitive
strings/numbers/booleans. They do not change or authorize persistent records.

## Custom JS and libraries

At the app root declare `client "client/main.js";`. A component can declare
`client "greeting";` alongside its props/template. The template might contain
`<button type="button">Greet</button>`. In `client/main.js`:

```javascript
import {register} from '/_axiom/client.js';
register('greeting', (element, props, api) => {
  const button = element.querySelector('button');
  api.listen(button, 'click', () => { button.textContent = 'Hello'; });
  return () => { /* dispose third-party resources here */ };
});
```

Setup runs once per mounted component instance. Unchanged components retain their
library-owned children; props/name changes cause cleanup/remount. Setup may be
async: check `api.signal.aborted` after awaits. Return cleanup to release library
instances. `api.listen`, `api.subscribe`, `api.state()` provide managed event/local
state handling; an AbortSignal supports cancellation. Server-rendered props are
frozen input, not an authority token. Use typed props for authorized server data.

Native ESM/relative imports support lazy `import('./vendor/library.mjs')` without
Node. `loadScript('/_axiom/client/vendor/library.js')` deduplicates lazy same-origin
classic scripts. Exported `action(name,input,record)` calls authorized actions;
`context()` returns current CSRF/identity; `refresh()` fetches authorized SSR after
a custom file/integration operation. Custom server calls still need Origin/cookies,
CSRF, validation and permission checks; JS cannot obtain raw server/database access.

Vendor browser packages locally with licenses. Optional `client/packages.json`:

```json
{"packages":[{"name":"your-library","version":"1.2.3","files":{"vendor/library.mjs":"REPLACE_WITH_FILE_SHA256"}}]}
```

This is a manifest format example, not a ready checksum. Compute the real SHA256
of the shipped file; mismatches fail compilation. Versions must be exact, package
names unique. The manifest verifies files; AXIOM does not install/audit npm packages.
Use an established optional bundler externally for npm resolution/tree shaking/
code splitting, then point `client` at its output under `client/`. No bundler or
Node production process is mandatory. Assets are embedded and ETag-revalidated.

`client/` code and props are public to authorized page visitors. Never place
provider tokens, private keys, environment files or server secrets there. CSP
loads scripts/connects from self; it is not an arbitrary external CDN loader.


Authored [HTTP error pages](error-pages.md) use the same HTML and component engine,
with status/path bindings and a database-independent rendering context.
