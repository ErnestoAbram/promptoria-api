# Promptoria API Standard Proposal

**Version:** 0.1.0-draft
**Status:** Draft for Review
**Date:** 2025-11-29
**Authors:** [Promptoria Contributors]

---

## Abstract

This document proposes a standard API specification for secure management, versioning, and verification of AI prompts. The **Promptoria API** provides a RESTful interface for creating, managing, and consuming prompts with cryptographic integrity guarantees, enabling offline verification of prompt authenticity and tamper detection.

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Goals and Non-Goals](#2-goals-and-non-goals)
3. [Terminology](#3-terminology)
4. [Architecture Overview](#4-architecture-overview)
5. [API Specification](#5-api-specification)
6. [Data Model](#6-data-model)
7. [Security Model](#7-security-model)
8. [Cryptographic Verification](#8-cryptographic-verification)
9. [Implementation Guidelines](#9-implementation-guidelines)
10. [Conformance Levels](#10-conformance-levels)
11. [Future Considerations](#11-future-considerations)
12. [References](#12-references)

---

## 1. Introduction

### 1.1 Problem Statement

As AI systems become integral to critical applications, the management of prompts—the instructions that guide AI behavior—faces significant challenges:

#### The Coupling Problem

In most current implementations, prompts are **embedded directly in application source code**:

```python
# Typical anti-pattern: prompt hardcoded in source
response = llm.chat(
    system="You are a helpful customer support agent. Be concise and professional...",
    user=query
)
```

This tight coupling creates serious problems:

- **Deployment friction**: Changing a prompt requires a full code deployment cycle
- **No separation of concerns**: AI behavior specialists cannot modify prompts without developer involvement
- **Testing complexity**: A/B testing or gradual rollout of prompt changes requires code branches
- **Audit blindness**: No record of what prompt was active at a given time
- **Security risks**: Prompts containing sensitive instructions are exposed in repositories
- **Rollback difficulty**: Reverting a problematic prompt means reverting code

#### Additional Requirements

Beyond decoupling, enterprise AI systems require:

- **Integrity**: Assurance that prompts have not been tampered with
- **Authenticity**: Verification of prompt origin and authorship
- **Versioning**: Controlled evolution of prompts over time
- **Auditability**: Tracking of changes for compliance and debugging
- **Interoperability**: Standard interfaces across different platforms

Current approaches lack standardization, leading to:
- Vendor lock-in
- Inconsistent security practices
- Difficulty in auditing AI behavior
- Limited portability of prompt libraries

### 1.2 Proposed Solution

The Promptoria API Standard **externalizes prompt management** from application code, enabling:

```python
# Decoupled pattern: prompt fetched at runtime by unique ID
prompt = promptoria.get_published("550e8400-e29b-41d4-a716-446655440000")

# Optional: verify cryptographic integrity
if promptoria.verify(prompt):
    response = llm.chat(system=prompt.content, user=query)
```

This approach provides:

- **Independent lifecycle**: Update prompts without code deployments
- **Role separation**: AI specialists manage prompts; developers manage code
- **Runtime flexibility**: Switch prompts instantly, enable A/B testing
- **Complete audit trail**: Every change tracked with timestamps and reasons
- **Cryptographic guarantees**: Verify prompt authenticity offline

The standard defines:

1. A **RESTful API** for prompt lifecycle management
2. A **data model** for prompts with versioning and metadata
3. A **security model** with JWT authentication and role-based access
4. A **cryptographic verification mechanism** using JWS (JSON Web Signature)
5. A **public verification endpoint** enabling offline integrity checks

### 1.3 Target Audience

- AI platform developers
- Enterprise AI governance teams
- Security architects
- Open source AI tooling maintainers

---

## 2. Goals and Non-Goals

### 2.1 Goals

| ID | Goal |
|----|------|
| G1 | Define a standard REST API for prompt CRUD operations |
| G2 | Enable cryptographic verification of prompt integrity |
| G3 | Support prompt versioning with temporal validity windows |
| G4 | Provide role-based categorization aligned with LLM conventions |
| G5 | Allow offline verification without server connectivity |
| G6 | Remain implementation-agnostic (database, IdP, cloud) |
| G7 | Support extensibility through metadata |

### 2.2 Non-Goals

| ID | Non-Goal |
|----|----------|
| NG1 | Define prompt content syntax or templating language |
| NG2 | Specify AI model integration or inference APIs |
| NG3 | Mandate specific authentication providers |
| NG4 | Define pricing or usage metering |
| NG5 | Specify storage backends or data residency |

---

## 3. Terminology

| Term | Definition |
|------|------------|
| **Prompt** | A text instruction intended to guide AI model behavior |
| **Prompt Version** | An immutable snapshot of prompt content with validity period |
| **Platform** | The server implementation hosting the Promptoria API |
| **Consumer** | A client application retrieving and using prompts |
| **Publisher** | An authenticated user creating or modifying prompts |
| **Signature** | A cryptographic proof of authenticity (JWS) |
| **Hash** | A SHA-256 digest of prompt content for integrity verification |
| **JWKS** | JSON Web Key Set containing public keys for signature verification |

### 3.1 Key Words

The key words "MUST", "MUST NOT", "REQUIRED", "SHALL", "SHALL NOT", "SHOULD", "SHOULD NOT", "RECOMMENDED", "MAY", and "OPTIONAL" in this document are to be interpreted as described in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).

---

## 4. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        PROMPTORIA PLATFORM                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │   Auth API   │    │  Prompt API  │    │  Public API  │       │
│  │  /api/auth   │    │ /api/prompts │    │ /api/public  │       │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘       │
│         │                   │                   │                │
│         ▼                   ▼                   ▼                │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    Service Layer                         │    │
│  │  ┌─────────┐  ┌─────────────┐  ┌────────────────────┐   │    │
│  │  │  Auth   │  │   Prompt    │  │  Crypto (Signing)  │   │    │
│  │  │ Service │  │   Service   │  │      Service       │   │    │
│  │  └─────────┘  └─────────────┘  └────────────────────┘   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                              │                                   │
│                              ▼                                   │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                   Storage Layer                          │    │
│  │         (Implementation-specific: SQL, NoSQL, etc.)      │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                         CONSUMERS                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │  Dashboard   │    │   SDK (TS)   │    │   SDK (JS)   │       │
│  │   (Web UI)   │    │  (Node.js)   │    │  (Browser)   │       │
│  └──────────────┘    └──────────────┘    └──────────────┘       │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              Offline Verification Flow                    │   │
│  │  1. Fetch JWKS (public keys)                             │   │
│  │  2. Fetch published prompt (content + hash + signature)  │   │
│  │  3. Verify: SHA-256(content) == hash                     │   │
│  │  4. Verify: JWS signature with public key                │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. API Specification

### 5.1 Base URL and Versioning

Implementations SHOULD use versioned base URLs:

```
https://{host}/v1/api/...
```

### 5.2 Authentication

All endpoints except those under `/api/public/` MUST require authentication via Bearer token:

```http
Authorization: Bearer <JWT>
```

### 5.3 Endpoints Overview

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/auth/login` | No | Authenticate and obtain JWT |
| `GET` | `/api/prompts` | Yes | List prompts for authenticated user |
| `POST` | `/api/prompts` | Yes | Create new prompt with initial version |
| `PUT` | `/api/prompts/{id}` | Yes | Update prompt metadata |
| `PATCH` | `/api/prompts/{id}/status` | Yes | Change prompt status with audit |
| `POST` | `/api/prompts/{id}/versions` | Yes | Create new version |
| `GET` | `/api/public/prompts/{id}` | No | Get published prompt with signatures |
| `GET` | `/api/public/keys/jwks.json` | No | Get platform public keys (JWKS) |
| `GET` | `/api/public/config/prompts` | No | Get prompt constraints |
| `GET` | `/health` | No | Service health check |

### 5.4 Endpoint Details

#### 5.4.1 Authentication

##### POST /api/auth/login

Authenticate a user and obtain access tokens.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "secret"
}
```

**Response (200 OK):**
```json
{
  "accessToken": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": 86400
}
```

**Error Responses:**
- `401 Unauthorized`: Invalid credentials
- `429 Too Many Requests`: Rate limit exceeded
- `503 Service Unavailable`: IdP quota exceeded

---

#### 5.4.2 Prompt Management

##### GET /api/prompts

List prompts visible to the authenticated user.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `status` | string | Filter by status: `ACTIVE`, `INACTIVE`, `DEPRECATED`, `all` |
| `name` | string | Filter by name (contains) |
| `role` | string | Filter by role: `SYSTEM`, `USER`, `ASSISTANT`, `TOOL` |
| `responsible` | string | Filter by responsible (contains) |
| `ids` | array | Filter by specific UUIDs |
| `metadata.{key}` | string | Filter by metadata value |

**Response (200 OK):**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "customer-support-agent",
    "description": "Main prompt for customer support chatbot",
    "status": "ACTIVE",
    "role": "SYSTEM",
    "responsible": "ai-team@example.com",
    "current": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "version": 3,
      "validFrom": "2025-01-01T00:00:00Z",
      "validUntil": "2025-12-31T23:59:59Z"
    },
    "metadata": {
      "department": "support",
      "language": "en"
    },
    "recommendedModel": "claude-3-sonnet",
    "ownerUserId": "user-123"
  }
]
```

---

##### POST /api/prompts

Create a new prompt with an initial version.

**Request:**
```json
{
  "name": "customer-support-agent",
  "description": "Main prompt for customer support chatbot",
  "responsible": "ai-team@example.com",
  "status": "ACTIVE",
  "role": "SYSTEM",
  "recommendedModel": "claude-3-sonnet",
  "metadata": {
    "department": "support"
  },
  "initialVersion": {
    "content": "You are a helpful customer support agent...",
    "validFrom": "2025-01-01T00:00:00Z",
    "validUntil": "2025-12-31T23:59:59Z"
  }
}
```

**Response (201 Created):**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "name": "customer-support-agent",
  ...
}
```

**Error Responses:**
- `400 Bad Request`: Invalid request body
- `409 Conflict`: Duplicate name

---

##### PATCH /api/prompts/{id}/status

Change prompt status with mandatory audit reason.

**Request:**
```json
{
  "status": "DEPRECATED",
  "reason": "Replaced by v2 prompt with improved safety guidelines"
}
```

**Response (200 OK):** Updated prompt object

---

##### POST /api/prompts/{id}/versions

Create a new version, replacing the current one.

**Request:**
```json
{
  "content": "You are a helpful customer support agent. Updated guidelines...",
  "validFrom": "2025-06-01T00:00:00Z",
  "validUntil": "2026-06-01T00:00:00Z"
}
```

**Response (200 OK):** Updated prompt object with new version info

---

#### 5.4.3 Public Endpoints

##### GET /api/public/prompts/{id}

Retrieve a published prompt with cryptographic signatures for verification.

**Response (200 OK):**
```json
{
  "content": "You are a helpful customer support agent...",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1",
  "promptoriaSignature": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InBsYXRmb3JtLWtleS0xIn0...",
  "userSignature": null
}
```

**Error Responses:**
- `404 Not Found`: Prompt not found or not valid (outside validity window or not ACTIVE)
- `429 Too Many Requests`: Rate limit exceeded

---

##### GET /api/public/keys/jwks.json

Retrieve platform public keys for signature verification (RFC 7517).

**Response (200 OK):**
```json
{
  "keys": [
    {
      "kty": "RSA",
      "kid": "platform-key-1",
      "alg": "RS256",
      "n": "0vx7agoebGcQSuuPiLJXZpt...",
      "e": "AQAB"
    }
  ]
}
```

---

### 5.5 Error Response Format

All error responses MUST follow this format:

```json
{
  "error": "Human-readable error message"
}
```

Implementations SHOULD include additional fields for debugging:

```json
{
  "error": "Prompt not found",
  "code": "PROMPT_NOT_FOUND",
  "details": {
    "promptId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

---

## 6. Data Model

### 6.1 Prompt

The core entity representing a managed prompt.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | UUID | Yes | Unique identifier |
| `name` | string | Yes | Human-readable name (unique per owner) |
| `description` | string | No | Detailed description |
| `responsible` | string | No | Contact or team responsible |
| `status` | PromptStatus | Yes | Current lifecycle status |
| `role` | PromptRole | No | LLM message role hint |
| `currentVersionId` | UUID | Yes | Reference to active version |
| `metadata` | Map<string,string> | No | Extensible key-value pairs |
| `recommendedModel` | string | No | Suggested AI model identifier |
| `ownerType` | OwnerType | Yes | Type of owner (USER, PROJECT) |
| `ownerId` | string | Yes | Owner identifier |

### 6.2 PromptVersion

An immutable snapshot of prompt content.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | UUID | Yes | Unique identifier |
| `version` | integer | Yes | Sequential version number |
| `content` | string | Yes | The actual prompt text |
| `validFrom` | datetime | No | Start of validity window (inclusive) |
| `validUntil` | datetime | Yes | End of validity window (exclusive) |
| `hash` | string | Yes | SHA-256 hex digest of content |
| `promptoriaSignature` | string | Yes | Platform JWS signature |
| `userSignature` | string | No | Optional user/publisher signature |
| `status` | VersionStatus | Yes | DRAFT, PUBLISHED, ARCHIVED |

### 6.3 Enumerations

#### PromptStatus
```
ACTIVE      - Prompt is active and can be published
INACTIVE    - Prompt is temporarily disabled
DEPRECATED  - Prompt is marked for removal
```

#### PromptRole
```
SYSTEM      - System/instruction message
USER        - User message template
ASSISTANT   - Assistant message template
TOOL        - Tool/function definition
```

#### OwnerType
```
USER        - Owned by individual user
PROJECT     - Owned by project/organization (future)
```

#### VersionStatus
```
DRAFT       - Version is being edited
PUBLISHED   - Version is publicly available
ARCHIVED    - Version is no longer active
```

### 6.4 Entity Relationships

```
┌─────────────────┐
│     Prompt      │
├─────────────────┤
│ id              │
│ name            │
│ status          │
│ currentVersionId│───────┐
│ ownerType       │       │
│ ownerId         │       │
└─────────────────┘       │
        │                 │
        │ 1:N             │ 1:1 (current)
        ▼                 ▼
┌─────────────────────────────┐
│       PromptVersion         │
├─────────────────────────────┤
│ id                          │
│ version                     │
│ content                     │
│ hash                        │
│ promptoriaSignature         │
│ validFrom / validUntil      │
└─────────────────────────────┘
```

---

## 7. Security Model

### 7.1 Authentication

#### 7.1.1 JWT Bearer Tokens

- Implementations MUST support JWT Bearer authentication
- Tokens SHOULD be signed with RS256 or ES256
- Token lifetime SHOULD be configurable (default: 24 hours)
- Refresh token support is OPTIONAL

#### 7.1.2 Token Structure

```json
{
  "sub": "user-123",
  "iss": "https://promptoria.example.com",
  "iat": 1732900000,
  "exp": 1732986400
}
```

Note: Roles are NOT included in the token. They MUST be fetched from the backend on each request requiring authorization.

### 7.2 Authorization

#### 7.2.1 Public Endpoints

The following endpoints MUST NOT require authentication:
- `GET /api/public/*`
- `GET /health`
- `POST /api/auth/login`

#### 7.2.2 Protected Endpoints

All other endpoints MUST require a valid JWT token.

#### 7.2.3 Resource Ownership

- Users can only access prompts they own (`ownerType=USER`, `ownerId=<uid>`)
- Future: Project-level access with role-based permissions

### 7.3 Rate Limiting

Implementations SHOULD implement rate limiting:

| Endpoint | Recommended Limit |
|----------|-------------------|
| `POST /api/auth/login` | 20 requests / 5 seconds per IP |
| `GET /api/public/prompts/{id}` | 12 requests / 3 seconds per IP |

Rate-limited responses MUST return `429 Too Many Requests` with `Retry-After` header.

### 7.4 Transport Security

- Implementations MUST support HTTPS in production
- HSTS SHOULD be enabled with `includeSubDomains` and `preload`
- HTTP SHOULD redirect to HTTPS

### 7.5 Content Security

Implementations SHOULD configure:
- Content-Security-Policy (CSP)
- X-Content-Type-Options: nosniff
- X-Frame-Options: SAMEORIGIN

---

## 8. Cryptographic Verification

### 8.1 Overview

The Promptoria standard enables **offline verification** of prompt integrity and authenticity through:

1. **Content Hash**: SHA-256 digest of prompt content
2. **Platform Signature**: JWS (RS256) signed by platform private key
3. **Public Key Distribution**: JWKS endpoint for key retrieval

### 8.2 Signing Process (Platform)

When a prompt version is created:

1. Compute SHA-256 hash of content:
   ```
   hash = SHA256(content).toHex()
   ```

2. Create JWT claims (manifest):
   ```json
   {
     "iss": "https://promptoria.example.com",
     "iat": 1732900000,
     "type": "prompt",
     "name": "customer-support-agent",
     "hash": "a3f2b8c9d4e5..."
   }
   ```

3. Sign with RS256 using platform private key:
   ```
   signature = JWS.sign(manifest, privateKey, { alg: "RS256", kid: "platform-key-1" })
   ```

### 8.3 Verification Process (Consumer)

To verify a prompt:

1. **Fetch JWKS** from `/api/public/keys/jwks.json`

2. **Fetch prompt** from `/api/public/prompts/{id}`

3. **Verify hash**:
   ```javascript
   const computedHash = SHA256(prompt.content).toHex();
   if (computedHash !== prompt.hash) {
     throw new Error("Content tampered");
   }
   ```

4. **Verify signature**:
   ```javascript
   const jwk = jwks.keys.find(k => k.kid === extractKid(prompt.promptoriaSignature));
   const isValid = await verifyJWS(prompt.promptoriaSignature, jwk);
   if (!isValid) {
     throw new Error("Invalid signature");
   }
   ```

5. **Verify claims** (optional but recommended):
   ```javascript
   const claims = decodeJWT(prompt.promptoriaSignature);
   if (claims.hash !== prompt.hash) {
     throw new Error("Hash mismatch in signature");
   }
   ```

### 8.4 Key Rotation

- Platforms SHOULD support multiple active keys in JWKS
- Old keys SHOULD remain in JWKS until all signed prompts expire
- Key ID (`kid`) MUST be included in JWS header

### 8.5 Algorithm Requirements

| Purpose | Required | Recommended |
|---------|----------|-------------|
| Content Hash | SHA-256 | - |
| Platform Signature | RS256 | RS256, ES256 |
| User Signature | OPTIONAL | HS256 (with user key) |

---

## 9. Implementation Guidelines

### 9.1 SDK Requirements

Conformant SDKs SHOULD provide:

```typescript
// Authentication
function login(baseUrl: string, credentials: LoginRequest): Promise<AuthTokens>;

// Prompt Management (authenticated)
function listPrompts(baseUrl: string, token: string, filter?: PromptFilter): Promise<PromptDTO[]>;
function createPrompt(baseUrl: string, token: string, request: PromptCreateRequest): Promise<PromptDTO>;
function updatePrompt(baseUrl: string, token: string, id: string, request: PromptUpdateRequest): Promise<PromptDTO>;
function createVersion(baseUrl: string, token: string, id: string, request: VersionCreateRequest): Promise<PromptDTO>;

// Public Access
function getPublishedPrompt(baseUrl: string, id: string): Promise<PublishedPromptDTO>;
function fetchJwks(baseUrl: string): Promise<Jwks>;

// Verification
function verifyPrompt(prompt: PublishedPromptDTO, jwk: Jwk): Promise<boolean>;
function isPromptValid(now: Date, validFrom: string, validUntil: string, status: string): boolean;
```

### 9.2 Error Handling

Implementations MUST:
- Return appropriate HTTP status codes
- Include error messages in response body
- NOT expose internal stack traces in production

### 9.3 Logging

Implementations SHOULD:
- Log authentication failures (without credentials)
- Log rate limit events
- Log signature verification failures
- NOT log prompt content or user credentials

### 9.4 Observability

Implementations SHOULD expose:
- Health check endpoint (`/health`)
- Metrics (cache hits, auth failures, rate limits)
- Distributed tracing (OpenTelemetry recommended)

---

## 10. Conformance Levels

### 10.1 Level 1: Core (Minimum Viable)

| Requirement | Description |
|-------------|-------------|
| CORE-1 | Implement `/api/auth/login` |
| CORE-2 | Implement `/api/prompts` (GET, POST) |
| CORE-3 | Implement `/api/public/prompts/{id}` |
| CORE-4 | Implement `/api/public/keys/jwks.json` |
| CORE-5 | Sign prompts with RS256 |
| CORE-6 | Include SHA-256 content hash |

### 10.2 Level 2: Standard

All Level 1 requirements, plus:

| Requirement | Description |
|-------------|-------------|
| STD-1 | Implement prompt versioning |
| STD-2 | Implement status change with audit |
| STD-3 | Implement rate limiting |
| STD-4 | Support metadata filtering |
| STD-5 | Provide SDK in at least one language |

### 10.3 Level 3: Extended

All Level 2 requirements, plus:

| Requirement | Description |
|-------------|-------------|
| EXT-1 | Support user signatures |
| EXT-2 | Implement version history endpoint |
| EXT-3 | Implement audit log endpoint |

---

## 11. Future Considerations

The following areas are identified for future standardization:

### 11.1 Desirable Extensions

The following features are desirable for mature implementations but are not required for any conformance level:

| Feature | Description | Benefit |
|---------|-------------|---------|
| OAuth2/OIDC | Support for OAuth 2.0 and OpenID Connect authentication | Enterprise SSO integration, standardized auth flows |
| Webhooks | Event notifications for prompt changes (create, update, publish, deprecate) | Real-time integrations, CI/CD pipelines, audit systems |

These MAY be implemented by platforms seeking to provide enhanced enterprise capabilities.

### 11.2 Planned Extensions

1. **Prompt Templates**: Standard syntax for variables (`{{variable}}`)
2. **Prompt Chains**: Linking prompts in sequences
3. **A/B Testing**: Multiple active versions with traffic splitting
4. **Approval Workflows**: Multi-stage publishing pipeline
5. **Import/Export**: Standard format for prompt portability

### 11.3 Under Discussion

1. **GraphQL API**: Alternative query interface
2. **Real-time Updates**: WebSocket/SSE for prompt changes
3. **Federated Discovery**: Cross-platform prompt sharing
4. **Semantic Versioning**: SemVer for prompt versions

---

## 12. References

### 12.1 Normative References

- [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) - Key words for use in RFCs
- [RFC 7515](https://www.rfc-editor.org/rfc/rfc7515) - JSON Web Signature (JWS)
- [RFC 7517](https://www.rfc-editor.org/rfc/rfc7517) - JSON Web Key (JWK)
- [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519) - JSON Web Token (JWT)
- [OpenAPI 3.0.3](https://spec.openapis.org/oas/v3.0.3) - OpenAPI Specification

### 12.2 Informative References

- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)
- [OAuth 2.0](https://oauth.net/2/)
- [OpenID Connect](https://openid.net/connect/)

---

## Appendix A: OpenAPI Specification

The complete OpenAPI specification is available at:
- [openapi.yaml](./openapi/openapi.yaml)

---

## Appendix B: Reference Implementation

A reference implementation is available at:
- Repository: [github.com/promptoria/promptoria](https://github.com/promptoria/promptoria)
- License: Apache 2.0

### B.1 Technology Stack

- **Backend**: Java 17, Spring Boot 3.3
- **Database**: Firestore (pluggable)
- **Authentication**: Firebase Auth (pluggable)
- **SDKs**: TypeScript, JavaScript

---

## Appendix C: Changelog

| Version | Date | Changes |
|---------|------|---------|
| 0.1.0-draft | 2025-11-29 | Initial draft |

---

## Appendix D: Contributors

- [Add contributors here]

---

*This document is a draft proposal for community review. Feedback is welcome via GitHub issues or the project mailing list.*
