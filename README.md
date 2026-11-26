# Cliproom

Cliproom is a lightweight, real-time collaborative paste lobby app built with React, Vite, Tailwind CSS, and Firebase (Anonymous Auth + Cloud Firestore).

A short lobby code (for example `K7P-492M`) is the only access secret—no passwords, no emails, and no third-party sign-in.

## Features

- **Frictionless Anonymous Identity**: First-time visitors pick a display name (up to 24 characters, defaulting to `Guest`) backed by Firebase Anonymous Auth.
- **Code-Gated Lobbies**: Create a permanent lobby with a generated code, share the code or `?lobby=CODE` deep link, and join from any device.
- **Paste Cards & Live Notepad**: View snippets as searchable, one-click copyable cards; click any card to open a live-synced collaborative notepad with Mono/Plain display modes, optional line numbers, and word wrap. (Note: `Mono` mode—stored as `syntaxMode: "code"`—uses a monospace font with line numbers and does not perform syntax highlighting.)
- **Owner Controls**: The anonymous identity that created a lobby can rename or permanently delete it; other members can collaborate on pastes or leave the lobby.

## Firebase Setup

1. Ensure `firebase-applet-config.json` is present in the project root with your Firebase web config and `firestoreDatabaseId`.
2. In the Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous** sign-in.
3. Deploy `firestore.rules` to your Firestore database.
4. If hosting on a custom domain (such as Netlify or Vercel), add that domain under **Authentication → Settings → Authorized domains**.

## Local Development

```bash
npm install
npm run dev
```

The dev server starts on `http://localhost:3000`.

## Scripts

- `npm run dev` — Start the Vite development server on port 3000.
- `npm run build` — Build the static production bundle into `dist/`.
- `npm run preview` — Preview the production build locally.
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`).
- `npm run test:rules` — Run `firestore.rules.test.ts` against the local Firestore emulator (requires Firebase CLI and Java JRE).
- `npm run test:rules:local` — Run `firestore.rules.test.ts` against an already-running Firestore emulator on `127.0.0.1:8080`.

## Deployment

Cliproom is a static frontend backed directly by Firebase—no backend server is required. Build with `npm run build` and deploy the `dist/` directory to Netlify, Vercel, or Firebase Hosting.
