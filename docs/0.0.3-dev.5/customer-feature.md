# Build a customer feature from scratch

This tutorial uses SQLite/native auth, ordinary editable auth pages and reactive
HTML. It needs no database server, OIDC, SMTP, ClamAV, Node or framework checkout.
It implements owner-private customers with create/read/update/delete and search.

## 1. Start a new auth app

```sh
axiom create customer-demo --auth
cd customer-demo
```

Use a new destination; `create --auth` cannot merge into an existing GitHub clone.
For an existing clone, make a temporary auth scaffold with the same matching CLI,
review/copy its ordinary auth pages/layout and declarations into your application,
then add the feature below. Do not overwrite existing business code/data/config.
Keep the scaffold's SQLite/native config, `design.css` and editable auth page files.

## 2. Replace `app.ax`

The following is the complete root file, including bindings for all generated
auth pages. Registration remains invitation-only. Ownership is assigned by the
server, not accepted as a browser input.

<!-- file: app.ax -->
```axiom
app CustomerDemo {
  reactive true;
  identity {enabled true;roles [member,operator];operators [operator];registration invitationOnly;}
  entity Customer {
    name:text(1,120);
    email:email;
    owner:ref User;
    read [member] owned owner;
    create [member] owned owner;
    update [member] owned owner;
    delete [member] owned owner;
    index [name];
  }
  transition AddCustomer on Customer {
    allow [member];create;set owner=actor.user;
  }
  transition EditCustomer on Customer {
    allow [member];update;inputs [name,email];
  }
  transition DeleteCustomer on Customer {allow [member];delete;}
  derive CustomerCount on Customer {allow [member];count;}
  component CustomerLayout {prop title:text;template "components/customer-layout.ax.html";}
  page "/customers" {
    title "Customers";allow [member];
    data customers Customer [name,email];
    template "pages/customers.ax.html";metric CustomerCount;
  }
  page "/customers/{id}" {
    title "Customer";allow [member];
    record customers Customer [name,email];
    template "pages/customer.ax.html";
  }
  component AuthLayout {prop title:text;template "components/auth-layout.ax.html";}
  page "/" {title "Your application";allow [anonymous,member,operator];template "pages/home.ax.html";}
  page "/login" {title "Sign in";allow [anonymous];guestRedirect "/account";template "pages/login.ax.html";}
  page "/register" {title "Register";allow [anonymous];guestRedirect "/account";template "pages/register.ax.html";}
  page "/forgot" {title "Recover access";allow [anonymous,member,operator];template "pages/forgot.ax.html";}
  page "/reset" {title "Reset password";allow [anonymous,member,operator];template "pages/reset.ax.html";}
  page "/verify" {title "Verify email";allow [anonymous,member,operator];template "pages/verify.ax.html";}
  page "/confirm-email" {title "Confirm email change";allow [anonymous,member,operator];template "pages/confirm-email.ax.html";}
  page "/check-email" {title "Check your email";allow [anonymous,member,operator];template "pages/check-email.ax.html";}
  page "/account" {title "Your account";allow [member,operator];template "pages/account.ax.html";}
}
```

## 3. Add the layout and customer pages

<!-- file: components/customer-layout.ax.html -->
```html
<main class="customers">
  <nav><a href="/">Home</a><a href="/customers">Customers</a><a href="/account">Account</a></nav>
  <h1>{{props.title}}</h1><ax-slot></ax-slot>
</main>
```

<!-- file: pages/customers.ax.html -->
```html
<ax-use component="CustomerLayout" title="Customers">
  <label>Search<input type="search" name="q" data-ax-search value="{{query.q}}"></label>
  <section>
    <article ax-each="customer in customers">
      <a href="/customers/{{customer.id}}">{{customer.name}}</a>
      <p>{{customer.email}}</p>
    </article>
  </section>
  <h2>Add customer</h2>
  <form ax-action="AddCustomer">
    <label>Name<input name="name" required maxlength="120"></label>
    <label>Email<input name="email" type="email" required></label>
    <button>Add customer</button><p data-ax-error role="alert"></p>
    <span data-ax-pending hidden>Saving…</span>
  </form>
</ax-use>
```

