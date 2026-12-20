# Lore

Lore is a minimalist dark academia desktop app for tracking reading progress, goals, consistency, and finished books. It is built with Tauri, React, Vite, Tailwind CSS, and local JSON storage.

## Features

- Library shelves with square book cards, cover support, categories, filters, reading list, and archive view.
- Per-book targets: pages per day, pages every N days, pages per week, or finish-by date.
- Reading-list workflow: save books for later, then start them by choosing a target and moving them into currently reading.
- Fast progress logging that records sessions and recalculates the current page.
- Dashboard for pages read, streaks, pending tasks, recent books, and reading evolution.
- GitHub-style heatmaps and target grids for consistency and goal completion.
- Per-book analytics: pages today, pages left, goal meet rate, best day, activity chart, and forecast.
- Discreet reading log history with deletion for mistaken entries.
- Optional PDF path per book, with an `open PDF` action using Okular on Fedora and the default PDF viewer on macOS.
- Strict dark mode with a minimalist glassy dark academia aesthetic.

Lore stores data locally in the Tauri app data directory. No account or network service is required.

## Install From A Release

Download the package for your operating system from [GitHub Releases](https://github.com/voaidesr/Lore/releases).

### macOS

- Apple Silicon (M-series): choose the `aarch64-apple-darwin.dmg` asset.
- Intel: choose the `x86_64-apple-darwin.dmg` asset.

Open the DMG, drag Lore into Applications, and launch Lore from Applications. The `.app.tar.gz` assets contain the same application bundle for manual installation. These builds use ad-hoc signing without Apple notarization. If macOS blocks a downloaded copy, verify its checksum and use System Settings > Privacy & Security > Open Anyway.

### Fedora

Download the `x86_64-unknown-linux-gnu.rpm` asset, then install it with DNF. For example, for version 0.2.1:

```bash
sudo dnf install ./Lore-0.2.1-x86_64-unknown-linux-gnu.rpm
```

Install Okular if you want to open attached PDFs from Lore:

```bash
sudo dnf install okular
```

## macOS Development Setup

Install Xcode Command Line Tools if they are missing, install Node.js (22 LTS or newer), and install Rust via rustup. For example, using Homebrew for Node:

```bash
xcode-select --install
brew install node@22
export PATH="$(brew --prefix node@22)/bin:$PATH"
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
```

If Rust is already installed, add `export PATH="$HOME/.cargo/bin:$PATH"` to `~/.zshrc` and reload the shell. Verify the tools and run the desktop app from the repository root:

```bash
node --version
cargo --version
npm ci
npm run tauri dev
```

## Fedora Development Setup

```bash
sudo dnf check-update
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel libxdo-devel okular desktop-file-utils rpm-build pkgconf-pkg-config
sudo dnf group install "c-development"
sudo dnf install nodejs npm
```

Use rustup for Rust:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup update stable
```

Run the app locally:

```bash
npm ci
npm run tauri dev
```

## Build

Build a local installable release:

```bash
npm run release:build
```

The script builds the native Tauri package for the host, copies installable artifacts into `release/`, and writes `release/SHA256SUMS`. Fedora produces an RPM. macOS produces a DMG and a compressed `.app` bundle.

To build for a specific macOS architecture on a Mac, install the Rust target and pass it to the script:

```bash
rustup target add x86_64-apple-darwin
npm run release:build -- --target x86_64-apple-darwin
```

On an Apple Silicon Mac, the default build creates `release/Lore-0.2.1-aarch64-apple-darwin.dmg` for version 0.2.1. Double-click the DMG or run `open release/Lore-0.2.1-aarch64-apple-darwin.dmg` and install the app as described above.

Verify release checksums with `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Fedora, from inside the release directory.

## Versioning And Releases

Lore uses semantic versions: `major.minor.patch`.

Bump all version files together:

```bash
npm run version:bump -- patch
npm run version:bump -- minor
npm run version:bump -- 0.2.0
```

Then commit and tag:

```bash
git add package.json package-lock.json src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/tauri.conf.json
git commit -m "chore: release v0.2.0"
git tag -a v0.2.0 -m "Lore v0.2.0"
git push origin main --follow-tags
```

Replace `origin` with `upstream` if that is the remote you use for GitHub.

Pull requests and pushes to main build and validate the Fedora RPM and both macOS architectures in GitHub Actions. Pushing a new `v*.*.*` tag triggers the same builds, aggregates all packages and checksums, and publishes one GitHub Release.

## Local Data

Lore stores its library in `~/Library/Application Support/com.voaidesr.lore/library.json` on macOS and `${XDG_DATA_HOME:-$HOME/.local/share}/com.voaidesr.lore/library.json` on Fedora. Copy that file between systems while Lore is closed to transfer your library. Reattach PDFs whose file paths changed when moving between machines.

## Project Shape

- `src/`: React frontend.
- `src/lib/`: reading calculations and local persistence helpers.
- `src-tauri/`: Rust/Tauri desktop shell and native commands.
- `.github/workflows/`: CI and tagged release automation.
- `scripts/`: local release and versioning scripts.

## License

MIT. See [LICENSE](LICENSE).
