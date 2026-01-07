# @file

> **[Sign the petition](https://c.org/R6295JYbbz)** to make this a native GitHub feature

type `@/filename` in GitHub comments to autolink to a file in your repo / PR'd branch

**[atfile.org](https://atfile.org)** &middot; [Install](#install) &middot; [Why?](#why) &middot; [Contributing](#contributing)

![demo](docs/assets/@file-demo-4.gif)

## why?

you're mid-PR review and you want to reference a file in your comment. best way to currently do that is:
1. open a new tab
2. navigate to the file
3. copy the url
4. go back to your comment
5. paste/format as markdown link

five steps for something that should really just be a feature native to github.

## with @file

- type `@/filename`
- **boom.**
- autocomplete
- **boom.**
- hit tab
- **boom.**

your hands never leave the keyboard. that's the point.

## the vision

this should be a native GitHub feature, Microsoft, c'mon now!

## install

**Chrome Web Store**: Coming soon

**Manual Install** (for now):
```bash
git clone https://github.com/camolechowski/atfile
cd atfile
bun install
bun run build
```
Then load `packages/extension` as an unpacked extension in Chrome.

## setup

**Option 1: Sign in with GitHub** (recommended)
1. click the extension icon
2. click "Sign in with GitHub"
3. enter the code at github.com/login/device
4. done

![setup](docs/assets/@file-demo-5.gif)

**Option 2: Personal Access Token**
1. click the extension icon
2. paste a [GitHub Personal Access Token](https://github.com/settings/tokens/new?scopes=repo&description=atfile) with `repo` scope
3. save

## contributing

see [CONTRIBUTING.md](CONTRIBUTING.md). We're especially looking for help with:
- firefox port
- more github native design
- line number support (`@/file.rb:42`)
- github enterprise support
- any other features we decide we need github to add!

## roadmap

- [x] chrome extension with PAT auth
- [x] fuzzy file search
- [x] keyboard navigation
- [x] configurable trigger pattern
- [x] oauth sign-in
- [ ] firefox support
- [ ] line number references
- [ ] github enterprise support
- [ ] official github organization for @file
- [ ] replace personal oauth app with github organization oauth app
- [ ] delegate control of website and org to dedicated members of the community

## links

- **website**: [atfile.org](https://atfile.org)
- **privacy**: [atfile.org#privacy](https://atfile.org#privacy)

## license

MIT
