# Inline and modular application development

AXIOM accepts dynamic checked HTML, CSS and ES modules directly in `app.ax`.
Inline HTML and external `.ax.html` are parsed by the same HTML5 loader and lowered
to the same checked UI nodes. Authorization, escaping, forms, components/slots,
conditions, iteration, reactive updates and uploads have the same contracts.

Legacy `html "<p>literal</p>";` is still static trusted markup with no interpolation.
Use `html { ... }` for checked dynamic templates. Existing typed `view` also works.
Custom `ax-use`, `ax-slot` and `ax-fill` tags need explicit closing tags, as in HTML5; a self-closing slash does not close a custom HTML element.
Raw blocks accept balanced braces; use triple-quoted literals for embedded source
with unmatched literal braces (for example, a JS regex). Source/expansion budgets
apply equally to one large file and modular imports.

## A complete single-file browser application

<!-- file: app.ax -->
```axiom
app InlineGreeting {
  reactive true;
  css {
    main { max-width: 40rem; margin: 4rem auto; font-family: system-ui; }
    button { padding: .6rem 1rem; }
  }
  client {
    import {register} from '/_axiom/client.js';
    register('greeting', (element, props, api) => {
      api.listen(element.querySelector('button'), 'click', () => {
        element.querySelector('output').textContent = 'Hello ' + props.name;
      });
    });
  }
  component Greeting {
    prop name:text;
    client "greeting";
    html {
      <section><p>Welcome {{props.name}}</p><button type="button">Say hello</button><output aria-live="polite"></output></section>
    }
  }
  page "/" {
    title "Greeting";allow [anonymous];
    html {
      <main><h1>My application</h1><ax-use component="Greeting" name="Developer"></ax-use></main>
    }
  }
}
```

Replace the starter's home test too:

<!-- file: tests/home.json -->
```json
[{"path":"/","status":200,"contains":"My application"}]
```

Create a fresh application, replace the two files above and run:

```sh
axiom check
axiom test
axiom dev
```

Open http://localhost:3000. No database,
external mail service, Node runtime or framework source checkout is required.
The CLI still needs the documented native build toolchain.

Inline CSS is appended after `design.css` at `/style.css`. It can also live in an
imported module; import order determines cascade order. Inline JavaScript is emitted
as a same-origin ES-module asset, not an executable script tag in the page. CSP
therefore keeps unsafe-inline disabled. The browser module API is unchanged.
Do not embed secrets in JS/CSS/templates: these are intentionally browser-visible.

## Authentication and dynamic data

```axiom
page "/login" {
  title "Sign in";allow [anonymous];guestRedirect "/account";
  html {
    <main class="auth-page">
      <h1>Welcome back</h1>
      <form ax-auth="login">
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" required></label>
        <input type="hidden" name="redirect" value="/account">
        <button>Sign in</button><p data-ax-error role="alert"></p>
      </form>
    </main>
  }
}
```

This is a page declaration to add to an app with enabled identity, the native
provider and an authored /account destination. All authentication operation forms
are covered in the [native reference](native-authentication.md).

For entity/asset data, declare the same `data`/`record` bindings and selected fields
as external templates. Use `ax-each`, `ax-if`, `ax-action`, `ax-record`, `ax-upload`,
`ax-use`, `ax-slot` and `ax-fill` unchanged. Form endpoints and security fields are
compiled, not manually supplied by HTML. Inline markup cannot add arbitrary event
handlers, script/style tags or unsafe URLs. Use CSS/client blocks for authored code.

## Inline component modules

Instead of registering a component from the root entry, its own inline client
can export its setup function:

```axiom
component Counter {
  client {
    export default function(element, props, api) {
      let count = 0;
      api.listen(element.querySelector('button'), 'click', () => {
        element.querySelector('output').textContent = String(++count);
      });
      return () => { /* release library resources */ };
    }
  }
  html {<section><button type="button">Count</button><output>0</output></section>}
}
```

AXIOM emits/imports this module and registers its private component name through
the same lifecycle bridge. Do not register that private name yourself. Setup gets
frozen typed props, cancellation/cleanup, listeners and state helpers. JavaScript
syntax/runtime errors remain browser diagnostics, as with external ES modules.

For literal code with unmatched braces:

```axiom
client """export const closingBrace = /}/;""";
```

## Equivalent external organization

Replace a page's `html { MARKUP }` with `template "pages/name.ax.html";` and place
the same markup in that file. Replace a component's HTML similarly. Move root JS
into `client/main.js` and declare `client "client/main.js";`. Move CSS into
`design.css`. Imports can split entities, transitions, templates/components/pages
and CSS into `.ax` modules; root capabilities remain in the root app.
See [modules](modules.md) for complete equivalent feature code and namespaces.

Third-party ES modules can be imported by either inline or external client code.
Ship vendor assets under client/ with exact package versions/checksums as described
in [client libraries](pages-and-client.md). AXIOM does not fetch CDN code, run npm,
or turn a package name into a dependency installer. Vendored code stays subject
to the same budgets and CSP; an inline entry may import ordinary external vendor
files. Inline email templates use their own documented email capability contract;
page HTML does not send mail by itself.


## Inline library source and exact-byte literals

Use a delimiter-framed literal when source contains unmatched braces or embedded
triple quotes. The closing delimiter occupies its own line. The newline before
that delimiter belongs to the source and therefore to its checksum.

```axiom
library Example {
  version "1.0.0";
  sha256 "43911a549b32fc079e941eb0153d2e1c19d0fd233b4ec22a7fdd7fa02f02f0ff";
  javascript <<EXAMPLE
export const label = "Pinned module";
EXAMPLE;
}
client {
  import {label} from '/_axiom/client/libraries/Example.js';
  console.log(label);
}
```

Place both declarations in the app block. AXIOM validates an exact version and
SHA-256 of the literal UTF-8 bytes and emits an ordinary same-origin module.
It does not fetch a library merely because a name/version is declared. Use this
for actual vendored browser-compatible ES modules, preserve upstream licensing,
and declare each dependency it imports. Change the checksum when its bytes change.
Library declarations may also be namespaced through module imports; their emitted
asset paths include that qualified name. External vendored files remain supported.
