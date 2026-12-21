# Install PepSeMan on a clean Mac

These instructions target Apple Silicon macOS with Terminal (zsh). Other platforms have not been verified. You need internet access for setup. The running application uses a local server, a background worker and SQLite. No database service or API account is required.

## 1. Install the tools

Run `xcode-select --install` and finish the Apple Command Line Tools installer. Skip this step if the tools are already installed. Install [Homebrew](https://brew.sh/) using its official instructions, then follow its **Next steps** to add Homebrew to your shell. Open a new Terminal and run the following commands.

```bash
brew --version
brew install git python@3.12 node@22
export PATH="$(brew --prefix node@22)/bin:$PATH"
git --version
python3.12 --version
node --version
npm --version
```

Check for [Python 3.12.x](https://formulae.brew.sh/formula/python@3.12) and [Node.js 22.x](https://formulae.brew.sh/formula/node@22) (22.12 or later). Repeat the PATH export in each new shell used to build the UI. The server does not need Node once the UI is built.

## 2. Get the code and build

Start in your home directory. Use a new folder if `~/PepSeMan` already exists. Stop at the first error.

```bash
cd "$HOME"
git clone https://github.com/keetane/PepSeMan.git
cd PepSeMan
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --only-binary=:all: -r requirements.txt
python -m pip check
python -c 'import rdkit, fastapi, uvicorn, sqlite3; print(rdkit.__version__)'
npm --prefix frontend ci --ignore-scripts --no-audit --no-fund
npm --prefix frontend run build
ls frontend/dist/index.html examples/PepSeMan.sdf
```

The virtual environment isolates Python packages. The requirements file pins direct dependencies, including RDKit 2026.9.1. npm uses the committed lockfile. No global Python packages are needed.

## 3. Start the app

For a first run use two Terminal windows. Leave both open.

**Terminal A** serves the UI and API.

```bash
cd "$HOME/PepSeMan"
.venv/bin/python -m app
```

**Terminal B** processes uploads and analysis jobs.

```bash
cd "$HOME/PepSeMan"
.venv/bin/python -m app.worker
```

Open <http://127.0.0.1:8000> and follow the [demo walkthrough](README.md#install-and-try-the-demo). The demo is inside the cloned folder. Expect 902 molecules and 2,917 pairs after processing. To stop, let the import complete and press Control-C in both windows. Closing the browser alone leaves the processes running.

Alternatively, after building, double-click **Launch PepSeMan.command** in Finder to start both processes at <http://127.0.0.1:48001>. Use one startup method at a time. The launcher stores logs and process IDs under `data/`.

## Troubleshooting

- **No matching distribution** — check `python -V` inside the activated environment and `uname -m` (expected 3.12.x and arm64). Check availability of the pinned wheel before changing package versions.
- **npm or Vite version error** — repeat the PATH export in step 1 and check `node -v`. Run both npm commands from the repository root.
- **No page** — verify that the UI build completed and open the HTTP URL, not the HTML file. Check <http://127.0.0.1:8000/api/health> for manual startup. If port 8000 is occupied, run `PMMP_PORT=8001 .venv/bin/python -m app` in Terminal A and browse to port 8001.
- **Job stays queued** — check Terminal B and make sure both terminals use the same checkout and data directory. Do not keep re-uploading the file.
- **Data safety** — the default database is `data/pmmp.sqlite3`. Stop both processes before backing up the full `data/` directory. Keep the unauthenticated API on loopback and keep private uploads out of Git.
