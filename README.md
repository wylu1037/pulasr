# Pulsar

[![Version](https://img.shields.io/badge/version-0.1.0-2563EB?style=flat-square)](package.json)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D24-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-12.28.0-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-E36002?style=flat-square&logo=hono&logoColor=white)](https://hono.dev/)

**Discover and probe the models behind your Magpie gateway.**

English | [简体中文](README.zh-CN.md)

Pulsar is a local tool for searching model catalogs and checking model connectivity through a web interface. It reuses the Magpie provider in your Pi configuration, including model-specific API and compatibility settings.

[Quick start](#-quick-start) · [Web interface](#-web-interface) · [Configuration](#-configuration) · [Development](#-development)

## ✨ Features

- **Flexible search** — Filter by provider, model ID, or name with exact, normalized, and substring matching.
- **Individual and batch probes** — Check one model or a filtered selection with configurable concurrency and timeouts.
- **Pi-compatible requests** — Use OpenAI Completions, OpenAI Responses, or Anthropic Messages according to your model configuration.
- **Live results** — Review per-model status, elapsed time, batch progress, and session logs in the web interface.
- **Local operation** — Run the web service on localhost while keeping API credentials on the server.

## 🚀 Quick start

### Requirements

- Node.js **24+**
- pnpm **12.28.0**, as pinned in `package.json`
- A running Magpie gateway with a `providers.magpie` entry in Pi's `~/.pi/agent/models.json`

### Install and run

```sh
git clone https://github.com/wylu1037/pulasr.git pulsar
cd pulsar
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Open <http://127.0.0.1:5173>. A single development server serves the React interface and Hono API, with hot reload for both.

Opening the interface and searching the catalog fetch model and provider information. Starting a probe sends a real inference request.

### Production

```sh
pnpm build
pnpm run web
```

The server automatically opens <http://127.0.0.1:4321>; pass `--no-open` to disable this. Vite writes frontend assets to `dist/web`, and Node.js serves those assets together with the API. Source-based deployments need the server source, runtime dependencies, and `dist/web`.

Set a custom port or Pi configuration file when starting the server.

```sh
pnpm run web --port 4331 --config /path/to/models.json
```

### Standalone binary and global command

The build machine also needs Bun **1.5.0+**; pnpm continues to manage dependencies. These commands use the experimental Bun `--trim` option to remove unused runtime APIs and produce a single executable for the current OS and CPU architecture, including the runtime, web assets, Pi request dependencies, and fingerprint SDK. Reference data is downloaded on demand through the SDK and is not embedded.

```sh
pnpm run build:binary
pnpm run test:binary
pnpm run install:binary
```

The artifact is `dist/pulsar` (`dist/pulsar.exe` on Windows). Installation copies it to `~/.local/bin/pulsar`, independent of the checkout, without editing shell configuration. Running it needs no Node.js, pnpm, or Bun installation, but still requires Pi configuration and a reachable Magpie gateway. macOS Apple Silicon has been verified; other platforms require their own build and validation. Local configuration and credentials are never embedded.

Ensure `~/.local/bin` is on PATH. If needed, add this line to `~/.zshrc` and open a new terminal:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Then run from any directory:

```sh
pulsar                     # Start the web server and open the default browser
pulsar --no-open           # Start without opening a browser
pulsar --port 4331         # Choose a port
pulsar --config /path/to/models.json
pulsar --help
```

The server listens on `127.0.0.1:4321` by default; press Ctrl+C in the terminal to stop it. Closing the browser leaves the server running. An occupied port causes startup to fail with a message. Local `.env` and Bun configuration files are not loaded automatically; provide credential environment variables through the shell. Model search, probes, and fingerprint checks are performed in the web interface. The launcher accepts only startup options; use `pulsar --help` to list them. Startup messages, help, and startup errors are in English.

Use `PULSAR_INSTALL_DIR=/absolute/path pnpm run install:binary` for a different installation directory and add it to PATH. To upgrade, rebuild, test, install, and restart Pulsar. To uninstall, delete the installed executable. Installation and binary tests never build implicitly; the regular test suite skips the binary integration test when no artifact exists.

The first fingerprint check downloads reference data through `lmfpd-sdk` and caches it locally; opening the page and ordinary connectivity probes do not trigger this download. On macOS the default cache is `~/Library/Caches/lmfpd/data.bin`. Existing data is used immediately. Loading a cache last checked more than 24 hours ago triggers a background update, which subsequent checks pick up. A failed refresh keeps the existing cache usable; an initial download fails if all sources are unavailable. Compatible data updates need no rebuild; unsupported data formats require upgrading Pulsar. [Fingerprint documentation](docs/fingerprint.md)

## 💻 Web interface

### Matching

Matching is case-insensitive and checks the full model ID, the ID after its first routing prefix, and the display name.

| Mode | Behavior |
| --- | --- |
| `strict` | Exact match |
| `normalized` | Exact match after removing whitespace, dots, underscores, hyphens, and slashes |
| `contains` | Substring match |
| `normalized-contains` | Substring match after normalization |

The web interface defaults to `normalized-contains` and groups matching models by provider. Its bulk action probes the selected model on each card, up to 100 models per batch. The web catalog excludes the `auto` provider.

## 🔧 Configuration

Pulsar reads `providers.magpie` from `~/.pi/agent/models.json`. Configure the gateway address and credentials in Pi before starting Pulsar.

| Setting | Supported behavior |
| --- | --- |
| API | `openai-completions` (default), `openai-responses`, or `anthropic-messages` |
| Model definitions | Per-model `api` and `baseUrl` take precedence over provider defaults |
| Model options | Pi-compatible merging of `compat`, headers, sampling parameters, and context and output limits |
| Credentials | `apiKey` and header values support `$NAME` and `${NAME}` environment-variable interpolation |

Set any referenced environment variables in the process that starts Pulsar. Models found in the gateway catalog inherit provider defaults when their IDs have no local definition. Probes use the original catalog IDs.

For the development server, select an alternate configuration with `PULSAR_CONFIG`.

```sh
PULSAR_CONFIG=/path/to/models.json pnpm dev
```

### Probe behavior

Probes use the pinned `@earendil-works/pi-ai@1.10.0` SDK to construct requests and parse streaming responses. Each probe makes a single attempt with the prompt `Reply with OK.` and a default output budget of 32 tokens, capped by the model's configured limit. Budget fields follow the selected protocol and compatibility settings.

| Option | Default | Range |
| --- | --- | --- |
| Concurrency | 2 | 1–4 |
| Timeout | 20 seconds | 100–360,000 ms in the API |

Web settings accept timeouts of 1–360 seconds (up to 6 minutes), with up to three decimal places. The timeout covers the request and the complete response stream. A successful result requires a completed stream containing text or thinking content. Results distinguish success, empty output, HTTP errors, malformed or incomplete responses, timeouts, and network errors.

The `/api/probe` NDJSON stream emits `{ "type": "started", "modelId": "…" }` when a model takes a worker slot, followed by its result object. Queued models stay still; the card border animates only while the probe runs. Start events do not count as completed results.

### Provider information

For gateways on localhost port `3425`, the web interface can read provider names, origins, and enabled states from `~/.config/magpie/providers.json`. It can also identify `new-api` and `sub2api` from explicit branding on provider homepages. These homepage requests carry no credentials. Provider editing and enable/disable actions are managed in Magpie.

## 🧩 Development

Run the offline tests and type checks from the repository root.

```sh
pnpm test
pnpm run check
```

Tests use mocked gateway responses. The type check covers the frontend, backend, and tests with `tsc --noEmit`. All dependencies and the pnpm lockfile live at the repository root. The `check:web` and `build:web` scripts remain available as aliases.

Development hot reload recreates server state, so let an active batch finish before editing server code. Coding agents must follow the repository's authorization rules for builds, development servers, and real inference requests. [Agent guidelines](AGENTS.md)

### Project structure

| Path | Purpose |
| --- | --- |
| `src/` | Web launcher, Hono API, Pi configuration, and shared probe logic |
| `web/src/` | React interface and UI components |
| `tests/` | Offline unit and integration tests |
| `docs/` | Design notes, static previews, and asset attribution |
| `scripts/` | Binary build/install scripts and static design preview utilities |
| `dist/web/` | Generated frontend assets |
| `dist/pulsar` | Standalone executable for the current platform (`.exe` on Windows) |

## 🔒 Security and current limitations

- The web service binds to `127.0.0.1` and validates host and origin headers. Credentials stay on the server, and upstream error bodies are excluded from browser responses.
- Closing the browser leaves an already started probe batch running on the server.
- Pi configuration support covers the Magpie provider, environment-variable credentials, and model overrides. Command-based credentials, `auth.json`, and Pi extensions are currently unsupported.
- Provider metadata discovery currently requires the standard local Magpie configuration path and port `3425`.

## 📚 Documentation

- [Design guidelines](DESIGN.md)
- [Card layout previews](docs/design-demos/card-layout/README.md)
- [Probe progress previews](docs/design-demos/probe-progress/README.md)
- [Probe feedback comparison](docs/design-demos/probe-feedback/index.html)
- [Third-party notices](web/THIRD_PARTY_LICENSES.md)
- [Model logo sources and licensing](web/src/assets/model-logos/README.md)
