# Shared agent checkout

A runnable checkout and a shared-room exercise show how a support ticket becomes a tested fix without letting an agent choose product scope. Compare the original US-only postcode check with a validator for US, UK and Canadian formats, then walk two human owners and their agents from diagnosis to human sign-off.

The checkout logic and acceptance checks run for real. The room is an explicitly deterministic teaching example: responses are scripted, state lives in process memory, and no coding agent edits files. Restarting the process or the exercise resets the conversation. The country decision and final sign-off belong to people. Exact mentions or replies wake a bot; ordinary messages and bot-generated mentions cannot create an agent loop.

## Run

Install Node.js 22.12 or later. No packages, API keys or accounts are needed.

```powershell
npm test
npm start
```

Open <http://127.0.0.1:8904/>. Keep the terminal running. To choose a port, set `$env:PORT = '8914'` before `npm start` in PowerShell. The server binds only to `127.0.0.1`.

Use **Original: US only** to reproduce the bug with `SW1A 1AA` or `K1A 0B1`. Switch to **Fixed: US, UK & Canada** to try the corrected validator. Walk the room using its next-step buttons; editable messages must still mention the designated bot. The product decision is explicitly `US`, `GB`, `CA`; unsupported countries cannot silently expand this exercise's scope.

Normalization accepts lowercase, outer whitespace and repeated whitespace at the UK/Canadian outward/inward boundary. It also accepts compact UK/Canadian inputs. It rejects arbitrary internal splits such as `S W1A 1AA`, invalid letters and non-string inputs. Postal format validation does not establish that an address exists or can receive deliveries. This sample does not place orders or process payments.

## Flow

```mermaid
flowchart TD
    Ticket[Human posts ticket] --> PM[Product agent summarizes]
    PM --> Diagnosis[Engineer owner requests read-only diagnosis]
    Diagnosis --> Decision[Product owner selects US, UK and Canada]
    Decision --> Spec[Product agent writes acceptance criteria]
    Spec --> Implement[Engineer owner requests implementation]
    Implement --> Tests[Real postcode acceptance checks]
    Tests --> Report[Product agent checks report against spec]
    Report --> Review[Human reviews source and signs off]
    Browser[Browser checkout] --> HTTP[Loopback HTTP app]
    HTTP --> Validator[Original or fixed postcode validator]
```

The server, rather than the message text, enforces action order, designated human roles, the explicit country decision and optimistic revisions. A stale event cannot repeat a step. The implementation step runs eight acceptance cases directly against the fixed function; `npm test` adds broader postcode, permission, replay and HTTP checks. The report review checks the report, not the code diff; a human still reviews the source.

## Code map

| File | Responsibility and connection |
| --- | --- |
| `package.json` | Runtime requirement and start/test commands; no dependencies. |
| `server.js` | Loopback HTTP server, fixed asset routes, JSON input limits, same-origin write check and in-memory room state. Delegates room transitions and postcode checks to `src/`. |
| `src/postcode.js` | Original US-only validator, corrected international validator, clear error and eight real acceptance checks. |
| `src/room.js` | People, bot ownership, workflow steps, exact mention/reply trigger, human decisions, state transitions and acceptance-report generation. |
| `public/index.html` | Accessible channel conversation, guided room controls and checkout form. |
| `public/app.js` | Calls HTTP APIs and renders messages/results as text, never model-provided HTML. |
| `public/style.css` | Indigo room sidebar and pale-blue work area with responsive layout and visible keyboard focus. |
| `prompts/pm.md` | Product-agent instructions for an optional real shared room. |
| `prompts/engineer.md` | Local engineer-agent instructions with diagnosis, implementation and review boundaries. |
| `test/checkout.test.js` | Node test suite for validation, workflow bypass attempts, human ownership, trigger behavior, replay and real HTTP routes. |
| `.gitignore` | Excludes dependencies, credentials, logs and generated artifacts. |
| `README.md` | Project explanation, limits, architecture, code map and execution guidance. |

## Optional native shared room

[Alook](https://github.com/alookai/alook) is the upstream shared-room application. This project independently recreates a checkout collaboration exercise; it is not an Alook client or a replacement for its daemon, WebSocket service, identity or queue implementation. Reference checked at upstream revision `3e549488d5f518018e4ac23ef1dc02ba8ca494b4`.

The upstream README describes this setup:

```powershell
npx @alook/app onboard
```

It requires Node.js 22.12 or later and opens the native app at <http://localhost:15210>. Follow the upstream onboarding, create a private team channel and connect each owner's local machine and chosen coding-agent runtime. Give the product bot the instructions in `prompts/pm.md` and the engineer bot `prompts/engineer.md`. Set the engineer's working directory to your copy of this project and enable mention-only operation. Keep the machines online during collaboration. Agent subscriptions or provider credentials are configured through your chosen runtime, not this example.

Native onboarding, real Codex/Claude inference, two-machine collaboration, WebSocket delivery, persistence and authentication have **not** been executed by this example. No external messages are sent. Human names are fictional. The local API accepts the exercise's named actor field and has no authentication; its role checks illustrate workflow order, not a production security boundary. Do not expose it publicly or use it with private data. Use the upstream application for real multi-user identity and access control.
