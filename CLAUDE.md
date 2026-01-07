# Development Guide

## Package Manager

Bun (required). Install: `curl -fsSL https://bun.sh/install | bash`

## Commands

```bash
bun install          # Install dependencies
bun run build        # Build extension to packages/extension/dist/
bun run dev          # Build + watch mode
bun run typecheck    # Type check all packages
bun run lint         # Lint with Biome
bun test             # Run tests
```

## Project Structure

```
packages/
├── core/              # Shared library
│   └── src/
│       ├── types.ts   # TypeScript types
│       ├── utils.ts   # Fuzzy matching, file cache
│       ├── github.ts  # GitHub API client
│       ├── auth.ts    # PAT/OAuth handling
│       └── ui.ts      # Dropdown rendering
└── extension/         # Chrome extension (Manifest V3)
    ├── src/           # TypeScript source
    ├── dist/          # Build output (load this in Chrome)
    ├── icons/         # Extension icons
    └── manifest.json
```

## Loading the Extension

1. `bun run build`
2. Chrome → `chrome://extensions` → Enable Developer Mode
3. Load unpacked → Select `packages/extension/dist`

## Key Files

| File | Purpose |
|------|---------|
| `packages/core/src/auth.ts` | PAT/OAuth authentication |
| `packages/extension/src/content.ts` | `@/` trigger detection, dropdown UI |
| `packages/extension/src/background.ts` | GitHub API calls, caching |
| `packages/extension/src/popup.ts` | Token configuration UI |

## Authentication

The extension supports two auth methods:
- **OAuth** (recommended) - Sign in with GitHub via Device Flow
- **PAT** - User pastes a GitHub Personal Access Token

Both methods require `repo` scope for private repos or `public_repo` for public only.

## Testing Changes

After modifying code:
1. `bun run build`
2. Go to `chrome://extensions`
3. Click the refresh icon on the extension
4. Reload the GitHub page you're testing on
