# Contributing

Thanks for wanting to help! Here's how to get started.

## Development Setup

1. Install [Bun](https://bun.sh): `curl -fsSL https://bun.sh/install | bash`
2. Clone and install:
   ```bash
   git clone https://github.com/camolechowski/atfile
   cd atfile
   bun install
   ```
3. Build: `bun run build`
4. Load in Chrome: `chrome://extensions` → Developer Mode → Load unpacked → select `packages/extension`

See [CLAUDE.md](CLAUDE.md) for more details on the codebase structure.

## Making Changes

1. Create a branch: `git checkout -b my-feature`
2. Make your changes
3. Run checks: `bun run typecheck && bun run lint`
4. Test manually in Chrome
5. Submit a PR

## PR Guidelines

- Keep PRs focused on one thing
- Include screenshots/GIFs for UI changes
- Update types if you're changing data structures
- Don't worry about being perfect—we can iterate

## Good First Issues

Look for issues labeled `good first issue`. These are usually:
- Documentation improvements
- Small bug fixes
- CSS tweaks
- Type improvements

## Areas We Need Help

### Firefox Port
The extension uses Manifest V3 which Firefox supports, but there are differences. We need someone to test and fix compatibility issues.

### Icon Design
Our current icons are placeholders. We need proper 16x16, 48x48, and 128x128 PNG icons.

### Line Number Support
We want `@/file.rb:42` to link to specific lines. The GitHub API supports this, we just need to:
1. Parse the `:42` suffix
2. Add it to the generated URL

### GitHub Enterprise
Some folks use GitHub Enterprise with custom domains. We need to:
1. Add a settings field for custom base URL
2. Use that URL for API calls and generated links

### Test Coverage
We have zero tests. Help us add some using Bun's built-in test runner.

## Questions?

Open an issue or reach out. We're friendly.
