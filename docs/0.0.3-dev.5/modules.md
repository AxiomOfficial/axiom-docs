# Single-file and modular applications

Both approaches build the same kind of application. Modules organize declarations;
they are not separate servers, packages, databases or frontend applications.
There is still one `app.ax`, central configuration, compiled application and
security model. Start in one file and split when it helps your team.

## Keep everything in `app.ax`

The [customer tutorial](customer-feature.md) puts its entity, actions, derivation,
component bindings and routes in `app.ax`. That is a supported design. HTML/CSS can
still be external while all `.ax` declarations remain in that file.

## Split the same customer feature

After completing the tutorial, create `state/customers.ax` with this exact content.
Move (do not duplicate) its Customer/transition/derivation declarations out of
`app.ax` and add `import "state/customers.ax";` inside the root app block.
Keep identity/reactive settings, components and all page declarations in the root.
No operational configuration or tests need changing.

<!-- file: state/customers.ax -->
```axiom
module CustomerFeature {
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
}
```

Your structure becomes:

```text
app.ax                  # root capabilities, import, component and routes
state/customers.ax      # complete business feature
pages/customers.ax.html # list/create UI
pages/customer.ax.html  # edit/delete UI
components/             # editable layouts/auth components
axiom.config.toml        # one operational config for the whole app
```

Run `axiom check` and `axiom test` again. An unaliased import preserves the names
`Customer`, `AddCustomer`, etc. Splitting the file without changing declarations
or names does not require a database migration. Rebuild for production as usual.
Moving/renaming a file does require updating imports, but is different from
renaming an entity or adding an import namespace.

## Import rules

```axiom
import "state/customers.ax";
import "state/catalogue.ax" as Catalogue;
```

These are declarations **inside** an `app` or `module` block. Paths are relative
to the importing `.ax` file, not the shell's working directory. Nested imports are
allowed. Only explicitly imported files load; there are no folder scans, glob
imports, exports, package downloads or JavaScript-style default imports.
An imported file must start with `module Label { ... }`, not `app`.

The module label describes the source unit. `module CustomerFeature` alone does
**not** introduce a namespace. Without `as`, its declarations share the importing
namespace and can be referenced by other unaliased modules in that namespace.
Declaration order across loaded files does not determine database-table order.
Duplicate definitions, unknown references and import cycles fail compilation.
Paths/symlinks cannot escape the application directory. Current budgets are
128 module files and depth 32, 1 MiB per source and 4 MiB combined source.

## Namespaces: use `as` explicitly

For a self-contained feature, `import "state/catalogue.ax" as Catalogue;` prefixes
its entity/action/derive/effect/asset/component/workflow names. A module containing
`Product` and `AddProduct` becomes `Catalogue.Product` and `Catalogue.AddProduct`.
The caller uses qualified names, for example:

```axiom
page "/catalogue" {
  title "Catalogue";allow [member];
  list Catalogue.Product [name];
  form Catalogue.AddProduct;
}
```

Inside that imported module, use its local names (`Product`, `AddProduct`). Nested
aliases accumulate (`Catalogue.Inventory.Item`). Routes remain the explicitly
written URL strings; an alias does not add `/catalogue` to a route automatically.
Do not import two pages with the same route and expect namespacing to resolve it.

Namespaces affect compiled declaration/physical entity names. Adding/removing an
alias on an existing stateful feature is a schema/name change, not a cosmetic
folder move, and is not automatically migrated. Choose stable names.

## Cross-module relationships and actions

For shared domain models, unaliased modules are the simplest choice. For example,
import both `state/customers.ax` above and this `state/notes.ax` at the root:

```axiom
module NotesFeature {
  entity Note {
    body:text(1,500);
    customer:ref Customer;
    owner:ref User;
    read [member] owned owner;
    create [member] owned owner;
    delete [member] owned owner;
  }
  transition AddNote on Note {allow [member];create;set owner=actor.user;}
  transition DeleteNote on Note {allow [member];delete;}
}
```

`Customer` resolves to the shared Customer declaration. Modules do not duplicate
identity or weaken row/reference permissions. A PostgreSQL workflow in another
unaliased module can compose these declared entities/actions within the same
transaction; portable workflow restrictions still apply.

Within an aliased module, references are qualified relative to that module's
namespace. There is no implemented absolute/root namespace escape syntax. Do not
assume an aliased Notes module's `ref Customer` points to a root sibling Customer;
it points to `Notes.Customer`. Use unaliased shared-domain modules, or keep the
referenced declarations/imports inside the same namespaced feature.

## Moving pages and components

A `.ax` page module contains `page "/customers" { ... }` declarations; it is not
an HTML template. A `.ax.html` file contains markup and must be referenced by a
page/component `template` statement. Component declarations and their templates
are separate too.

Template paths are relative to the `.ax` file that declares them. If a page moves
from root `app.ax` to `pages/routes.ax`, change `template "pages/customers.ax.html";`
to `template "customers.ax.html";`. If it moves to `state/customers.ax`, use
`template "../pages/customers.ax.html";`. Such relative paths must still resolve
inside the project. Imports are anchored to their own importing file similarly.

Only the root declares identity, roles/operators/registration, tenancy, reactive
mode and the client entry. A module can define business entities/actions/effects,
derivations, assets, components and pages. Central services/profiles stay in
`axiom.config.toml`; modules cannot secretly provision services or grant roles.

## Practical choices

Group related model, policies, transitions and effects into one feature module.
Split page/component modules only when it improves navigation. Keep shared models
unaliased when several features use them; use aliases for self-contained features
or collisions. There is no mandatory `models/`, `controllers/` or API directory.
Run the same `check`, `test`, `dev`, `build` and migration commands for either style.
