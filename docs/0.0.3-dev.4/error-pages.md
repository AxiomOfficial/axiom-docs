# Authored error pages

Application authors can design HTTP error screens using the same checked HTML,
CSS, components, slots and optional component JavaScript as ordinary pages. No
framework-branded error component is mandatory.

```axiom
app BrandedErrors {
  css {main {max-width:42rem;margin:4rem auto;font-family:system-ui;}}
  page "/" {title "Home";allow [anonymous];html {<main><h1>Home</h1></main>}}
  error 404 {
    title "Page not found";
    html {
      <main>
        <h1>We could not find that page</h1>
        <p>{{error.message}} ({{error.status}})</p>
        <p>Requested path: {{error.path}}</p>
        <a href="/">Return home</a>
      </main>
    }
  }
  error 403 {
    title "Access unavailable";
    html {<main><h1>This page is unavailable to your account</h1><a href="/">Home</a></main>}
  }
}
```

Replace a checked HTML block with `template "pages/errors/not-found.ax.html";`
to organize the same markup externally. Definitions may live in imported modules,
including namespaced layouts. Declare at most one interface per status code,
400–599. The first field is title, followed by one html/template/view definition.
Styles come from design.css or application/module CSS blocks, preserving page CSP.

Bindings are error.status (integer), error.message (the standard HTTP status
phrase) and error.path (path only, without query values). Values are escaped. The
framework never passes raw SQL errors, exception details, request bodies, tokens
or private session values into the error template. Define application-specific
explanatory text in your own template.

Custom error content is applied to GET navigation requests that accept text/html
with a positive quality value. The original HTTP status, cookies, security headers
and no-store policy remain. JSON requests, POST actions, authentication APIs,
internal browser APIs, file/public-asset routes and health/style resources retain
their original response contract. A 404 stays a 404; rendering a branded screen
does not convert an authorization failure to a success response.

Error rendering does not connect to services or fetch application records. It can
therefore work during a database outage. Authentication display bindings are
anonymous/empty in this context, even when the failed request had a session.
Error templates cannot contain auth forms, transitions or upload actions. Link
to a normal page for an operation that needs current authentication/data. Client
components remain available for local interface behavior.

Ordinary template node/depth/output budgets still apply. If an error interface
cannot render safely, the original error response is preserved. Early transport,
URI-size, server-capacity and rate-limit rejections deliberately use the minimal
response; an overloaded server does not perform extra template work.

Reactive navigation still uses the browser runtime's existing error behavior;
this feature does not introduce arbitrary application error-code routing or replace
application-owned form validation/loading controls. Those controls remain editable
HTML/client code. Author explicit pages and policies for normal application flows.
