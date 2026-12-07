<div align="center">

<br />

<h1>Halk</h1>

<h3>A production-ready, end-to-end encrypted chat template.</h3>

<p>
  <strong>React Native · Expo · NestJS · WebSockets · TypeScript · Signal Protocol</strong>
</p>

<br />

[![License: MIT](https://img.shields.io/badge/License-MIT-white?style=flat-square)](./LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D18.x-white?style=flat-square)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-white?style=flat-square)](https://www.typescriptlang.org)
[![Platform](https://img.shields.io/badge/Platform-iOS%20%7C%20Android-white?style=flat-square)](#)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-white?style=flat-square)](#contributing)

<br />

<p align="center">
  <img src="https://i.imgur.com/38cNdka.png" alt="Halk UI Preview" width="320" style="border-radius: 8px" />
</p>

</div>

---

## Overview

**Halk** is a full-stack, real-time messaging template built to be a **firm, production-grade foundation** for developers who want to ship their own secure chat application without starting from scratch.

It ships with:

- **End-to-end encryption** out of the box, using the **Signal Protocol** (X3DH + Double Ratchet).
- A **cross-platform mobile client** built with React Native and Expo (iOS + Android from a single codebase).
- A **structured, scalable backend** powered by NestJS, ready to grow with your product.
- **Low-latency, bidirectional messaging** via WebSockets (Socket.IO).
- A **clean, well-typed, extensible codebase** — fully written in TypeScript, easy to audit, fork, and customize.

> **Note:** This template is a strong starting point, not a finished product. You are expected to harden security, configure scaling, and adapt the architecture to your specific deployment needs before going live.

---

## Features

- 🔐 **End-to-end encryption** — Signal Protocol (X3DH + Double Ratchet) implemented on the client.
- ⚡ **Real-time messaging** — WebSocket-based, event-driven communication.
- 📱 **Cross-platform** — iOS and Android from the same Expo codebase.
- 🧠 **Optimized state management** — Stale-closure–safe socket listeners, memoized UI components, and controlled re-renders.
- 🧱 **Typed full-stack** — Shared TypeScript types between client and server.
- 🧩 **Modular architecture** — Independent `client/` and `server/` workspaces.
- 🎨 **Themed UI** — Light/dark support, reusable components, and a consistent design system.

---

## Stack

| Layer                 | Technology               | Purpose                                          |
| --------------------- | ------------------------ | ------------------------------------------------ |
| **Mobile Client**     | React Native, Expo       | Cross-platform iOS/Android UI                     |
| **Backend Server**    | NestJS                   | Structured, scalable Node.js API                  |
| **Real-time Layer**   | WebSockets (Socket.IO)   | Bidirectional, low-latency messaging              |
| **Cryptography**      | Signal Protocol          | End-to-end encryption (X3DH + Double Ratchet)     |
| **Language**          | TypeScript (full-stack)  | Type safety across the entire codebase            |

---

## Architecture

```
┌──────────────────────┐        WebSocket (Socket.IO)        ┌──────────────────────┐
│   Mobile Client      │ ◄─────────────────────────────────► │   NestJS Backend     │
│   React Native/Expo  │                                     │   Gateway + REST     │
│   Signal Protocol    │                                     │   Auth + Persistence │
└──────────────────────┘                                     └──────────────────────┘
```

- The **client** handles UI, encryption/decryption, and local session storage.
- The **server** handles authentication, message routing, and persistent storage.
- All messages are **encrypted on the client** and **decrypted on the recipient's client** — the server never sees plaintext.

---

## Project Structure

```
halk/
├── client/                 # React Native / Expo application
│   ├── app/                # Expo Router routes (screens)
│   ├── components/         # Reusable UI components
│   ├── contexts/           # React contexts (user, chats)
│   ├── lib/                # Crypto, storage, helpers
│   ├── socket/             # Socket client + event handlers
│   └── ...
│
└── server/                 # NestJS backend
    ├── src/
    │   ├── modules/        # Feature modules (auth, chat, user)
    │   ├── gateways/       # WebSocket gateways
    │   └── ...
    └── ...
```

Each workspace is **self-contained** with its own `package.json` and dependencies. You can develop, test, and deploy them independently.

---

## Prerequisites

Before you begin, ensure you have:

- **Node.js** `>= 18.x` — [download](https://nodejs.org)
- **npm** or **yarn**
- **Expo CLI** — `npm install -g expo-cli`
- **NestJS CLI** _(optional)_ — `npm install -g @nestjs/cli`
- **Expo Go** installed on a physical device, or a configured iOS/Android emulator
- A **MongoDB** instance (local or Atlas) for the backend

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/apozinn/halk.git
cd halk
```

### 2. Install dependencies

```bash
# Client
cd client && npm install

# Server
cd ../server && npm install
```

### 3. Configure environment variables

Create `.env` files in each workspace based on the examples below.

**`server/.env`**

```env
PORT=3000
DATABASE_URL=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
```

**`client/.env`**

```env
EXPO_PUBLIC_API_URL=http://localhost:3000
```

> **Note for Android emulators:** use `http://10.0.2.2:3000` instead of `localhost`.
> **Note for physical devices:** use your machine's LAN IP (e.g. `http://192.168.1.x:3000`).

### 4. Start the development servers

```bash
# Terminal 1 — Backend
cd server && npm run start:dev

# Terminal 2 — Client
cd client && npm start
```

The backend will be available at `http://localhost:3000`.
The Expo CLI will display a QR code — scan it with **Expo Go** to launch on your device, or press `i` / `a` to open in an iOS / Android simulator.

---

## Building for Production

```bash
# Backend
cd server
npm run build
npm run start:prod

# Client (EAS Build — recommended)
cd client
npx eas build --platform android
npx eas build --platform ios
```

Refer to the official [EAS Build documentation](https://docs.expo.dev/build/introduction/) for CI/CD integration.

---

## Security Notes

Halk implements the **Signal Protocol** for end-to-end encryption:

- **X3DH** for initial key agreement.
- **Double Ratchet** for forward secrecy and post-compromise security.
- **XChaCha20-Poly1305** for authenticated encryption.
- **Ed25519** for signature verification of signed prekeys.

> ⚠️ This is a **reference implementation**, not a formally audited cryptographic product. If you're deploying to production, consider a security audit before handling sensitive user data.

---

## Contributing

Contributions are welcome. If you're using Halk as a base for your own product, feel free to:

1. Fork the repository.
2. Create a feature branch: `git checkout -b feat/your-feature`.
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/).
4. Open a Pull Request.

For major changes, please open an issue first to discuss what you'd like to change.

---

## License

Released under the [MIT License](./LICENSE).