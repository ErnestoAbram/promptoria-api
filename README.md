# Promptoria API Standard

A standard API specification for secure management, versioning, and verification of AI prompts.

## Overview

The Promptoria API provides a RESTful interface for creating, managing, and consuming prompts with cryptographic integrity guarantees, enabling offline verification of prompt authenticity and tamper detection.

### Key Features

- **Decoupled Prompt Management**: Externalize prompts from application code
- **Cryptographic Verification**: SHA-256 hashing + JWS signatures
- **Offline Verification**: Verify prompt integrity without server connectivity
- **Versioning**: Temporal validity windows and version history
- **Role-Based**: Aligned with LLM message roles (SYSTEM, USER, ASSISTANT, TOOL)

## Documentation

| Document | Description |
|----------|-------------|
| [STANDARD_PROPOSAL.md](./STANDARD_PROPOSAL.md) | Complete specification document |
| [openapi/openapi.yaml](./openapi/openapi.yaml) | OpenAPI 3.0 specification |
| [schemas/](./schemas/) | JSON schemas for validation |
| [examples/](./examples/) | SDK usage examples |

## Quick Start

### Fetching a Published Prompt

```bash
curl https://api.promptoria.example.com/api/public/prompts/{id}
```

Response:
```json
{
  "content": "You are a helpful assistant...",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5...",
  "promptoriaSignature": "eyJhbGciOiJSUzI1NiIs..."
}
```

### Verification Flow

1. Fetch public keys from `/api/public/keys/jwks.json`
2. Fetch prompt from `/api/public/prompts/{id}`
3. Verify: `SHA256(content) === hash`
4. Verify JWS signature with public key

## Conformance Levels

| Level | Description |
|-------|-------------|
| **Core** | Minimum viable implementation (auth, CRUD, signing) |
| **Standard** | Versioning, rate limiting, SDK support |
| **Extended** | User signatures, audit logs, webhooks |

## API Endpoints

### Public (No Authentication)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/public/prompts/{id}` | Get published prompt with signatures |
| GET | `/api/public/keys/jwks.json` | Get platform public keys |
| GET | `/health` | Health check |

### Protected (JWT Required)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Authenticate |
| GET | `/api/prompts` | List user's prompts |
| POST | `/api/prompts` | Create prompt |
| PUT | `/api/prompts/{id}` | Update prompt |
| POST | `/api/prompts/{id}/versions` | Create new version |

## Security

- JWT Bearer authentication (RS256/ES256)
- HTTPS required in production
- Rate limiting on public endpoints
- Content-Security-Policy headers

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

## License

Apache License 2.0 - See [LICENSE](./LICENSE)

## Status

**Version**: 0.1.0-draft
**Status**: Draft for Review

---

*This is a community-driven standard. Feedback and contributions are welcome!*
