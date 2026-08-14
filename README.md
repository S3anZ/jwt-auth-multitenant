<div align="center">

# 🚀 DeployCore Auth

### Production-Grade, Self-Hosted Multi-Tenant JWT & WebAuthn Authentication Engine

[![Fastify](https://img.shields.io/badge/Fastify-v5.2.1-black.svg?style=for-the-badge&logo=fastify)](https://fastify.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7.3-3178C6.svg?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1.svg?style=for-the-badge&logo=postgresql)](https://www.postgresql.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.40.0-C5A059.svg?style=for-the-badge)](https://orm.drizzle.team/)
[![React](https://img.shields.io/badge/React-18.3.1-61DAFB.svg?style=for-the-badge&logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4.1-646CFF.svg?style=for-the-badge&logo=vite)](https://vitejs.dev/)

<p align="center">
  <img src="./JWT/UIUX/public/logo.png" alt="DeployCore Auth Logo" width="160" />
</p>

<p align="center">
  A high-performance, enterprise-ready authentication platform featuring <b>RS256 JWT Token Rotation</b>, <b>Argon2id Hashing</b>, <b>WebAuthn / FIDO2 Passkeys</b>, <b>TOTP 2FA</b>, <b>Multi-Tenant RBAC</b>, <b>Real-Time SSE Database Telemetry Stream</b>, and <b>B-Tree Performance Indexing</b>.
</p>

</div>

---

## 📋 Table of Contents

- [✨ Overview](#-overview)
- [🖼️ User Interface Showcase](#️-user-interface-showcase)
- [⚡ Key Features](#-key-features)
- [🛠️ Tech Stack](#️-tech-stack)
- [🏗️ System Architecture](#️-system-architecture)
- [📁 Project Structure](#-project-structure)
- [⚙️ Prerequisites & Setup](#️-prerequisites--setup)
- [🔑 Environment Variables](#-environment-variables)
- [🚀 Running Locally](#-running-locally)
- [🧪 Testing Suite](#-testing-suite)
- [🔌 API Endpoints](#-api-endpoints)
- [🗄️ Database Schema & ERD](#️-database-schema--erd)
- [👑 SuperAdmin Access](#-superadmin-access)
- [🛡️ Security Highlights](#️-security-highlights)

---

## ✨ Overview

**DeployCore Auth** is an open-source, self-hosted multi-tenant authentication engine designed for enterprise applications, microservice architectures, and secure cloud platforms. 

### Why DeployCore Auth?
- **Zero-Trust Token Rotation**: Employs RS256 RSA keypair signing (`private.pem` / `public.pem`) with automatic refresh token reuse detection and token family revocation.
- **Passwordless Security**: Native WebAuthn / FIDO2 passkeys integration allowing users to log in via TouchID, FaceID, or hardware security keys (YubiKey).
- **Multi-Tenant Workspace Isolation**: Per-organization member tracking (`organization_members`), role persistence across organization switches, and isolated database ERD telemetry views.
- **Real-Time Database Streaming**: Live Server-Sent Events (SSE) stream (`GET /telemetry/stream`) broadcasting PostgreSQL table mutations and audit events to UI subscribers in real time.
- **High-Performance B-Tree Indexing**: Optimized database schema with explicit indexes for fast multi-tenant lookups and session verification.
- **Dedicated SuperAdmin Master Control**: Includes a full-bleed SuperAdmin Roster View for cross-tenant user management, emergency account eviction, and real-time security auditing.

---

## 🖼️ User Interface Showcase

### 1. Executive Control Panel & RS256 JWT Token Inspector
![Executive Control Panel Overview](./screenshots/fullpage_snapshot_localhost_2026-08-14-09-48-20.png)
*Live production node telemetry, API latency graphs, real-time security audit log, and decoded RS256 JWT token payload inspector.*

### 2. Multi-Tenant Workspace Gateway
![Organization Workspace Selection Gateway](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-02-04.png)
*Workspace selection gateway allowing users to join existing organizations or bootstrap brand new workspaces.*

### 3. Organization Members & Role-Based Access Control (RBAC)
![Organization Members Access Control](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-00-33.png)
*Per-organization member roster with role retention across workspace switches.*

### 4. Interactive Database ERD Visualizer & Schema Inspector
![Interactive Database ERD Visualizer](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-01-14.png)
*Live canvas visualizer rendering PostgreSQL database tables, foreign key relationships, record counts, and masked row data browser.*

### 5. Global Telemetry & Security Audit Stream
![Global Telemetry Audit Stream](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-00-47.png)
*High-frequency event stream logging user signups, logins, token rotations, passkey registrations, and security alerts.*

### 6. Rate Limiting & Brute-Force Lockout Shield
![Rate Limiting Protection Shield](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-01-31.png)
*Sliding-window IP rate limiter preventing brute-force attacks and credential stuffing with active lockout tracking.*

### 7. User Account & Profile Settings
![User Account Profile Settings](./screenshots/fullpage_snapshot_localhost_2026-08-14-10-01-43.png)
*Developer profile management, custom avatar uploads, organization membership overview, and account deletion controls.*

---

## ⚡ Key Features

### 🔐 Authentication & Credentials
- **RS256 Asymmetric JWT Tokens**: Short-lived Access Tokens (15 min) signed with RSA 2048-bit private keys.
- **Refresh Token Families**: Long-lived Refresh Tokens (30 days) stored as cryptographic Argon2id/SHA256 hashes in PostgreSQL with family-level automatic revocation upon replay attack detection.
- **Argon2id Password Security**: Modern password hashing resisting GPU/ASIC brute-force attacks.
- **WebAuthn / FIDO2 Passkeys**: Native browser hardware passkeys powered by `@simplewebauthn/server`.
- **RFC 6238 TOTP 2FA**: Time-based One-Time Passwords compatible with Google Authenticator, Authy, and 1Password with single-use backup emergency codes.
- **OAuth 2.0 Identity Accounts**: Linked Google & GitHub social authentication with official brand components.

### 🏢 Multi-Tenancy & Access Control (RBAC)
- **Organization Workspaces**: Workspace gateway launcher allowing users to join, create, or switch between multiple organization environments.
- **Per-Organization Role Retention**: Roles (`SuperAdmin`, `Owner`, `Admin`, `Developer`, `Viewer`) are persisted per organization in `organization_members`. Switching workspaces automatically restores the user's assigned role for that specific organization.
- **Leave Organization**: Users can leave an organization (clearing tokens and passkeys) while **strictly preserving security audit logs** for compliance.

### 👑 SuperAdmin Master Directory
- **SuperAdmin Roster View (`SuperAdminMasterUsersView.tsx`)**: Standalone full-bleed page listing every user across all organization workspaces in PostgreSQL.
- **Master Controls**: Inline role promotion/demotion, instant organization transfer, and emergency account eviction (`DELETE /superadmin/users/:userId`).
- **Dynamic Master Database ERD Selector**: Select and inspect any organization database schema dynamically from a live dropdown list.

### 🛡️ System Telemetry & Real-Time Engine
- **Server-Sent Events (SSE) Live Stream**: Event stream broadcasting real-time database mutations (`GET /telemetry/stream`).
- **Live ERD Inspector (`DatabaseInspectorView.tsx`)**: Visual database inspector detailing live PostgreSQL tables, record counts, schema types, foreign key relationships, and masked row data.
- **PostgreSQL B-Tree Indexes**: B-Tree performance indexing on `users.organization`, `organization_members(organization_id, user_id)`, `refresh_tokens(token_hash)`, and `audit_logs(created_at)`.
- **Security Audit Logs**: Persistent activity stream logging events (`LOGIN_SUCCESS`, `PASSKEY_REGISTERED`, `USER_LEFT_ORGANIZATION`) to `audit_logs`.

---

## 🛠️ Tech Stack

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Backend Framework** | **Fastify 5.2** | High-performance Node.js HTTP web framework |
| **Database** | **PostgreSQL 16** | Relational Database Management System |
| **ORM & Migrations** | **Drizzle ORM 0.40** | Type-safe SQL ORM with B-Tree indexing & schema migrations |
| **Real-Time Engine** | **Server-Sent Events (SSE)** | HTTP EventSource live stream broadcasting DB mutations |
| **Cryptography** | **Argon2id & JOSE** | Argon2 password hashing & RS256 JWT signing (`jose`) |
| **WebAuthn / FIDO2** | **@simplewebauthn/server** | WebAuthn passkey registration and verification |
| **2FA / TOTP** | **otpauth & qrcode** | RFC 6238 TOTP token generation and QR Code rendering |
| **Frontend Framework** | **React 18.3 & Vite 5.4** | Modern single-page frontend application |
| **Styling & Icons** | **Tailwind CSS & Lucide Icons** | Premium dark-themed UI styling and icons |

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    Client[💻 Web Client / Browser]
    Vite[⚡ Vite React Frontend :3000]
    Fastify[🚀 Fastify Backend API :3001]
    AuthGuard[🛡️ RBAC / JWT PreHandler]
    Postgres[(🗄️ PostgreSQL 16 Container)]
    Keys[🔑 RS256 PEM Keypair]

    Client -->|HTTP / REST| Vite
    Vite -->|Bearer Token & Cookies| Fastify
    Fastify --> AuthGuard
    AuthGuard -->|Verify Claims| Keys
    Fastify -->|Drizzle ORM Queries| Postgres
```

### Refresh Token Rotation & Replay Attack Defense
```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as Fastify Backend
    participant DB as PostgreSQL (refresh_tokens)

    Client->>API: POST /auth/refresh (Cookie: refreshToken_v1)
    API->>DB: Query tokenHash where familyId = F1
    alt Token valid & active
        API->>DB: Mark refreshToken_v1 as Revoked
        API->>DB: Issue new refreshToken_v2 (familyId = F1)
        API-->>Client: 200 OK (New Access Token & refreshToken_v2 Cookie)
    else Token already revoked (REPLAY ATTACK)
        API->>DB: REVOKE ALL TOKENS in Family F1!
        API-->>Client: 401 Unauthorized (Security Lockout)
    end
```

---

## 📁 Project Structure

```text
JWT-Auth/
├── JWT/
│   ├── backend/                      # Fastify REST API Backend
│   │   ├── keys/                     # RS256 PEM RSA Key Pairs
│   │   │   ├── private.pem
│   │   │   └── public.pem
│   │   ├── src/
│   │   │   ├── config/               # Environment & Config Schema
│   │   │   ├── db/                   # Drizzle ORM Schema & PostgreSQL Client
│   │   │   │   ├── initDb.ts         # Auto Table Verification & Backfill
│   │   │   │   ├── schema.ts         # PostgreSQL Relational Tables
│   │   │   │   └── seed.ts           # SuperAdmin Default User Boot Seed
│   │   │   ├── middleware/           # RBAC & Permission Guards
│   │   │   ├── plugins/              # Fastify JWT & CORS Plugins
│   │   │   ├── routes/               # API Endpoint Routes
│   │   │   │   ├── auth.ts           # Login, Register, Refresh, Sessions
│   │   │   │   ├── me.ts             # Profile, Avatar, Members Management
│   │   │   │   ├── oauth.ts          # Connected OAuth 2.0 Accounts
│   │   │   │   ├── organizations.ts  # Workspace Gateway & Member Switching
│   │   │   │   ├── passkeys.ts       # WebAuthn Passkeys Registration/Login
│   │   │   │   ├── rateLimit.ts      # Rate Limiter Telemetry & Lockouts
│   │   │   │   ├── superadmin.ts     # Master Roster & Platform Metrics
│   │   │   │   ├── telemetry.ts      # ERD Inspector & System Metrics
│   │   │   │   └── two-factor.ts     # TOTP 2FA Setup & Verification
│   │   │   ├── services/             # Rate Limiter Service
│   │   │   ├── utils/                # JWT Signing, Refresh Tokens, Key Generators
│   │   │   ├── app.ts                # Fastify Server Bootstrapper
│   │   │   ├── e2e.test.ts           # E2E Authentication Test Suite
│   │   │   └── rolePersistence.test.ts # Multi-Org Role Retention Test
│   │   ├── drizzle.config.ts         # Drizzle Studio Configuration
│   │   └── package.json
│   │
│   └── UIUX/                         # React + Vite UI Control Panel
│       ├── public/                   # Static Brand Assets (logo.png, favicon)
│       ├── src/
│       │   ├── components/           # React Views & UI Components
│       │   │   ├── ActivityStreamView.tsx
│       │   │   ├── ConnectedAccountsView.tsx
│       │   │   ├── DashboardView.tsx
│       │   │   ├── DatabaseInspectorView.tsx
│       │   │   ├── GoogleLogo.tsx
│       │   │   ├── LoginView.tsx
│       │   │   ├── MembersView.tsx
│       │   │   ├── OrganizationSelectView.tsx
│       │   │   ├── PasskeysView.tsx
│       │   │   ├── ProfileView.tsx
│       │   │   ├── RateLimiterView.tsx
│       │   │   ├── SuperAdminDashboardView.tsx
│       │   │   ├── SuperAdminMasterUsersView.tsx
│       │   │   └── TwoFactorView.tsx
│       │   ├── lib/                  # API Fetch Helpers
│       │   ├── types.ts              # TypeScript Domain Interfaces
│       │   └── App.tsx               # Main Application Router & Session State
│       └── package.json
└── README.md
```

---

## ⚙️ Prerequisites & Setup

### Prerequisites
- **Node.js**: `v18.0.0` or higher
- **npm**: `v9.0.0` or higher
- **Docker**: For running PostgreSQL 16 (or an existing PostgreSQL server)

---

## 🔑 Environment Variables

### Backend Configuration (`JWT/backend/.env`)

| Variable | Required | Default / Example | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `3001` | Fastify backend server listening port |
| `HOST` | No | `0.0.0.0` | Server bind host address |
| `DATABASE_URL` | Yes | `postgres://postgres:password@localhost:5432/jwtauth` | PostgreSQL connection string |
| `COOKIE_SECRET` | Yes | `<your-secret-key-min-32-chars>` | Fastify cookie signing secret |
| `JWT_ISSUER` | No | `DeployCore Auth Engine` | JWT `iss` claim issuer identifier |
| `JWT_AUDIENCE` | No | `DeployCore Cluster` | JWT `aud` claim audience identifier |
| `ACCESS_TOKEN_EXPIRY_MINUTES` | No | `15` | Short-lived Access Token lifespan in minutes |
| `REFRESH_TOKEN_EXPIRY_DAYS` | No | `7` | Refresh Token cookie expiration in days |
| `RATE_LIMIT_MAX_ATTEMPTS` | No | `5` | Maximum failed authentication attempts before lockout |
| `RATE_LIMIT_LOCKOUT_MINUTES` | No | `15` | Brute-force lockout duration in minutes |
| `DEFAULT_ORGANIZATION` | No | `DeployCore Labs` | Initial seed organization name |
| `DEFAULT_ROLE` | No | `Owner` | Initial seed user workspace role |
| `SUPERADMIN_EMAIL` | No | `supadm@gmail.com` | Initial seed SuperAdmin email address |
| `SUPERADMIN_PASSWORD` | No | `supadm@gmail.com` | Initial seed SuperAdmin password |

### Frontend Configuration (`JWT/UIUX/.env`)

| Variable | Required | Default / Example | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_BASE_URL` | Yes | `http://localhost:3001` | Backend REST API server URL |

---

## 🚀 Running Locally

### Step 1: Start PostgreSQL Container
Launch a PostgreSQL 16 container using Docker:
```bash
docker run -d \
  --name pg-jwtauth \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=jwtauth \
  -p 5432:5432 \
  postgres:16-alpine
```

### Step 2: Install Backend & Run Migrations
```bash
cd JWT/backend
npm install
npx drizzle-kit push
```

### Step 3: Launch Fastify Backend
```bash
npm run dev
```
*The backend API will start on `http://localhost:3001`.*

### Step 4: Install Frontend & Launch UI Panel
Open a new terminal window:
```bash
cd JWT/UIUX
npm install
npm run dev
```
*The frontend application will start on `http://localhost:3000`.*

---

## 🧪 Testing Suite

The repository includes standalone TypeScript test suites verifying cryptographic JWT signatures, E2E authentication flows, and multi-tenant role persistence.

### Run JWT Cryptographic Signature Test
```bash
cd JWT/backend
npx tsx src/utils/jwt.test.ts
```

### Run Multi-Organization Role Persistence Test
```bash
cd JWT/backend
npx tsx src/rolePersistence.test.ts
```

### Run Full E2E Auth Test Suite
```bash
cd JWT/backend
npx tsx src/e2e.test.ts
```

---

## 🔌 API Endpoints

### 🔐 Authentication (`/auth`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/auth/register` | Register new user account |
| `POST` | `/auth/login` | Authenticate with email & password |
| `POST` | `/auth/refresh` | Rotate refresh token and issue new access token |
| `POST` | `/auth/logout` | Revoke session and clear refresh token cookies |
| `GET` | `/auth/sessions` | List active sessions for authenticated user |
| `POST` | `/auth/sessions/:id/revoke` | Revoke specific session ID |

### 🔑 Passkeys & WebAuthn (`/auth/passkeys`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/auth/passkeys/register/options` | Generate WebAuthn registration options |
| `POST` | `/auth/passkeys/register/verify` | Verify and save new hardware passkey |
| `POST` | `/auth/passkeys/authenticate/options` | Generate WebAuthn login assertion options |
| `POST` | `/auth/passkeys/authenticate/verify` | Verify passkey login assertion |

### 🛡️ 2FA / TOTP (`/auth/2fa`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/auth/2fa/status` | Check TOTP 2FA enabled status |
| `POST` | `/auth/2fa/setup` | Generate TOTP secret key & QR Code |
| `POST` | `/auth/2fa/enable` | Verify 6-digit TOTP code and enable 2FA |
| `POST` | `/auth/2fa/disable` | Disable TOTP 2FA |

### 🏢 Organizations (`/organizations`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/organizations` | List all available organization workspaces with member counts |
| `POST` | `/organizations/join` | Join or switch active workspace (retains assigned role) |
| `POST` | `/organizations/create` | Create a new organization workspace |
| `POST` | `/organizations/leave` | Leave current workspace (preserves audit logs) |

### 👑 SuperAdmin Controls (`/superadmin`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/superadmin/stats` | Retrieve platform-wide metrics (SuperAdmin Only) |
| `GET` | `/superadmin/users` | Retrieve master directory of all users across all orgs |
| `PATCH` | `/superadmin/users/:userId/role` | Master role promotion/demotion or org transfer |
| `DELETE` | `/superadmin/users/:userId` | Evict user account permanently from PostgreSQL |

### ⚡ Telemetry & Real-Time Sync (`/telemetry`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/telemetry/stream` | Server-Sent Events (SSE) live database mutation stream |
| `GET` | `/telemetry/database` | Live PostgreSQL schema tables, row counts, & ERD relations |
| `GET` | `/telemetry/database/rows/:table` | Filtered row browser per tenant / SuperAdmin master scope |
| `GET` | `/telemetry/system` | Server system health, CPU, memory, & connection metrics |

---

## 🔗 How to Integrate DeployCore Auth into External Applications

External applications (React, Next.js, Node.js, Python, Mobile apps, or microservices) can integrate authentication in **3 flexible ways**:

### 1. Stateless RS256 JWT Verification (For Microservices & API Gateways)
External microservices do not need to call the Auth server on every request. They can verify access tokens **100% statelessly** using the public key:

1. Copy or fetch the RSA public key (`keys/public.pem`).
2. Verify incoming request header `Authorization: Bearer <accessToken>` in your backend using any standard JWT library (`jose`, `jsonwebtoken`, `PyJWT`, `go-jose`).

**Node.js / Express / Fastify Microservice Example:**
```typescript
import * as jose from 'jose';
import fs from 'fs';

const publicKeyPem = fs.readFileSync('./keys/public.pem', 'utf8');

async function verifyRequestToken(authHeader: string) {
  const token = authHeader.replace('Bearer ', '');
  const publicKey = await jose.importSPKI(publicKeyPem, 'RS256');
  
  const { payload } = await jose.jwtVerify(token, publicKey, {
    issuer: 'DeployCore Auth Engine',
    audience: 'DeployCore Cluster',
  });
  
  // Extracted user claims available statelessly:
  // payload.sub (User ID), payload.email, payload.role, payload.organization
  return payload;
}
```

### 2. REST API Client Integration (For Frontend Web & Mobile Apps)
Frontends interact directly with DeployCore Auth endpoints:
- **Authentication**: `POST /auth/login` or `POST /auth/register` (receives Bearer Access Token & sets httpOnly `refreshToken` cookie).
- **Protected Requests**: Include `Authorization: Bearer <accessToken>` in request headers.
- **Silent Token Rotation**: On 401 Unauthorized responses, send `POST /auth/refresh` with credentials to rotate the refresh token family and obtain a new 15-minute access token.
- **Passkeys & 2FA**: WebAuthn hardware passkey registration (`/auth/passkeys/register/*`) and TOTP authenticator setup (`/auth/2fa/*`).

### 3. Real-Time Data Sync Stream (Server-Sent Events)
External web dashboards can subscribe to real-time database write mutations via Server-Sent Events (`EventSource`):
```typescript
const eventSource = new EventSource('http://localhost:3001/telemetry/stream');

eventSource.onmessage = (event) => {
  const payload = JSON.parse(event.data);
  if (payload.type === 'db_mutation') {
    console.log('PostgreSQL write mutation detected:', payload.tableName);
    // Trigger real-time UI refresh
  }
};
```

---

## 🗄️ Database Schema & ERD

```mermaid
erDiagram
    users ||--o{ organization_members : "belongs to"
    organizations ||--o{ organization_members : "contains"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ audit_logs : "generates"
    users ||--o{ passkeys : "registers"
    users ||--o{ oauth_accounts : "links"

    users {
        uuid id PK
        string email
        string password_hash
        string organization
        string role
        boolean totp_enabled
    }

    organizations {
        uuid id PK
        string name
        string slug
        integer members_count
    }

    organization_members {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        string role
        timestamp joined_at
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        uuid family_id
        string token_hash
        timestamp expires_at
        timestamp revoked_at
    }

    audit_logs {
        uuid id PK
        uuid user_id FK
        string event
        string ip_address
        string status
    }
```

---

## 👑 SuperAdmin Access & Customization

A default **SuperAdmin** account is automatically seeded into PostgreSQL on backend startup (`app.ts` -> `ensureSuperAdminUser()`).

### 1. Default SuperAdmin Credentials:
- **Email**: `supadm@gmail.com`
- **Password**: `supadm@gmail.com`
- **Role**: `SuperAdmin`
- **Scope**: Full platform control, SuperAdmin Master Users Directory, cross-tenant database inspection.

### 2. How to Change SuperAdmin Credentials (3 Methods):

#### Method A: Via Environment Variables (`.env`)
Before launching the server for the first time, set custom SuperAdmin credentials in `JWT/backend/.env`:
```env
SUPERADMIN_EMAIL=admin@yourdomain.com
SUPERADMIN_PASSWORD=YourStrongSecurePassword123!
```
*On server boot, the backend automatically seeds `admin@yourdomain.com` with `SuperAdmin` permissions in PostgreSQL.*

#### Method B: Via Profile Settings UI (In-App)
1. Log in with the default SuperAdmin credentials.
2. Navigate to **Settings & Profile** (`/settings`).
3. Update your email address or account password directly from the user control panel.

#### Method C: Master Role Promotion via PostgreSQL SQL Query
To promote any registered user account to **SuperAdmin** directly in PostgreSQL:
```sql
UPDATE users 
SET role = 'SuperAdmin' 
WHERE email = 'your-user@domain.com';
```

---

## 🛡️ Security Highlights

1. **Token Replay Defense**: If a stolen refresh token is replayed, Fastify detects the revoked state and immediately invalidates the entire token family.
2. **Zero Plaintext Credentials**: Passwords are hashed using Argon2id, refresh tokens are hashed using SHA-256/Argon2id, and TOTP secrets are stored encrypted.
3. **Audit Trail Integrity**: Leaving an organization or updating roles retains all security audit trail logs (`audit_logs`) for compliance and forensic auditing.

