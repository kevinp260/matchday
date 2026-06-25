## Setup

Two components — `AppHeader` and `RosterRow` — call `useNavigate`/`useMutation`/`useQueryClient`/`<Link>` and throw if mounted without both a router and a `QueryClient` in context. Wrap any screen that uses them:

```jsx
const queryClient = new QueryClient();

<QueryClientProvider client={queryClient}>
  <MemoryRouter>{/* your screen */}</MemoryRouter>
</QueryClientProvider>
```

Brand fonts (Space Grotesk for headings, Inter for body, JetBrains Mono for the mono accents) are **not** bundled — the host app loads them via a Google Fonts `<link>`, not `@font-face`. Include it once per page or the design falls back to system fonts:

```html
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
```

## Styling idiom

No utility classes, no CSS-in-JS — plain semantic class names on real elements, styled from `styles.css`'s `:root` tokens (`var(--token)`). Reuse these names verbatim; don't invent new ones.

| Family | Classes |
|---|---|
| Page shell | `page-shell`, `page-header`, `page-header-title`, `page-header-subtitle`, `page-header-actions`, `card`, `card-grid` |
| Buttons | `btn`, `btn-primary`, `btn-ghost`, `btn-danger`, `btn-block` |
| Forms | `field`, `field-row`, `label`, `select-trigger`, `inline-form`, `divided-list`, `divided-list-item` |
| Status / tags | `status` + `s-go`/`s-maybe`/`s-out`, `pill`, `badge`, `tag`, `cap` |
| Icons | `icon-btn` (32px tappable wrapper for the `*Icon` components) |

Key tokens: ink scale `--ink`/`--ink-2`/`--ink-3`, brand `--brand`/`--brand-strong`/`--brand-tint`, semantic `--success`/`--warning`/`--danger` (each with a `-tint`/`-on-tint` pair), pitch accent `--pitch`/`--pitch-tint`, radii `--r-sm`/`--r-md`/`--r-lg`/`--r-pill`, type stacks `--display` (Space Grotesk), `--body` (Inter), `--mono` (JetBrains Mono). All tokens have a `@media (prefers-color-scheme: dark)` override — never hardcode a hex color.

## Where the truth lives

`styles.css` at the bundle root is the token source (its `@import` closure, including `_ds_bundle.css`, is everything a rendered design receives). Each component's own `.prompt.md` documents its real call sites; read it before composing — several components (`PageHeaderAction`/`PageHeaderTitle`/`PageHeaderSubtitle`) only do anything inside this app's specific route-outlet layout and render nothing standalone.

## Example

```jsx
<div className="card">
  <div className="page-header-title">
    <h1>Squad</h1>
  </div>
  <div className="field-row">
    <div className="field">
      <span className="label">Availability</span>
      <button className="btn btn-primary" type="button">Save</button>
      <button className="btn btn-ghost" type="button">Cancel</button>
    </div>
  </div>
</div>
```