<!-- file: pages/customer.ax.html -->
```html
<ax-use component="CustomerLayout" title="Customer">
  <section ax-each="customer in customers">
    <h2>{{customer.name}}</h2>
    <form ax-action="EditCustomer" ax-record="customer">
      <label>Name<input name="name" value="{{customer.name}}" required maxlength="120"></label>
      <label>Email<input name="email" type="email" value="{{customer.email}}" required></label>
      <button>Save customer</button><p data-ax-error role="alert"></p>
    </form>
    <form ax-action="DeleteCustomer" ax-record="customer" data-ax-redirect="/customers">
      <button>Delete customer</button><p data-ax-error role="alert"></p>
    </form>
  </section>
</ax-use>
```

Style these classes/tags in your root `design.css`. No CSS framework is required.
`/style.css` is already included. AXIOM adds CSRF, IDs, versions and idempotency;
the form supplies only the action's business inputs. The detail record projection
restricts edits/links to the authorized route record. `reactive true` makes actions,
search and navigation asynchronous; server policies remain authoritative.

## 4. Add application tests

Keep or replace the starter home tests. Add this file:

<!-- file: tests/customers.json -->
```json
[
  {"path":"/customers","status":200,"contains":"Sign in"},
  {"path":"/actions/AddCustomer","method":"POST","actor":{"name":"alice","role":"member"},"input":{"name":"Acme","email":"acme@example.test"},"status":200,"save_as":"customer"},
  {"path":"/customers","actor":{"name":"alice","role":"member"},"status":200,"contains":"Acme"},
  {"path":"/customers","actor":{"name":"bob","role":"member"},"status":200,"not_contains":"Acme"},
  {"path":"/customers/{id}","record":"customer","actor":{"name":"alice","role":"member"},"status":200,"contains":"Acme"},
  {"path":"/actions/EditCustomer","method":"POST","record":"customer","actor":{"name":"alice","role":"member"},"input":{"name":"Acme Updated","email":"acme@example.test"},"status":200,"save_as":"updated"},
  {"path":"/actions/DeleteCustomer","method":"POST","record":"updated","actor":{"name":"alice","role":"member"},"status":200},
  {"path":"/customers","actor":{"name":"alice","role":"member"},"status":200,"not_contains":"Acme Updated"}
]
```

```sh
axiom check
axiom test
```

Tests use isolated temporary SQLite state and synthetic actor sessions. They do
not create a real Alice/Bob login in your development database. The starter's two
home assertions plus these eight should pass. Browser auth/UI requires the next step.

## 5. Start the app and create an invited account

```sh
axiom dev
# Stop once with Ctrl-C after SQLite initializes, then:
axiom identity invite --profile development --email you@example.test --role member
axiom dev
```

Open http://localhost:3000/forgot, enter that email and submit. In another terminal:

```sh
axiom mail list
axiom mail show --id MESSAGE_UUID
```

Replace MESSAGE_UUID with the listed recovery message ID, open its private reset
link and choose a password (12–1024 bytes). Sign in at `/login`, then open
http://localhost:3000/customers. This invitation workflow proves mailbox ownership
and sets the first password without a privileged password endpoint.

To deliberately permit public signup instead, change `registration invitationOnly;` to
`registration public;` inside identity and use `/register`; confirm its private mail link before login.
Never grant an operator role through public registration. Edit the generated
registration text to reflect your chosen policy. Local capture never sends email.

Add a customer, search, open/edit it, then delete it. Another account cannot read
it because the row policy checks its owner. Refresh/restart to confirm persistence.
The account pages implement password/email changes and session controls separately
from your Customer data model.

## 6. Grow the app

To split this exact feature into `state/customers.ax`, follow [modules](modules.md);
capabilities/configuration remain central and names/behavior can stay unchanged.
Add Note relationships, declared effects/files and optional browser libraries
using [language](application-language.md), [services](services.md) and
[pages/client](pages-and-client.md). Those are explicit extensions, not automatic
features added to this tutorial by the framework.

When ready, follow [build/deploy/update](build-and-deploy.md). Do not deploy this
local HTTP/log-mail profile to the internet as production.
