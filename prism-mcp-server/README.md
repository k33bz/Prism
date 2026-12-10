# Prism MCP Server

A [Model Context Protocol](https://modelcontextprotocol.io) server that exposes the **Prism component catalog** (3,687 self-contained CSS/SVG facets in 18 galleries, themed by 17 design systems in dark and light) the **AWS architecture diagram kit** (87 animated gallery diagrams) and the **terminal catalog** (435 prism-term facets for the command line) as tools for agents.

An agent can ask for *"a KPI dashboard with revenue over time and the plan mix, in Duolingo Light"* and get the right components, themed and composed into **production-ready HTML/CSS**, or for *"a three-tier VPC with its security group rules"* and get an animated AWS diagram, a PNG or a draw.io file.

- **Zero runtime dependencies**: pure Node.js (18 or later). Speaks MCP JSON-RPC 2.0 over stdio, the transport Claude Desktop, Claude Code and the Anthropic API use for local MCP servers.
- **Reads the authoritative catalog**: `Prism.html` (the embedded `#prism-catalog` JSON island) or `catalog/manifest.json`.
- **Hot reload**: edits to the catalog file are picked up without a restart.
- **Picks by intent**: every facet carries derived selection metadata (role, layer, dataShape, motion), and `recommend_effects` maps a plain request onto it.
- **Applies like the app**: `compose` prepends the theme token block, returns the attributes the app stamps on `<html>`, the JS initializers with their source, and a standalone page on request.
- **Terminal catalog too**: the same server exposes Prism's **terminal facets** (the [`prism-term`](../prism-term) spinners, progress bars and counters, charts, TUI controls, ops views and animated scenes) from the `#prism-terminal-catalog` island, so an agent can find *"an ASCII-safe spinner for a serial console"* and get the command that runs it.

---

## Quick start

```bash
cd prism-mcp-server

# Inspect the catalog (no server; prints stats and exits)
node cli.js info

# List the available tools
node cli.js tools

# Run the MCP server over stdio
node cli.js start --catalog ../Prism.html
```

Because it has no dependencies, there is nothing to `npm install`. (`npm link` or `npm i -g .` will expose the `prism-mcp` binary if you want it on your `PATH`.)

### CLI

```
prism-mcp start [options]     Run the MCP server over stdio (default command)
prism-mcp info  [options]     Print catalog metadata + stats, then exit
prism-mcp tools               List available tools, then exit
prism-mcp help                Show help

Options:
  --catalog <path>   Path to Prism.html or catalog/manifest.json
                     (default: ../Prism.html, else ../catalog/manifest.json)
  --terminal-catalog <path>
                     Terminal catalog: a .html with a #prism-terminal-catalog island or a
                     terminal-catalog.json (default: the catalog's Prism.html island, else
                     ../prism-term/catalog/terminal-catalog.json)
  --no-watch         Disable catalog hot reload (both catalogs)
  --log-level <lvl>  debug | info | warn | error | silent   (default: info)
```

> **Note on `--port`:** this build speaks MCP over **stdio**, which is how Claude Desktop and the Anthropic API launch local MCP servers (as a subprocess). A `--port` flag is accepted but ignored; an HTTP/SSE transport can be added by implementing another transport against `PrismMCPServer` (see *Architecture*).

---

## Use with Claude Desktop

Add the server to your `claude_desktop_config.json` (see `examples/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "prism": {
      "command": "node",
      "args": [
        "C:/path/to/prism-settings-and-custom-themes/prism-mcp-server/cli.js",
        "start",
        "--catalog",
        "C:/path/to/prism-settings-and-custom-themes/Prism.html"
      ]
    }
  }
}
```

Restart Claude Desktop; the 54 Prism tools appear in the tools menu.

## Use with the Anthropic API

The Messages API accepts local MCP servers via the `mcp_servers` parameter (stdio). Point it at the same `command`/`args` as above. See `examples/anthropic_api.md` for a full request example and a runnable Tool-Runner snippet using the Anthropic SDK.

---

## Paste-ready options

Four options from upstream, all off by default: `get_effect { theme, snippet: true }` returns the facet with the tokens it reads resolved for one theme; `compose`, `compose_with_template` and `export_collection` take `wrapper: true` to add the `.prism-snippet` stage and border-box reset; `get_theme_palette { theme: "prism-dark", includeRefraction: true }` also returns the `--rf-*` layer on its own.

## Choosing and applying components

The `initialize` response carries the same guide as server instructions (with the live counts), so an agent that reads nothing else still knows the path.

### Pick the component

| You need | Ask for | Notes |
|---|---|---|
| Anything, in plain words | `recommend_effects { intent }` | Reads the request into the filters below, ranks the matches (reduced-motion safe and no-JS first), one group per need, and says which rules it applied and what it relaxed. |
| A chart for your data | `search_effects { filters: { dataShapes: [...] } }` | `time-series` (a value over time: line, area, sparkline), `part-to-whole` (shares of one total: donut, pie, stacked 100%, treemap), `comparison` (bars, ranked lists), `distribution` (histogram, box plot), `correlation` (scatter, bubble), `flow` (sankey, funnel, tree, every AWS diagram), `geo` (maps), `single-value` (KPI tile, big number, gauge). |
| A component by purpose | `filters.roles` | `loading` (spinners, skeletons, progress), `feedback` (toasts, alerts, badges, status), `action` (buttons), `input` (fields, toggles, checkboxes), `navigation` (menus, tabs, breadcrumbs), `data-display`, `media`, `decorative`, `ambient`. |
| A backdrop behind content | `filters.usableAsBackground: true` | The authored flag (49 facets). `layer: "background"` is derived from the component type and also covers 40 foreground objects, so filter on the flag. |
| Something that floats | `filters.layers: ["overlay"]` | Toasts, tooltips, notifications, modals. |
| Motion that respects users | `filters.reducedMotionSafe: true`, or `selfAnimates: false` for no motion of its own | reducedMotionSafe means static, or the facet's css stops its animation under `prefers-reduced-motion: reduce`. |
| CSS only | `filters.needsJs: false` | 19 facets need a small JS initializer. |

Unknown `gallery`, `role`, `layer` or `dataShape` values (and an unknown `sort`) are `invalid_argument` errors that list the valid ones; `get_available_filters` and `list_filter_values` enumerate every facet.

### Apply it

1. `get_effect { id }` returns `html`, `css` and `apply`: the theme tokens the facet reads (`themeTokens`), its JS initializer with the source (`initializer`), its motion and what to do when it has no reduced-motion fallback, how to place a backdrop or an overlay, the recolor classes, and the `[data-mode="light"]` note.
2. `compose { ids, theme }` (or `compose_with_template` for a `stack`, `row`, `grid`, `card` or `backdrop` layout) returns one bundle:
   - `css` starts with the **theme token block**: a `:root` with every token of the theme (surfaces, `--control-line`, text, role colors and their on-fill inks `--accent-ink`..`--crit-ink`, font, radius and feel tokens) and `color-scheme`, then the `.c-*` recolor classes, then the deduplicated facet css. `theme` is a theme id (`duolingo-light`: one mode), a design system id (`duolingo`: **Auto**, dark with the light tokens under `prefers-color-scheme: light`, as a first visit to the app), or `none`; the default is `cloudscape` (Auto). `tokens` takes a custom palette instead: `derive_theme`'s `{ dark, light }` pair, or a flat map layered over a theme.
   - `rootAttributes`: `data-mode`, `data-theme`, `data-ds` to set on `<html>`, as the app stamps them. 902 facets carry `[data-mode="light"]` rules (light artwork, softer shadows, AWS icon colorways), so a light theme needs the attribute as well as the tokens. Auto returns `autoScript` instead, which keeps `data-mode` in step with the system.
   - `scripts`: each needed initializer with its source, to run once after the markup is in the page.
   - `apply`: the steps, in words. `document: true` adds a complete standalone HTML page.
3. Reduced motion needs nothing extra for facets with `reducedMotionSafe: true`: their css carries the media query.

### Theme it

A theme is a `:root` token swap over identical HTML and CSS. `get_theme_palette { theme }` returns the `:root` css, `rootAttributes`, the design system's `pair` and `autoCss`; `get_component_variants` and `get_variants_for_theme` show components across themes. For a brand, `derive_theme { accent }` returns a contrast-safe dark and light palette (pass its `{ dark, light }` to `compose` as `tokens`), and `check_theme_contrast` audits any token map or shipped theme.

### Draw an AWS architecture

1. `get_diagram_spec` with no id lists the 87 gallery diagrams (plus the kit example) by family with the kit primitives each uses: `tables`, `flows`, `v6`, `note2` (two-line IPv4 and IPv6 frame notes), `effects`, `poster`, `moment`. Start from the closest one: `sg-chain` for security group rule tables, `v6-dual-stack` for flows, IPv6 packets and dual-stack notes.
2. `resolve_aws_icon` maps any name (text, CloudFormation, Terraform, draw.io, Mermaid, PlantUML, Python diagrams) to an icon id; containers such as a security group or a subnet are frames (`groups[].kind`).
3. Edit the spec and `build_diagram` it: `flows` say the request path (`{ path, reply, text, v6 }`), `tables` are rules and routes cards whose rows light per packet, and `story` returns the compiled windows. Fix the `lint` errors (`lint_diagram` checks without building).
4. `export_diagram` writes an animated or still svg, a moment (`at`, or the spec's `poster`), a PNG, a storyboard (one still per step), draw.io or Mermaid. `import_diagram` goes the other way, from draw.io, Mermaid, PlantUML, D2, CloudFormation or Terraform (`rules: true` draws security group tables).

---

## Tools (78)

### Discovery & search (12)
| Tool | Purpose |
|------|---------|
| `recommend_effects` | From a plain request (`intent`) to ranked facets: reads role, dataShape, backdrop, motion, JS, the AWS gallery and a named theme; one group per need (a dashboard with a trend and a breakdown gets two); `rules` say why, `relaxed` says what was dropped when nothing matched; `next` says how to apply. Optional `filters` add to what the intent says. |
| `list_effects` | List effects with filters (gallery, tag, componentType, role, layer, dataShape, background, new) + pagination. Returns light metadata. |
| `search_effects` | Faceted relevance search: full-text ranking + a `filters` object (gallery, componentType, spectrum, category, **role**, **layer**, **dataShape**, tag [AND], interaction) + boolean flags (incl. `themeSensitive`, **`selfAnimates`**, **`reducedMotionSafe`**, `needsJs`, `usableAsBackground`) + `sort` + pagination. |
| `get_available_filters` | Describe every facet with its top values + counts, the boolean flags (with `themeSensitive`), and valid sort options. |
| `list_filter_values` | Enumerate the full value set for one facet (e.g. all 252 categories) with per-value counts + prefix filtering. |
| `create_saved_search` | Save a named query+filters+sort (session memory) and get an id back. |
| `get_saved_searches` | List saved searches for this session. |
| `execute_saved_search` | Run a saved search by id (with optional sort/limit override). |
| `get_effect` | Full record for one effect incl. production-ready `html`/`css` and the `apply` guide (theme tokens, initializer source, motion, backdrop placement). A missing id is `invalid_argument`; an unknown one returns `not_found` with suggestions. |
| `get_theme_variants` | The default theme block (`tokensCss`, Cloudscape in Auto), the role, on-fill ink and surface tokens, how to recolor an effect, every theme id and the design systems with their dark and light ids. |
| `list_galleries` | All galleries with declared vs. live effect counts. |
| `get_catalog_stats` | Aggregate stats: per-gallery counts, tags, componentTypes, etc. |

> **Facets are grounded in real catalog data.** Available facets: `gallery`, `componentType`, `spectrum` (visual aesthetic), `category`, `role`, `layer`, `dataShape`, `tag`, `interaction`. Interaction values are **normalized** from noisy source data (`tatic` to `static`, `focu` to `focus`, `croll` to `scroll`, multi-value strings/arrays split). The `themeSensitive` facet is **derived** (does the component consume theme tokens?), not a stored field. Saved searches are per-process (in-memory), not persisted to disk.
>
> **Selection metadata.** `role`, `layer`, `dataShape` and `a11y` are derived deterministically from existing fields (componentType, gallery, category, name, interaction, per-facet CSS) by the repo pipeline (`catalog/selection-vocab.json`, `catalog/_derive_selection.mjs`) and gated so they cannot go stale. `role` and `dataShape` also feed full-text ranking (de-hyphenated, so `"time series"` matches `time-series`).

### Component Variant Matrix (3)
| Tool | Purpose |
|------|---------|
| `get_theme_palette` | Token palette for one theme (or all 34): complete token map (on-fill inks, `--control-line`, the pack's `--cs-topnav-*` top bar with `--cs-topnav-accent` where the bar is the accent), overrides vs the Cloudscape Dark base, mode, and a paste-ready `:root{...}` block. One theme also returns `rootAttributes`, `pair` (its design system's dark and light ids), `autoCss` and `autoScript`. Prism ships 17 design systems in dark and light: Cloudscape (`cloudscape-dark` is the base), Duolingo, Mailchimp, Stack Overflow, Monzo, Heroku, Shopify Polaris, GitHub Primer, Ant Design, Firefox Acorn, Material Design 3, Cloudflare Orange, Frutiger Aero, Liquid Glass, Google Cloud Console, Fluent (Azure) and Prism (Refraction). |
| `get_component_variants` | Every theme variant of one component. Prism themes are pure `:root` token swaps over identical HTML/CSS, so this returns the payload **once** plus each theme's token overrides (and the subset the component actually consumes), not N copies. |
| `get_variants_for_theme` | Components rendered under a single theme, each with the token values it uses; supports gallery/componentType/spectrum/tag + `themeSensitiveOnly` filters + pagination. |

> **Variants are token swaps, not copies.** A "variant" is the same component under a different `:root` token set, the exact mechanism Prism's live theme engine uses. Rendering a variant = component `html` + `css` + the chosen theme's token block, with `data-mode` set on `<html>`.

### Themes (2)
Theme derivation with the engine in `catalog/theme-engine/` (zero-dependency ES modules), found beside the catalog file the same way as the AWS kit: `catalog/theme-engine/` next to `Prism.html`, or `theme-engine/` next to `catalog/manifest.json`. Without it both tools return `unavailable`.

| Tool | Purpose |
|------|---------|
| `derive_theme` | Brand inputs (`accent`, optional `name`, `secondary`, `neutral`: brand, cool, warm, neutral or a hex, `mode`, `contrast`: AA or AAA, `radius`, `density`, `font`) in; every theme token for dark and light out, including `--control-line` and an on-fill ink per role (`--accent-ink` to `--crit-ink`). The accent keeps its hue and only its OKLCH lightness moves, per mode, when it misses a floor (4.5:1 text on the panels, 3:1 UI on bg, a readable ink on fills; 7:1 text at AAA). Neutrals keep the brand hue at low chroma; status colors take the conventional hues at the accent's chroma and one shared lightness. Deterministic. Returns `{ name, dark, light, css: { dark, light }, report }`; `report` lists every checked pair (`ratio`, `floor`, `pass`, APCA `apca`) and every moved input with a message such as `accent #ffd400 too light for text on a light panel: darkened to #897000, L 0.88 to 0.55`. Use it with `compose { tokens: { dark, light } }`. |
| `check_theme_contrast` | Audit a token map (`tokens`, partial or full; rgba surfaces are composited) or a shipped `theme` against the same pairs and floors, plus the top bar pairs Prism's theme gate holds (`--cs-topnav-accent`, else `--accent`, as UI on `--cs-topnav-bg`; its ink on that fill). Missing tokens are filled from the Cloudscape base of the `mode` (inferred when omitted) and the shell's top-bar defaults, the way Prism layers a pack, unless `fill: false`. Returns `{ mode, contrast, pass, checked, failures, pairs, skipped, filledFromBase }`. |

### Composition (3)
| Tool | Purpose |
|------|---------|
| `compose` | Merge effects into one bundle themed like the app: css led by the theme token block (`theme`, `tokens`), deduped facet css, merged HTML (AWS icon sprites merged into one), `rootAttributes` or `autoScript`, `scripts` (initializer sources), `apply` (steps), composition `conflicts`/`backgroundConflict`, validation and size metrics; `document: true` adds a standalone page. Optional wrapper element (a plain element name). |
| `compose_with_template` | `compose` plus a layout template: `stack`, `row`, `grid`, `card` (each effect in a padded panel: a dashboard of tiles) or `backdrop` (a hero: the first backdrop is stretched behind the other effects). |
| `validate_composition` | Check a set of ids composes cleanly without building output: missing ids, JS needs, `conflicts` (CSS selectors two effects define differently, so the later silently wins when bundled) and `backgroundConflict` (more than one backdrop: only one renders). |

### Content creation (3)
| Tool | Purpose |
|------|---------|
| `create_facet` | Validate + register a new facet into the live catalog (in-memory, instantly discoverable). |
| `update_facet` | Update fields of an existing facet, re-validated. |
| `validate_facet` | Validate a facet definition (id/kebab-case, metadata, HTML presence, CSS soundness, token references: every theme token, the on-fill inks and `--control-line` included) without creating it. |

### Catalog management (3)
| Tool | Purpose |
|------|---------|
| `get_catalog_metadata` | Catalog name/version/source/counts, source path, hot-reload status. |
| `export_collection` | Export a self-contained bundle from a saved `collectionId`, an explicit set of `ids`, or a whole gallery, themed like `compose` (`theme`, `tokens`). `format`: `bundle` (CSS+HTML+scripts, default), `document` (full `<html>` with the root attributes and the initializers), or `schema` (portable `prism-collection-1.0` JSON, saved collections only). |
| `get_token_reference` | Canonical token reference: the default theme block, every token with its purpose (surfaces, `--control-line`, text, roles, on-fill inks, font, radius, feel, the top bar), the recolor classes and the root attributes. |

### AWS Architecture Icons (3)
The official AWS Architecture Icons behind the AWS Architecture gallery, read from the gallery's embedded sprite in `Prism.html` (or `catalog/aws-icons/aws-icons.json` beside a manifest). The sprite carries names and aliases; with `Prism.html` the server also merges the metadata of `catalog/aws-icons/aws-icons.json` beside it (crosswalks, short names, status) when that file is present. Names resolve through `catalog/aws-icons/resolve.mjs`, the resolver `awd.mjs` and the importers use; a server copied out of the repository falls back to word-start search. The gallery's own diagrams already carry their icons in `get_effect` html; these serve new diagrams.

| Tool | Purpose |
|------|---------|
| `search_aws_icons` | Search icons by words over name, id, service, category, aliases and crosswalk names (`query`, optional `kind`: service, resource, group, category; `limit`, `offset`). Words match whole words or word starts (`ecr` never finds Secrets Manager); exact names, abbreviations and old names (S3, NACL, DAX, Elasticsearch, QuickSight) rank first. Dark/light colorway pairs collapse into one result keyed by the base id; retired and renamed icons carry `status`. A container such as "security group" has no icon: the result carries `frame.group` (`sg`), the frame kind to draw. |
| `resolve_aws_icon` | Pick one icon for a name from any source: free text, draw.io styles, Mermaid/Iconify keys, PlantUML macros, Python `diagrams` classes, CloudFormation or Terraform types (`query`, optional `from`, `props` for property picks such as `{"Type":"network"}` or `{"Engine":"postgres","MultiAZ":true}`, `prefer`: service, resource, node, group). Returns `id` and `name`, `kind` node or group (with the awd frame kind: vpc, pub, priv, sg, az...), `confidence` 0..1, `how`, ranked `candidates`, `warnings` (retired, renamed, missing property, ambiguous, no icon such as the egress-only internet gateway, which the kit draws with `aws-res-vpc-internet-gateway`); `id` is null when nothing is good enough. |
| `get_aws_icon` | One icon, unmodified, as standalone SVG (`format: "svg"`, `size`) or as a `<symbol>` for a page sprite. A colorway base id returns the light-background artwork unless `colorway: "dark"`. Retired, end-of-support and renamed icons include `status` and `warnings`. Unknown ids return `not_found` with suggestions (a typo such as `aws-svc-lamda` gets `aws-svc-lambda`). |

### Collections & favorites (6)
Saved, named sets of effects that persist across sessions (disk-backed JSON). Constraints: name at most 50 chars and unique, description at most 200 chars, at most 5 tags and 50 components; duplicate ids are collapsed.
| Tool | Purpose |
|------|---------|
| `list_collections` | List saved collections as lightweight summaries (most-recently-updated first). |
| `get_collection` | Get one collection incl. its full component list (`{id, name, gallery}`). |
| `create_collection` | Create a named collection; effect ids are validated against the catalog and stored with their name+gallery. |
| `add_to_collection` | Add effects to a collection (dedup + 50-component cap); reports added/skipped. |
| `remove_from_collection` | Remove effects from a collection by id; reports the count removed. |
| `delete_collection` | Delete a collection entirely. |

> Export a saved collection for the Prism.html UI with `export_collection { collectionId, format: "schema" }`: the resulting `prism-collection-1.0` JSON is the cross-surface bridge between the MCP server and the in-browser Collections panel.

### AWS Architecture diagrams (5)
Diagrams as data. A diagram is a JSON spec (schema: `catalog/aws-kit/spec.schema.json`, reference: `catalog/drafts/AWS_KIT.md`) compiled by the same AWS kit that builds the gallery (`catalog/aws-kit/awd.mjs`), found beside the catalog file: `catalog/aws-kit/` next to `Prism.html`, or `aws-kit/` next to `catalog/manifest.json`. Without it all five tools return `unavailable`. The gallery holds 87 diagrams in 11 families: serverless, three-tier, directory, databases, regions, vpc, security (`sg-*`: security groups and network ACLs), ipv6 (`v6-*`: dual stack), transit, endpoints and dns.

| Tool | Purpose |
|------|---------|
| `build_diagram` | Build one diagram spec, or every diagram of a family (`{ version: 1, section, diagrams }`). The spec's primitives: `groups` (frames; a two-line `note: ["10.0.1.0/24", "2001:db8:1::/64"]` shows both CIDRs of a dual-stack subnet), `nodes`, `wires`, the story as `timeline` + `steps` (with `moment` to pin a storyboard frame) or as `flows` (`{ path, reply, text, kind, v6 }`, compiled to packets, rings and numbered steps; `v6` draws IPv6 packets as diamonds), `tables` (rules and routes cards: a row with `on` lights while a packet crosses that wire, the reply included; `t` pins its window), `effects`, `notes`, `marks`, `legend`, and `poster` (the moment a still export shows). Runs the schema and the kit's input checks and returns `{ id, svg, html, errors, lint, story }`: `svg` is one self-contained SVG document (kit CSS, only the icons it uses, the spec in `<metadata id="awd-spec">`; `theme`: auto, light or dark; `still`: no packets), `html` is the bare `<svg class="awd">` the gallery embeds, `story` (a spec with flows) is the compiled timeline and steps. Both are null when `errors` is not empty (typos come back as `nodes[0].lable: unknown property (did you mean label?)`). |
| `get_diagram_spec` | The JSON spec of one gallery diagram by catalog id (`aws-sg-chain`) or spec id (`sg-chain`), from `catalog/aws-kit/json/`: far smaller than the rendered `get_effect` html, and the starting point for an edited copy. Without an id it lists the gallery by family with each diagram's `features` (`tables`, `flows`, `v6`, `note2`, `effects`, `poster`, `moment`, `marks`, `legend`), filterable by `family` and `feature`. Unknown ids return `not_found` with suggestions. |
| `lint_diagram` | Layout findings for a diagram spec or a gallery diagram id, measured on the drawn markup with Arial's real widths: `{ id, errors, findings: [{ severity, code, message, at }], counts, clean }`. Errors are what the gallery build rejects (text across a frame edge, wires through labels or icons, badges on icons, off-canvas, and for tables `table-on-border`, `table-overlap`, `wire-on-table`); warnings include `step-text` and `step-order`; `build_diagram` returns the same findings as `lint`. |
| `import_diagram` | Import a design: draw.io (`.drawio` XML plain or compressed, `.drawio.svg`; `.drawio.png` as `contentBase64`), Mermaid `architecture-beta` or `flowchart`, PlantUML-AWS, D2, CloudFormation (JSON or YAML, CDK synth output, SAM after transform) or Terraform (`terraform show -json` of a plan or a state; raw HCL is refused with what to run) (`from`: auto detects). Icons resolve to the official AWS icons (unmapped shapes become boxes and are listed), groups to AWS frames, the layout fits a kit tile and passes the kit lint, and the source's order (numbered badges or edges, `%% prism: flow`, or for IaC the `flows` sidecar: actors, request flows, stories) becomes the animation. CloudFormation and Terraform infer subnets (public, private or isolated from the route tables), AZ positions, placement and edges, and `report.ledger` lists every fact as derived, assumed (with a question for the customer) or dropped; `params` overrides CloudFormation parameter defaults; without a sidecar IaC has no animation unless `story` is `guess`. `rules` (`true`, a list of security groups, or `{ groups, outbound }`; the sidecar may carry it too) draws security group rules as tables beside the drawing, with console columns (Type, Protocol, Port range, Source), IPv4 and IPv6 sources on their own rows, prefix lists and group references by name, the default all-outbound and the implicit deny muted, and the row that admits each story packet lit while it crosses; every row is a ledger fact and groups left out for room are listed in `report.rules`. Dual-stack subnets show both CIDRs as a two-line frame note, an egress-only internet gateway is drawn, and a sidecar flow with `v6` sends IPv6 diamonds. Returns `{ spec, svg, report: { from, issues, unmapped, tile, lint, ledger?, rules? } }`. |
| `export_diagram` | Export a gallery diagram (`id`) or a spec to `drawio` (opens in diagrams.net with the official AWS shapes; the Prism spec, tables included, rides on a hidden layer so a re-import restores the animation), `mermaid` (flowchart with AWS icon shapes, or `dialect: architecture-beta` for a consistent grid), a standalone `svg` (`still` for the static diagram, `at: 0.5` or `at: 'poster'` to freeze the animation at a moment, failed frames red, packets in place and table rows lit), a `png` of such a moment (headless Chrome or Edge on the server; `scale`, default 2; `at` defaults to the poster), or a `storyboard`: one still per numbered step. Returns `{ to, text }`, `{ to, at, width, height, base64 }` for a PNG, or `{ to, frames: [{ n, at, text, svg }] }`. An unknown `to` is `invalid_argument`. |

### Terminal catalog (5)
Prism's terminal facets: everything [`prism-term`](../prism-term) draws in a terminal (scenes, spinners, progress bars and counters, charts, text art, TUI controls, diagrams and Linux/ops views), sorted into galleries and categories like the web catalog.

| Tool | Purpose |
|------|---------|
| `list_terminal_galleries` | Galleries with their categories and declared vs. live facet counts. Start here. |
| `list_terminal_facets` | Filter by `gallery`, `category`, `kind`, `tag`/`tags` (AND), exact `glyphs`/`color` requirement, **what the target terminal supports** (`maxGlyphs`: ascii < unicode < braille < sextant; `maxColor`: mono < 16 < 256 < truecolor), `animated`, and a size budget (`maxWidth`/`maxHeight` against each facet's minimum size) + pagination. Light records with run commands. |
| `search_terminal_facets` | Ranked text search over title, id, tags, category/gallery and description (*"braille spinner"*, *"download progress eta"*), combinable with every filter above; each hit carries its `score`. |
| `get_terminal_facet` | Full record: metadata, tunable `params` (`--set key=value`), run commands (`usage.cli` / `usage.npx` / `usage.snapshot` / `usage.curl` / `usage.code`), the facet's ES-module `source` with its `imports` (relative to `module`), the `"_"` gallery helper modules it needs as `helpers: [{ path, source }]`, and a plain-text `preview` frame. Engine modules (`prism-term/src/*.js`) are never included: they ship in the package. `includeSource` (source + helpers) / `includeHelpers` / `includePreview` trim it. |
| `get_terminal_catalog_stats` | Totals per gallery, kind, glyph and colour requirement, animated vs. still, top tags, the engine package, the catalog `schema` and number of `sourceModules`, and which source was loaded. |

**Using a facet an agent found:** run its `usage.cli` (`prism-term play <id>`, with the package installed) or `usage.npx` (no install: `npx -y --package=https://prism.k33bz.com/dl/prism-term.tgz prism-term play <id>`, Node 18 or later), or in code `import { play, findFacet } from 'prism-term'; await play(findFacet('<id>'))`. `usage.curl` prints a still frame in any terminal (`curl -sL https://prism.k33bz.com/f/<id>`).

**Where it comes from.** The terminal catalog is derived from `prism-term/src/facets/**` by `prism-term/scripts/build-catalog.mjs` (`npm run catalog` writes `prism-term/catalog/terminal-catalog.json`) and embedded into `Prism.html` as `<script type="application/json" id="prism-terminal-catalog">` (`npm run island` in `prism-term/`). The server reads the **island first**, falls back to the **JSON file** when the island is absent (or malformed), and hot-reloads either. If neither exists the five tools return a structured `unavailable` error naming the paths they searched; the rest of the server is unaffected.

**Record shape (schema 2).** Module code lives once, in the catalog's top-level `sources` map (`{ "prism-term/src/facets/…/x.js": "<ES module source>" }`), together with the `"_"` gallery helpers those modules import; a facet record points at its code through `module`, and several facets can share one module (for example the spinners in `loaders/originals.js`). The server resolves each facet's `source` as `sources[module]`, falling back to the per-facet `source` of a schema-1 catalog so older islands still load, and keeps the strings shared rather than copied per facet. `get_terminal_facet` returns that `source` plus `helpers`: each `"_"` helper in the facet's `imports` (resolved relative to `module`) that is present in `sources`, followed by any helpers those re-export. List and search results never carry code.

### Prism Deck — catalog (7)
Prism Deck facets for **every** Stream Deck model and the Corsair Galleon 100 SD: keys, spans of keys (the physical gaps included, so art reads continuously behind the bezel), dial segments and touch-strip panoramas, the Galleon 720×384 screen and the Neo info bar, and whole-deck looks — glyphs × deck themes, each with named states, a press rule and tunable params.
| Tool | Purpose |
|------|---------|
| `deck_list_galleries` | Galleries (themes, icons, motion, spans, dials, screens, apps) with categories and live counts, catalog totals (facets, themes, glyphs, devices by surface) and where it was loaded from. Start here. |
| `deck_list_facets` | Filter by `gallery`, `category`, `surface` (key · span · strip · screen · deck), `tag`/`tags`, `device` fit (prism-deck id or DESIGN name like `galleon-100-sd`), `animated`, live `data` input, `press` rule + pagination. |
| `deck_search_facets` | Ranked text search (*"volume dial"*, *"galleon dashboard"*, *"press ripple"*) with the same filters. |
| `deck_get_facet` | Full record: params (type, default, min/max/step, options), states with tones, press rule, data inputs, render targets, the devices it fits, usage; `includePreview` / `includeSource` add the static preview SVG / module source. |
| `deck_list_themes` | The deck themes (Prism, Mono, Phosphor, Neon, Ember, Aurora, Chrome, Paper, Porcelain, Pixel, Blueprint …) with Night/Day modes; `includePalette` adds each mode's palette from the engine. |
| `deck_list_glyphs` | The 56 glyphs (icon id, category, tags, states, `icon-<id>` facet), searchable. |
| `deck_list_devices` | Every model (30 renderable, 31 with the hidden April-Fools "+ Lever"): SDK DeviceType, profile model, grid, native key px, dials (count, press, touch, rotate, Galleon layers), strip and screen geometry, aliases incl. DESIGN names. |

### Prism Deck — render, layouts, export (9)
| Tool | Purpose |
|------|---------|
| `deck_render` | Render with the prism-deck engine → **PNG as an MCP `image` block** (default) and/or SVG. One facet for a device + theme + state + params + time + press/value (sliced per key / segment / widget with `slices`), or a **layout page composited onto the device panel** (keys, spans, strip segments, Galleon screen widgets, Neo info bar) — or one key / dial of it. |
| `deck_layout_create` | New stored layout (`prism-deck-layout/0.1`) for a device: `blank`, `sample` (Prism's layouts for Galleon 100 SD, Stream Deck +, MK.2, XL, Mini, Neo) or an imported document. Returns `layoutId`, revision, validation. |
| `deck_layout_get` / `deck_layout_list` / `deck_layout_delete` | Read (optionally one page), list, delete stored layouts. |
| `deck_layout_update` | Batch of 1–200 ops, all or nothing, revisioned (`baseRevision` → `revision_conflict`): `set_key` / `clear_key` / `move_key`, `place_span` (multi-key art), **`set_dial` with `feedback` (what the knob shows), `press` (what a push / strip tap does) and `rotate {step, value}`**, `place_screen` (Galleon screen on all 4 widgets, strip panorama, Neo info bar), pages, theme, name, `retarget {device}`. Invalid results are not saved (unless `allowInvalid`). |
| `deck_layout_validate` | The checks the plugin applies live, offline: grid, dial count, Galleon layers 0–1, the MCP Deck has no dials, facets/glyphs/themes exist and fit their slot, params, titles, images, 200×100 dial layouts, behavior safety; spans/screens complete. `live: true` also rejects export-only behaviors. Returns `errors`, `warnings`, `review`, `stats`. |
| `deck_export_profile` | `.streamDeckProfile` (FormatVersion 1, via `prism-deck/src/export/profile.js`) for the layout's device — Prism Facet actions (`com.k33bz.prism`) with facet, theme, params, state, value and span group — written **only to the absolute `outPath` the caller gives**. What a profile can't carry (title/image looks, Prism page/toggle behaviors, native actions) is listed in `skipped` / `review`. |
| `deck_export_iconpack` | `.streamDeckIconPack` for one deck theme (via `prism-deck/src/export/iconpack.js`): glyphs × states × Night/Day at 144×144, GIF idle loops + PNG twins, preview sheets — written only to `outPath`. |

**Behaviors (what a press does).** `none` · `prism.toggle` · `prism.page {page}` · `prism.app {app: clock | timer | stopwatch | counter | sysmon | spectrum | waveform}` are safe and can go live. `native {uuid, settings}` (hotkeys, apps, URLs, other plugins' actions) is **export-only**: never sent live, always listed for the user's review. `streamdeck://` links are refused everywhere. On a dial, **rotate** changes the facet's value by its `step` param per tick (×5 while pressed), **press** (and a tap on the + touch strip) runs the behavior and advances the facet state, a long touch resets the value; holding a Galleon dial ~3 s switches its layer.

**Exports never install.** The server writes files only where it is told (absolute paths; never into the Stream Deck app's folders or a `.sdPlugin` folder; existing files only with `overwrite: true`) and never imports, installs or restarts anything: the user double-clicks the file.

### Prism Deck — live (8)
Change what **Prism's own** keys, dials and screens show on the user's physical devices, through the Prism Deck plugin's local control channel (API v1; `prism-deck/src/plugin/control.js`, spec `aaa-prism-ds/elgato-mcp/DESIGN.md` §6.3).
| Tool | Purpose |
|------|---------|
| `deck_live_status` | Reachable? AI editing on? Paired? Pending prompt? Connected devices (id, SDK type, model, grid, dials, layers, virtual, where Prism keys/dials are) and limits. Never errors: `reachable: false` with the reason when the channel is off. |
| `deck_live_pair` | Start pairing (the deck shows **ALLOW AI?** and a 4-digit code on a Prism key) or poll it (`pending` · `approved` · `denied` · `expired`). |
| `deck_live_set_key` / `deck_live_set_dial` | One key (look: facet or glyph + params, state, title, theme, accent, image; safe behavior) / one knob (feedback, press, rotate; Galleon layer 0–1). `clear`, `dryRun`. |
| `deck_live_batch` | Up to 64 key/dial changes atomically. |
| `deck_live_apply_layout` | Replace a device's live Prism surface with one page of a stored or inline layout (DESIGN device names and prism-deck ids both work); `dryRun` returns the diff first. Destructive (annotated). |
| `deck_live_snapshot` | What Prism shows now on a device (`render` adds each key's SVG). |
| `deck_live_undo` | Undo the last N live changes (history 50). |

**Consent and safety (enforced by the plugin; the server only follows them).**
1. **Off by default.** The channel exists only while the user has switched **Allow AI editing** on in the plugin (Stream Deck app → a Prism Facet key → property inspector → Plugin settings). Only then does the plugin write the per-user discovery file `control.json` — `%APPDATA%\Prism\deck\control.json` (Windows), `~/Library/Application Support/Prism/deck/control.json` (macOS), `$XDG_STATE_HOME/prism/deck/control.json` (Linux), or `$PRISM_DECK_CONTROL` / `--deck-control`. **No file ⇒ the tools report `unreachable`** and point the AI at the export path; the server never tries to switch anything on.
2. **Loopback + token.** The client re-reads `control.json` on every call (port and 256-bit token rotate on each plugin start), connects to `127.0.0.1` only, sends the exact `Host` the plugin expects, never an `Origin`, JSON bodies ≤ 2 MB. The token is never logged, echoed or returned.
3. **A physical key press pairs.** The approval key lights on a physical deck; the MCP Deck, Virtual Stream Deck and Mobile can't approve (`no_physical_key`, HTTP 409). Pairing requests are rate limited (`rate_limited`, 429). Nothing over the API can approve a pairing.
4. **Limits.** 10 updates/s per key, 30/s per device, one full apply/s per device, 50 requests/s; `rate_limited` carries `retryAfterMs`. Prism facets animate on the device — never animate by calling tools in a loop.
5. **Undo and audit.** Every live write is undoable (50 steps) and audited by the plugin (`audit.jsonl` next to `control.json`, without tokens or images). Switching AI editing off removes every live edit.

Errors are structured (`isError: true`, `{ error, code, data: { hint } }`): `unreachable`, `ai_editing_off`, `not_paired`, `no_physical_key`, `rate_limited`, `unauthorized`, `requires_export`, `forbidden_behavior`, `invalid_ops`, `invalid_layout`, `device_mismatch`, `unknown_device`, `nothing_to_undo`.

### Prism Control Smart Deck — preferences (9)
Tell **Prism Control's Smart Deck** (the one profile whose Smart Keys and Smart Dials Prism draws from what is on screen) what the user likes, in plain terms: "big icons", "camera on the left dial", "never show titles on stream", "keep Undo on that key in VS Code". Through Prism Control's `smart` named pipe (API v1; `prism-control/src/PrismControl.Smart/Control/`, client `utils/smart-pipe-client.js`).
| Tool | Purpose |
|------|---------|
| `smart_status` | Reachable? "Allow AI preferences" on? Paired? Pending prompt (with its code)? What the deck follows (app, pack, context), decks with Smart slots (virtual decks can't approve), undo depth. Never errors: `reachable: false` with the reason when the channel is off. |
| `smart_pair` | Start pairing (the top-left Smart Key of each physical deck shows **ALLOW AI?** and a 4-digit code; the user **holds** it 1.5 s) or poll it (`pending` · `approved` · `denied` · `expired`). |
| `smart_get_prefs` | The preferences: on/off, label size, big icons, streamer-safe, paging, dial-by-category, app-switch delay, per-app pins and hidden verbs, plus the allowed values. |
| `smart_set_pref` | Change several at once: `labelSize`, `bigIcons`, `streamerSafe`, `paging`, `dialCategories {camera: "left"}` (null unsets), `hidden {app, hide[], unhide[]}`, … Unknown keys are ignored and reported; `dryRun`. |
| `smart_pin` | Pin a verb (key) or control (dial) of one app to a slot of a device kind, or `unpin`; validated against the pack, the context (optional) and the device grid. |
| `smart_explain_slot` | "Why is this here?" for one Smart slot: what it shows, its binding, safety, the context rule that matched, the layout reason, whether it can run now. |
| `smart_list` | `packs`, `contexts`, `verbs` (optionally in one context), `controls`, `devices` (connected decks + every kind's grid), `pins`, `history`. |
| `smart_override` | A validated per-item user pack override (verb label/longLabel/glyph/monogram/priority/category, stricter safety, a keyboard-chord binding; control label/glyph/priority/category) written to `%APPDATA%\Prism\control\packs\<pack>.ai.json` (the user's own `<pack>.json` wins); `dryRun` first. |
| `smart_undo` | Undo the last N AI changes (history 50). `changed_since` when the user edited the same thing afterwards: ask them before `force: true`. |

**Consent and safety (enforced by Prism Control; the server only follows them).**
1. **Off by default.** The pipe exists only while the user has switched **Allow AI preferences** on (Stream Deck app → a Smart Key → property inspector → AI preferences). Only then does Prism Control write the per-user discovery file `%APPDATA%\Prism\control\modules\smart\ingress.json` (`$PRISM_CONTROL_DIR` moves the root, `$PRISM_SMART_INGRESS` the file). **No file ⇒ `unreachable`**; the server never tries to switch anything on.
2. **Per-user pipe + token.** `\\.\pipe\prism-control-smart-<128-bit hex>`: a current-user-only DACL, NETWORK denied, remote clients refused, a fresh name and 256-bit token on every start (re-read on every call; the first frame carries it and a wrong one is dropped unseen). The token is never logged, echoed or returned.
3. **Approved on the device.** Only a 1.5 s **hold** on the glowing top-left Smart Key of a physical deck approves (a tap never does); Stream Deck Mobile, the Virtual Stream Deck and the MCP Deck never can (`no_physical_key`). Requests expire after 2 minutes; the PI can Deny or Revoke. Only `smart_status` and `smart_pair` work before approval.
4. **Narrow by design.** Preferences, pins, hidden verbs and per-item overrides only. Overrides are validated like the packs load (no new errors) and may bind keyboard chords only — never text, macros, mouse, module or Sight bindings, never in display-only (online-competitive) packs, and safety only gets stricter. Nothing sends input, runs a verb or installs a profile.
5. **Undo and audit.** Every change is undoable (50 steps) and audited (`%APPDATA%\Prism\control\modules\smart\audit.jsonl`, no secrets). 20 requests/s per session (`rate_limited` with `retryAfterMs`).

Errors: `unreachable`, `ai_off`, `not_paired`, `no_physical_key`, `rate_limited`, `unknown_pack`, `unknown_item`, `unknown_context`, `not_in_context`, `unknown_device`, `invalid_slot`, `nothing_pinned`, `not_allowed`, `invalid_chord`, `invalid_override`, `safe_mode`, `changed_since`, `nothing_to_undo`.

Full parameter schemas are returned by `tools/list` (the smart tools also carry MCP `annotations`: read-only, destructive, idempotent). Per-tool example calls live in [`examples/`](./examples).

---

## Coexisting with Elgato's Stream Deck MCP

Stream Deck 7.4+ ships an "MCP Deck" and Elgato publishes [`@elgato/mcp-server`](https://github.com/elgatosf/elgato-mcp-server) (tools named `streamdeck__*`, plus `bridge_status`). The two servers do different jobs and never collide (Prism uses `deck_*` / `deck_live_*`):

| User says | Use |
|---|---|
| "Make my Galleon look like Prism Night with a spectrum on dial 1" | `deck_layout_*` → `deck_render` → `deck_live_apply_layout` (or `deck_export_profile`) |
| "Design an icon pack / a profile I can share" | `deck_export_iconpack` / `deck_export_profile` |
| "Start my stream" / "mute Discord" (an action the user already has) | Elgato: `streamdeck__get_executable_actions` → **confirm with the user** → `streamdeck__execute_action` |
| "Add a key that opens OBS" | a `native` behavior in a layout → `deck_export_profile` → the user reviews and imports. Never live. |
| "What can you control?" | `deck_live_status` + `bridge_status` + `streamdeck__get_executable_actions` |

The server's `instructions` tell the AI the same: Elgato's MCP only presses the actions the user curated on its **MCP Actions** profile, so use it for those and **always ask first** when an action looks like keystrokes, launching apps, messages, streaming or purchases; never imitate those actions with Prism tools. Prism never connects to the Stream Deck app, its WebSocket ports or Elgato's named pipe, and never proxies Elgato's tools.

Host config with both servers, versions pinned:

```json
{ "mcpServers": {
  "prism":  { "command": "node", "args": ["C:/path/to/Prism/prism-mcp-server/cli.js", "start", "--catalog", "C:/path/to/Prism/Prism.html"] },
  "elgato": { "command": "npx",  "args": ["-y", "@elgato/mcp-server@0.1.8"] }
} }
```

> **Security note (Elgato's server).** Prefer Elgato's server in **stdio** mode, as above. Its **`--http` mode listens on all network interfaces with no authentication** (its CORS check only stops browsers — curl, scripts and other machines on the LAN can call it), and **`--ngrok` publishes that unauthenticated endpoint to the internet**. If you need HTTP (e.g. NVIDIA G-Assist), use it only on a trusted network with the firewall blocking inbound `node.exe`. Pin a version (`@0.1.8`) instead of `@latest`, and keep the MCP Actions profile limited to actions you would let a stranger press — any process running as you can drive Elgato's pipe. Prism's own control channel is loopback-only, token-protected, paired by a physical key press and has no tunnel option.

---

## Facet creation flow (draft, validate, register, embed)

1. Agent calls `validate_facet` (or `create_facet`, which validates first) with `{id, name, gallery, html, css, ...}`.
2. Validation checks naming (lowercase kebab-case), required metadata, HTML presence, CSS structural soundness, and token references.
3. On success `create_facet` registers the facet into the **live** catalog: it is immediately returned by `list_effects` / `search_effects` / `get_effect` with **no restart** (`persisted:false`).
4. To persist to disk, run the repository's catalog pipeline (`extract-from-prism.mjs`, then `catalog/_embed-catalog.mjs`) to embed the facet into `Prism.html`. With hot reload on, the server re-reads the file and the facet becomes permanent (`persisted` on the next load).

> **Source-of-truth note:** the `#prism-catalog` island in `Prism.html` is authoritative; `catalog/manifest.json` is rebuilt from it by the extractor. Point `--catalog` at `Prism.html` for the complete catalog and the AWS icon sprite. The terminal catalog follows the same rule: the `#prism-terminal-catalog` island wins over `prism-term/catalog/terminal-catalog.json`. The island's own `tokens.css` is the legacy Prism palette; the tools theme with the registry in `utils/themes.js`, which mirrors the app's themes.

---

## Architecture

```
prism-mcp-server/
├── index.js          # PrismMCPServer (JSON-RPC dispatch, server instructions) + StdioTransport
├── cli.js            # prism-mcp CLI (start / info / tools / help)
├── tools/
│   ├── index.js      # the tool definitions (name, description, schema, handler): 45 with the terminal tools
│   └── terminal.js   # the 5 terminal-catalog tools (spread into buildTools())
├── utils/
│   ├── catalog.js    # CatalogStore: load island/manifest, index, hot reload, runtime facets, initializers
│   ├── terminal-catalog.js # TerminalCatalogStore: #prism-terminal-catalog island, else the JSON, hot reload, shared `sources` + helpers
│   ├── collections.js# CollectionStore: disk-backed named sets + prism-collection-1.0 export
│   ├── css.js        # split/dedupe/merge/validate CSS; token extraction
│   ├── compose.js    # composition engine + layout templates (stack, row, grid, card, backdrop)
│   ├── apply.js      # theme token blocks (fixed or Auto), root attributes, initializer scripts, documents, the per-effect apply guide
│   ├── recommend.js  # reads a plain request into selection filters (recommend_effects)
│   ├── validate.js   # facet + composition validation
│   ├── themes.js     # canonical theme token maps (variant matrix), mirrors Prism.html THEMES
│   ├── icons.js      # AWS Architecture Icons: sprite/store parsing, search, colorways, the shared name resolver
│   ├── diagrams.js   # AWS kit beside the catalog: build diagram specs, serve the gallery's specs
│   ├── theme-engine.js # theme engine beside the catalog (catalog/theme-engine): derive_theme, check_theme_contrast
│   └── logger.js     # stderr logger (never pollutes the stdio JSON-RPC channel)
├── examples/         # one example request/response per tool + integration configs
└── test/             # node:test integration + unit tests (240 tests)
```

**Server model.** `new PrismMCPServer(catalogPath, opts)` builds the tool registry, a `CatalogStore` and a `TerminalCatalogStore` (found next to `catalogPath`, or `opts.terminalCatalogPath`). `await server.load()` reads + indexes both catalogs (a missing terminal catalog is not an error). `server.connect(transport)` wires a transport; `StdioTransport` implements newline-delimited JSON-RPC on stdin/stdout. The transport is pluggable: implement `onMessage(cb)` / `send(obj)` to add HTTP/SSE.

**Error handling.** Protocol errors (bad method / unknown tool) return JSON-RPC errors. Tool-level failures (unknown id, an unknown filter value, validation failure) return an MCP tool result with `isError: true` and a structured `{error, code, data}` payload with actionable messages, valid values and suggestions.

**Logging.** Request + composition trace logs go to **stderr** (stdout is reserved for the JSON-RPC channel). Control verbosity with `--log-level` or `PRISM_MCP_LOG_LEVEL`.

---

## Testing

```bash
node --test          # or: npm test
```

286 tests cover every tool (incl. the 24 Prism Deck tools against a fixture catalog and a fake plugin channel, the 9 Smart Deck tools over a fake Prism Control pipe, the advanced-search & variant-matrix tools, the 5 terminal-catalog tools, `recommend_effects` and intent reading, the `themeSensitive` facet, the closed vocabularies, `compose` with fixed, Auto and custom palettes, standalone documents and the backdrop template, the `apply` guide, the 6 Collections tools + `export_collection` formats, the 3 AWS icon tools against a fixture sprite and the real one, the AWS diagram tools against the real kit and gallery specs (the security and IPv6 families, tables, flows, IPv6 packets, two-line notes, the gallery index), and the 2 theme tools against the real engine, top bar pairs included), the CSS/compose/validate utilities, the canonical theme token maps, the `CollectionStore`, the `TerminalCatalogStore` (island vs. JSON fallback, malformed or missing sources, hot reload, schema 1 per-facet source vs. schema 2 shared `sources` with helper resolution), the JSON-RPC protocol layer and the server instructions, and loading the real `Prism.html` islands and the real `prism-term` catalog (run commands for this site). The PNG export test skips when no Chrome or Edge can draw.

---

## License

Apache License 2.0. Copyright 2026 JFH Inc., created by Jeremy Francis Hall. See [LICENSE](../LICENSE) and [NOTICE](../NOTICE); redistributions and derivative works must keep the NOTICE file.
