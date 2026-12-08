---
name: add-examples
description: Add or rewrite the defaultConfig and exampleConfigs of a Codify resource (what the dashboard's editor pre-fills and shows as examples). Use when a resource has none, when they are trivial or out of date, or as part of creating a resource. Pass the resource file path as the argument.
---

# Adding examples to a resource

`defaultConfig` pre-fills the resource form in the Codify editor. `exampleConfigs` are shown on the resource's page and
offered as starting points. Both live in the `registry` group of `getSettings()`.

If `$ARGUMENTS` is a file path, use that resource. Otherwise use the file the user has open or named.

## 1. Read the resource

From the resource file, note:

- The Zod `schema` and its inferred config type: which fields are required, which are optional, their descriptions.
- `operatingSystems`: decides whether examples get `os`.
- `dependencies` and `requires`: candidates for a multi-resource example.
- Any existing `defaultConfig` / `exampleConfigs`: update them rather than adding duplicates.
- Sibling resources in the same group (`group.json`) and an `examples.ts` they may already share.

Read the README too: an example should show the setup it describes.

## 2. defaultConfig

```typescript
const defaultConfig: Partial<MyConfig> = { ... }
```

- Use the tool's own documented defaults where it has them.
- Required fields with no sensible default: `'<Replace me here!>'`.
- Optional arrays that start empty (`plugins`, `aliases`, `extensions`): `[]`.
- Leave out values that only the user knows (paths, names, emails, credentials). Don't guess them.
- Never add `os`: it isn't on the config type.

## 3. exampleConfigs

Up to two, `example1` and `example2`, each an `ExampleConfig` (import it from `@codifycli/plugin-core`):

- **example1**: the most common real use, with meaningful values. Never a bare `{ type: 'foo' }`.
- **example2**: a more advanced setup, or the full end-to-end setup with the resources it depends on or works with
  (install the tool, then log in, then configure it). Prefer that when the resource has dependencies.
- `title`: a short noun phrase ("Git-aware prompt"). `description`: one sentence on what it sets up and who it is for.
- Values look real but are obviously placeholders for anything secret: `'<Replace me here!>'`, never real tokens.
- Versions use the `latest` / `lts` keywords where the resource supports them, not pinned versions that go stale.
- No step numbers ("Step 1 of 3"), no em or en dashes, no ` - ` used as a dash.
- `os` on each config entry only when the resource runs on one OS: `os: ['macOS']` for Darwin only, `os: ['linux']` for
  Linux only (values from `ResourceOs` in `@codifycli/schemas`). Leave it out when it supports both.

An example shared by every resource of a group (asdf, asdf-plugin, asdf-install) goes in an `examples.ts` in the group
folder, spread into each resource with `...exampleSharedConfigs`, with the same description everywhere.

## 4. Register them

```typescript
registry: {
  category: ResourceCategory.EDITORS_IDES,
  keywords: [...],
  defaultConfig,
  exampleConfigs: {
    example1: exampleBasic,
    example2: exampleFullSetup,
  },
},
```

## 5. Check

Run `npx tsc --noEmit` and `npm run test:unit`. Then briefly tell the user what was added; don't list every line.
