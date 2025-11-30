# Prompt Verification Flow

This document explains how to verify prompt integrity and authenticity using the Promptoria API.

---

## Table of Contents

1. [Introduction](#introduction)
2. [Why Verification Matters](#why-verification-matters)
3. [Key Concepts](#key-concepts)
4. [Online vs Offline Verification](#online-vs-offline-verification)
5. [Verification Steps](#verification-steps)
6. [Complete Examples](#complete-examples)
7. [Offline Verification Guide](#offline-verification-guide)
8. [Error Handling](#error-handling)
9. [Security Considerations](#security-considerations)
10. [FAQ](#faq)

---

## Introduction

When your application retrieves a prompt from the Promptoria API, how do you know:

- The prompt content hasn't been modified in transit?
- The prompt actually comes from your trusted Promptoria platform?
- No malicious actor has tampered with the instructions your AI will follow?

**Verification** answers these questions by using cryptographic techniques to prove both the **integrity** (content hasn't changed) and **authenticity** (content comes from a trusted source) of prompts.

---

## Why Verification Matters

### The Risk Without Verification

```
┌─────────────┐                              ┌─────────────┐
│  Promptoria │  ───── Prompt ─────────────▶ │  Your App   │
│   Server    │                              │             │
└─────────────┘                              └─────────────┘
                        ▲
                        │
                   ┌────┴────┐
                   │ Attacker │  Could modify the prompt!
                   └─────────┘
```

Without verification, a man-in-the-middle attacker could:
- Modify prompts to inject malicious instructions
- Replace safe prompts with harmful ones
- Cause your AI to behave unexpectedly or dangerously

### The Solution: Cryptographic Verification

```
┌─────────────┐                              ┌─────────────┐
│  Promptoria │  ── Signed Prompt ─────────▶ │  Your App   │
│   Server    │     (content + hash +        │  (verifies  │
│             │      signature)              │  signature) │
└─────────────┘                              └─────────────┘
                        ▲
                        │
                   ┌────┴────┐
                   │ Attacker │  Cannot forge valid signature!
                   └─────────┘
```

With verification:
- Any modification to the content invalidates the hash
- Signatures can only be created with the platform's private key
- Your app can detect and reject tampered prompts

---

## Key Concepts

Before diving into the verification flow, let's understand the key concepts:

### SHA-256 Hash

A **hash** is a fixed-size "fingerprint" of content. The same content always produces the same hash, but even a tiny change produces a completely different hash.

```
Content: "You are a helpful assistant"
Hash:    "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5..."

Content: "You are a harmful assistant"  (one word changed)
Hash:    "7x9k2m4n5p6q7r8s9t0u1v2w3x4y5z6..."  (completely different!)
```

**Purpose:** Detect if content has been modified.

### JWS (JSON Web Signature)

A **JWS** is a cryptographically signed token that contains:

```
┌──────────────────────────────────────────────────────────┐
│                         JWS Token                         │
├──────────────┬──────────────────┬────────────────────────┤
│   Header     │     Payload      │       Signature        │
│  (metadata)  │    (claims)      │  (cryptographic proof) │
├──────────────┼──────────────────┼────────────────────────┤
│ {            │ {                │                        │
│  "alg":"RS256│  "iss":"https://│  [256 bytes of         │
│  "kid":"key1"│   promptoria.com│   cryptographic data]  │
│ }            │  "hash":"a3f2..."│                        │
│              │ }                │                        │
└──────────────┴──────────────────┴────────────────────────┘
```

**Purpose:** Prove the prompt comes from the Promptoria platform.

### JWKS (JSON Web Key Set)

A **JWKS** is a collection of public keys published by the platform. These keys are used to verify JWS signatures.

```json
{
  "keys": [
    {
      "kty": "RSA",           // Key type
      "kid": "platform-key-1", // Key ID (matches JWS header)
      "alg": "RS256",         // Algorithm
      "n": "0vx7ago...",      // RSA modulus (public)
      "e": "AQAB"             // RSA exponent (public)
    }
  ]
}
```

**Purpose:** Allow anyone to verify signatures without needing the private key.

### Public Key Cryptography

```
┌─────────────────────────────────────────────────────────────────┐
│                    How Signing Works                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  PLATFORM (has private key)          CONSUMER (has public key)  │
│  ─────────────────────────           ────────────────────────── │
│                                                                  │
│  1. Creates prompt content           4. Receives prompt + sig    │
│  2. Computes hash                    5. Fetches public key       │
│  3. Signs hash with PRIVATE key      6. Verifies with PUBLIC key │
│     └──▶ Creates signature              └──▶ Valid or Invalid    │
│                                                                  │
│  Only the platform can SIGN          Anyone can VERIFY           │
│  (requires private key)              (only needs public key)     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Online vs Offline Verification

### Online Verification

Verification that requires network connectivity to the Promptoria server.

```
Your App ──── fetch JWKS ────▶ Promptoria Server
Your App ──── fetch Prompt ──▶ Promptoria Server
Your App ──── verify locally ──
```

**When to use:** Real-time applications that always have connectivity.

### Offline Verification

Verification that works **without network connectivity** after an initial fetch.

```
PHASE 1: Initial Fetch (requires network)
─────────────────────────────────────────
Your App ──── fetch JWKS ────▶ Promptoria Server
Your App ──── fetch Prompt ──▶ Promptoria Server
Your App ──── cache locally ──▶ Local Storage

PHASE 2: Offline Verification (no network needed)
─────────────────────────────────────────────────
Your App ◀── read from cache ── Local Storage
Your App ──── verify locally ── (hash + signature)
Your App ──── use prompt ──────
```

**When to use:**
- Edge computing / IoT devices with intermittent connectivity
- High-availability systems that must work during network outages
- Performance-critical applications (no network latency)
- Air-gapped or restricted environments

**Key insight:** The JWKS (public keys) and signed prompts contain everything needed for verification. Once cached, no server communication is required.

---

## Verification Steps

### Flow Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                    VERIFICATION FLOW                              │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────────────┐  │
│  │  1. Fetch   │───▶│  2. Fetch   │───▶│  3. Verify Hash     │  │
│  │    JWKS     │    │   Prompt    │    │  SHA256(content)    │  │
│  └─────────────┘    └─────────────┘    └──────────┬──────────┘  │
│                                                    │              │
│                                                    ▼              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────────────┐  │
│  │  6. Use     │◀───│  5. Verify  │◀───│  4. Verify JWS      │  │
│  │   Prompt    │    │   Claims    │    │    Signature        │  │
│  └─────────────┘    └─────────────┘    └─────────────────────┘  │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### Step 1: Fetch Public Keys (JWKS)

Retrieve the platform's public keys for signature verification.

```bash
GET /api/public/keys/jwks.json
```

**Response:**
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

**Important notes:**
- JWKS can and should be cached (check `Cache-Control` headers)
- Multiple keys may exist during key rotation periods
- The `kid` (Key ID) is used to match signatures to keys

---

### Step 2: Fetch Published Prompt

Retrieve the prompt along with its hash and signature.

```bash
GET /api/public/prompts/{id}
```

**Response:**
```json
{
  "content": "You are a helpful assistant...",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1",
  "promptoriaSignature": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InBsYXRmb3JtLWtleS0xIn0...",
  "userSignature": null
}
```

**Fields explained:**
| Field | Description |
|-------|-------------|
| `content` | The actual prompt text to use with your LLM |
| `hash` | SHA-256 hash of content (for integrity check) |
| `promptoriaSignature` | JWS token signed by the platform (for authenticity) |
| `userSignature` | Optional signature by the prompt creator |

---

### Step 3: Verify Content Hash

Compute the SHA-256 hash of the content and compare it to the provided hash.

**What this proves:** The content has not been modified since it was signed.

```javascript
const crypto = require('crypto');

function verifyHash(content, expectedHash) {
  // Compute SHA-256 hash of the content
  const computedHash = crypto
    .createHash('sha256')
    .update(content, 'utf8')
    .digest('hex');

  // Compare with expected hash
  return computedHash === expectedHash;
}

// Usage
if (!verifyHash(prompt.content, prompt.hash)) {
  throw new Error('Content has been tampered!');
}
```

**If this fails:** The content was modified. Do NOT use the prompt.

---

### Step 4: Verify JWS Signature

Extract the Key ID from the JWS header, find the matching public key, and verify the signature.

**What this proves:** The prompt was signed by the Promptoria platform (not an impersonator).

```javascript
const jose = require('jose');

async function verifySignature(jws, jwks) {
  // Step 4a: Parse the JWS header to get the Key ID
  const { kid } = jose.decodeProtectedHeader(jws);

  // Step 4b: Find the matching public key
  const key = jwks.keys.find(k => k.kid === kid);
  if (!key) {
    throw new Error(`Key not found: ${kid}`);
  }

  // Step 4c: Import the public key and verify the signature
  const publicKey = await jose.importJWK(key, 'RS256');
  const { payload } = await jose.jwtVerify(jws, publicKey);

  return payload;
}
```

**If this fails:** The signature is invalid. The prompt may be forged. Do NOT use it.

---

### Step 5: Verify Claims

The JWS payload contains claims (metadata) that should be verified for additional security.

**Payload structure:**
```json
{
  "iss": "https://promptoria.example.com",
  "iat": 1732900000,
  "type": "prompt",
  "name": "customer-support-agent",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5..."
}
```

**Claims explained:**
| Claim | Description | Verification |
|-------|-------------|--------------|
| `iss` | Issuer URL | Must match your expected Promptoria instance |
| `iat` | Issued At (Unix timestamp) | Should not be in the future |
| `type` | Token type | Should be "prompt" |
| `name` | Prompt name | For informational purposes |
| `hash` | Content hash | Must match the prompt's hash field |

```javascript
function verifyClaims(claims, prompt, expectedIssuer) {
  // Verify issuer matches expected platform
  if (claims.iss !== expectedIssuer) {
    throw new Error('Invalid issuer - prompt from unknown platform');
  }

  // Verify the hash in claims matches the prompt hash
  if (claims.hash !== prompt.hash) {
    throw new Error('Hash mismatch - signature does not match content');
  }

  // Verify token wasn't issued in the future (clock skew check)
  if (claims.iat > Date.now() / 1000) {
    throw new Error('Token issued in the future - possible replay attack');
  }

  return true;
}
```

---

### Step 6: Use the Prompt

After all verifications pass, the prompt is safe to use with your LLM:

```javascript
const llm = new LLMClient();

const response = await llm.chat({
  system: prompt.content,
  user: userMessage
});
```

---

## Complete Examples

### Basic Online Verification (JavaScript)

```javascript
const crypto = require('crypto');
const jose = require('jose');

// Helper: Verify content hash
function verifyHash(content, expectedHash) {
  const computedHash = crypto
    .createHash('sha256')
    .update(content, 'utf8')
    .digest('hex');
  return computedHash === expectedHash;
}

// Helper: Verify JWS signature
async function verifySignature(jws, jwks) {
  const { kid } = jose.decodeProtectedHeader(jws);
  const key = jwks.keys.find(k => k.kid === kid);
  if (!key) throw new Error(`Key not found: ${kid}`);

  const publicKey = await jose.importJWK(key, 'RS256');
  const { payload } = await jose.jwtVerify(jws, publicKey);
  return payload;
}

// Helper: Verify claims
function verifyClaims(claims, prompt, expectedIssuer) {
  if (claims.iss !== expectedIssuer) throw new Error('Invalid issuer');
  if (claims.hash !== prompt.hash) throw new Error('Hash mismatch');
  if (claims.iat > Date.now() / 1000) throw new Error('Future token');
  return true;
}

// Main function: Get and verify a prompt
async function getVerifiedPrompt(id, baseUrl, expectedIssuer) {
  // Step 1: Fetch JWKS (public keys)
  const jwksResponse = await fetch(`${baseUrl}/api/public/keys/jwks.json`);
  const jwks = await jwksResponse.json();

  // Step 2: Fetch the prompt
  const promptResponse = await fetch(`${baseUrl}/api/public/prompts/${id}`);
  if (!promptResponse.ok) {
    throw new Error('Prompt not found');
  }
  const prompt = await promptResponse.json();

  // Step 3: Verify content hash (integrity)
  if (!verifyHash(prompt.content, prompt.hash)) {
    throw new Error('Content has been tampered!');
  }

  // Step 4: Verify JWS signature (authenticity)
  const claims = await verifySignature(prompt.promptoriaSignature, jwks);

  // Step 5: Verify claims
  verifyClaims(claims, prompt, expectedIssuer);

  // Step 6: Return verified content
  console.log('Prompt verified successfully!');
  return prompt.content;
}

// Usage
const content = await getVerifiedPrompt(
  '550e8400-e29b-41d4-a716-446655440000',
  'https://api.promptoria.example.com',
  'https://api.promptoria.example.com'
);
```

### Python Example

```python
import hashlib
import json
from jose import jwt, jwk
import requests

def verify_hash(content: str, expected_hash: str) -> bool:
    """Verify content integrity using SHA-256."""
    computed_hash = hashlib.sha256(content.encode('utf-8')).hexdigest()
    return computed_hash == expected_hash

def get_verified_prompt(prompt_id: str, base_url: str, expected_issuer: str) -> str:
    """Fetch and verify a prompt from Promptoria."""

    # Step 1: Fetch JWKS
    jwks_response = requests.get(f"{base_url}/api/public/keys/jwks.json")
    jwks = jwks_response.json()

    # Step 2: Fetch prompt
    prompt_response = requests.get(f"{base_url}/api/public/prompts/{prompt_id}")
    if not prompt_response.ok:
        raise Exception("Prompt not found")
    prompt = prompt_response.json()

    # Step 3: Verify hash
    if not verify_hash(prompt['content'], prompt['hash']):
        raise Exception("Content has been tampered!")

    # Step 4 & 5: Verify signature and claims
    # Extract kid from JWS header
    header = jwt.get_unverified_header(prompt['promptoriaSignature'])
    key = next((k for k in jwks['keys'] if k['kid'] == header['kid']), None)
    if not key:
        raise Exception(f"Key not found: {header['kid']}")

    # Verify signature
    public_key = jwk.construct(key)
    claims = jwt.decode(
        prompt['promptoriaSignature'],
        public_key,
        algorithms=['RS256'],
        options={"verify_aud": False}
    )

    # Verify claims
    if claims['iss'] != expected_issuer:
        raise Exception("Invalid issuer")
    if claims['hash'] != prompt['hash']:
        raise Exception("Hash mismatch in claims")

    print("Prompt verified successfully!")
    return prompt['content']

# Usage
content = get_verified_prompt(
    "550e8400-e29b-41d4-a716-446655440000",
    "https://api.promptoria.example.com",
    "https://api.promptoria.example.com"
)
```

---

## Offline Verification Guide

Offline verification enables your application to verify prompts without network connectivity.

### Why Use Offline Verification?

| Scenario | Benefit |
|----------|---------|
| Edge/IoT devices | Works with intermittent connectivity |
| High availability | Continues working during network outages |
| Performance | Eliminates network latency |
| Air-gapped systems | Works in isolated environments |
| Redundancy | Fallback when API is unavailable |

### Implementation Strategy

```
┌────────────────────────────────────────────────────────────────────┐
│                  OFFLINE VERIFICATION ARCHITECTURE                  │
├────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    CACHE LAYER                               │   │
│  │  ┌───────────────┐         ┌───────────────────────────┐    │   │
│  │  │  JWKS Cache   │         │     Prompt Cache          │    │   │
│  │  │  (public keys)│         │  (content + signatures)   │    │   │
│  │  │               │         │                           │    │   │
│  │  │  TTL: 24h     │         │  TTL: based on validUntil │    │   │
│  │  └───────────────┘         └───────────────────────────┘    │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              │                                      │
│         ┌────────────────────┼────────────────────┐                │
│         │                    │                    │                │
│         ▼                    ▼                    ▼                │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────────┐      │
│  │   Online    │     │   Offline   │     │    Fallback     │      │
│  │   Mode      │     │   Mode      │     │    Mode         │      │
│  │             │     │             │     │                 │      │
│  │ Fetch fresh │     │ Use cached  │     │ Use cached if   │      │
│  │ Update cache│     │ Verify local│     │ fetch fails     │      │
│  └─────────────┘     └─────────────┘     └─────────────────┘      │
│                                                                     │
└────────────────────────────────────────────────────────────────────┘
```

### Complete Offline-Capable Implementation

```javascript
const crypto = require('crypto');
const jose = require('jose');

class PromptoriaOfflineClient {
  constructor(baseUrl, expectedIssuer, storage) {
    this.baseUrl = baseUrl;
    this.expectedIssuer = expectedIssuer;
    this.storage = storage; // localStorage, AsyncStorage, file system, etc.
  }

  // ─────────────────────────────────────────────────────────────────
  // PHASE 1: CACHING (requires network)
  // ─────────────────────────────────────────────────────────────────

  async cacheJwks() {
    console.log('Fetching JWKS from server...');
    const response = await fetch(`${this.baseUrl}/api/public/keys/jwks.json`);
    const jwks = await response.json();

    // Cache with metadata
    const cached = {
      jwks,
      cachedAt: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours default
    };

    await this.storage.set('promptoria:jwks', JSON.stringify(cached));
    console.log('JWKS cached successfully');
    return jwks;
  }

  async cachePrompt(promptId) {
    console.log(`Fetching prompt ${promptId} from server...`);
    const response = await fetch(`${this.baseUrl}/api/public/prompts/${promptId}`);
    if (!response.ok) throw new Error('Prompt not found');

    const prompt = await response.json();

    // Cache the prompt
    await this.storage.set(`promptoria:prompt:${promptId}`, JSON.stringify({
      prompt,
      cachedAt: Date.now()
    }));

    console.log(`Prompt ${promptId} cached successfully`);
    return prompt;
  }

  // Pre-cache everything needed for offline operation
  async prepareForOffline(promptIds) {
    console.log('Preparing for offline operation...');

    // Cache JWKS
    await this.cacheJwks();

    // Cache all required prompts
    for (const id of promptIds) {
      await this.cachePrompt(id);
    }

    console.log('Ready for offline operation!');
  }

  // ─────────────────────────────────────────────────────────────────
  // PHASE 2: OFFLINE VERIFICATION (no network needed)
  // ─────────────────────────────────────────────────────────────────

  async getJwksFromCache() {
    const cached = await this.storage.get('promptoria:jwks');
    if (!cached) throw new Error('JWKS not cached - run prepareForOffline() first');

    const { jwks, expiresAt } = JSON.parse(cached);

    // Warn if cache is stale (but still use it offline)
    if (Date.now() > expiresAt) {
      console.warn('JWKS cache is stale - refresh when online');
    }

    return jwks;
  }

  async getPromptFromCache(promptId) {
    const cached = await this.storage.get(`promptoria:prompt:${promptId}`);
    if (!cached) throw new Error(`Prompt ${promptId} not cached`);

    return JSON.parse(cached).prompt;
  }

  verifyHash(content, expectedHash) {
    const computedHash = crypto
      .createHash('sha256')
      .update(content, 'utf8')
      .digest('hex');
    return computedHash === expectedHash;
  }

  async verifySignature(jws, jwks) {
    const { kid } = jose.decodeProtectedHeader(jws);
    const key = jwks.keys.find(k => k.kid === kid);
    if (!key) throw new Error(`Key not found: ${kid}`);

    const publicKey = await jose.importJWK(key, 'RS256');
    const { payload } = await jose.jwtVerify(jws, publicKey);
    return payload;
  }

  verifyClaims(claims, prompt) {
    if (claims.iss !== this.expectedIssuer) {
      throw new Error('Invalid issuer');
    }
    if (claims.hash !== prompt.hash) {
      throw new Error('Hash mismatch in signature');
    }
    return true;
  }

  // Main method: Get verified prompt (works offline!)
  async getVerifiedPrompt(promptId, options = {}) {
    const { forceOnline = false } = options;

    let jwks, prompt;

    if (forceOnline) {
      // Force fresh fetch
      jwks = await this.cacheJwks();
      prompt = await this.cachePrompt(promptId);
    } else {
      // Try cache first (offline-capable)
      try {
        jwks = await this.getJwksFromCache();
        prompt = await this.getPromptFromCache(promptId);
        console.log('Using cached data (offline mode)');
      } catch (cacheError) {
        // Fallback to network
        console.log('Cache miss, fetching from network...');
        jwks = await this.cacheJwks();
        prompt = await this.cachePrompt(promptId);
      }
    }

    // Verification (always works offline once data is cached)

    // Step 3: Verify hash
    if (!this.verifyHash(prompt.content, prompt.hash)) {
      throw new Error('VERIFICATION FAILED: Content has been tampered!');
    }

    // Step 4: Verify signature
    const claims = await this.verifySignature(prompt.promptoriaSignature, jwks);

    // Step 5: Verify claims
    this.verifyClaims(claims, prompt);

    console.log('Prompt verified successfully!');
    return prompt.content;
  }
}

// ─────────────────────────────────────────────────────────────────
// USAGE EXAMPLE
// ─────────────────────────────────────────────────────────────────

// Simple in-memory storage (replace with localStorage, file system, etc.)
const storage = {
  data: new Map(),
  async get(key) { return this.data.get(key); },
  async set(key, value) { this.data.set(key, value); }
};

const client = new PromptoriaOfflineClient(
  'https://api.promptoria.example.com',
  'https://api.promptoria.example.com',
  storage
);

// PHASE 1: Prepare for offline (do this while online)
await client.prepareForOffline([
  '550e8400-e29b-41d4-a716-446655440000',
  '660e8400-e29b-41d4-a716-446655440001'
]);

// PHASE 2: Use offline (no network needed!)
const content = await client.getVerifiedPrompt('550e8400-e29b-41d4-a716-446655440000');
console.log('Verified prompt:', content);
```

### Cache Refresh Strategy

```javascript
async function refreshCacheIfNeeded(client, promptIds) {
  const ONE_HOUR = 60 * 60 * 1000;
  const SIX_HOURS = 6 * ONE_HOUR;

  // Check JWKS age
  const jwksCached = await storage.get('promptoria:jwks');
  if (jwksCached) {
    const { cachedAt } = JSON.parse(jwksCached);
    if (Date.now() - cachedAt > SIX_HOURS) {
      console.log('JWKS cache is old, refreshing...');
      await client.cacheJwks();
    }
  }

  // Refresh prompts periodically
  for (const id of promptIds) {
    const cached = await storage.get(`promptoria:prompt:${id}`);
    if (cached) {
      const { cachedAt } = JSON.parse(cached);
      if (Date.now() - cachedAt > ONE_HOUR) {
        console.log(`Refreshing prompt ${id}...`);
        await client.cachePrompt(id);
      }
    }
  }
}
```

---

## Error Handling

### Error Reference

| Error | Meaning | Severity | Action |
|-------|---------|----------|--------|
| Hash mismatch | Content was modified after signing | Critical | Reject prompt immediately |
| Invalid signature | Signature doesn't match content | Critical | Reject prompt, possible forgery |
| Key not found | JWS references unknown key ID | High | Refresh JWKS and retry once |
| Issuer mismatch | Prompt from different platform | High | Reject prompt |
| Future token | `iat` claim is in the future | Medium | Reject (possible replay attack) |
| Prompt not found | No active prompt with this ID | Low | Handle gracefully, use fallback |
| Cache expired | Cached data is stale | Low | Refresh when online, but can still use |

### Recommended Error Handling

```javascript
async function safeGetPrompt(client, promptId, fallbackContent) {
  try {
    return await client.getVerifiedPrompt(promptId);
  } catch (error) {
    // Log for security monitoring
    console.error('Prompt verification failed:', {
      promptId,
      error: error.message,
      timestamp: new Date().toISOString()
    });

    // Categorize error severity
    if (error.message.includes('tampered') ||
        error.message.includes('Invalid signature')) {
      // CRITICAL: Possible attack
      alertSecurityTeam(error);
      throw error; // Do NOT use prompt
    }

    if (error.message.includes('Key not found')) {
      // Try refreshing JWKS once
      await client.cacheJwks();
      return await client.getVerifiedPrompt(promptId);
    }

    if (error.message.includes('not found') ||
        error.message.includes('not cached')) {
      // Prompt unavailable - use fallback if provided
      if (fallbackContent) {
        console.warn('Using fallback prompt');
        return fallbackContent;
      }
    }

    throw error;
  }
}
```

---

## Security Considerations

### Must Do

1. **Always verify BOTH hash AND signature**
   - Hash alone doesn't prove authenticity
   - Signature alone doesn't detect all tampering

2. **Fail closed**
   - If verification fails, reject the prompt
   - Never use unverified prompts in production

3. **Validate the issuer**
   - Always check the `iss` claim matches your expected Promptoria instance
   - Prevents cross-platform attacks

4. **Log verification failures**
   - Security incidents need visibility
   - Pattern detection for attacks

### Should Do

1. **Cache JWKS appropriately**
   - Reduce network calls
   - But refresh periodically (every 6-24 hours)
   - Respect `Cache-Control` headers

2. **Handle key rotation gracefully**
   - Multiple keys may be active simultaneously
   - If key not found, refresh JWKS and retry once

3. **Monitor for anomalies**
   - Sudden increase in verification failures
   - Requests for unknown prompt IDs
   - Unusual access patterns

### Must Not Do

1. **Never skip verification in production**
   - Even if it seems to "always work"
   - Attackers look for shortcuts

2. **Never expose private keys**
   - Only the platform has the private key
   - Public keys are safe to distribute

3. **Never trust unverified content**
   - Even from your own cache
   - Always verify before use

---

## FAQ

### Q: Why do I need both hash AND signature verification?

The hash verifies **integrity** (content wasn't changed), while the signature verifies **authenticity** (content came from Promptoria). An attacker could compute a valid hash for malicious content, but cannot forge a valid signature.

### Q: How often should I refresh the JWKS cache?

Recommended: every 6-24 hours when online. The platform will maintain old keys during rotation periods, so slightly stale JWKS still works.

### Q: What happens if verification fails?

**Do not use the prompt.** Log the failure for security monitoring and either:
- Retry with fresh data (in case of cache issues)
- Use a hardcoded fallback prompt
- Fail the operation entirely

### Q: Can I verify prompts in the browser?

Yes! The verification uses standard crypto APIs available in browsers. Use the Web Crypto API for hashing and a library like `jose` for JWS verification.

### Q: What's the performance impact of verification?

Minimal. SHA-256 hashing and RSA signature verification are fast operations (< 10ms typically). The network fetch is usually the bottleneck, which offline verification eliminates.

### Q: How do I handle prompt expiration?

Prompts have `validFrom` and `validUntil` timestamps. Check these before using:

```javascript
function isPromptValid(prompt) {
  const now = Date.now();
  const validFrom = new Date(prompt.validFrom).getTime();
  const validUntil = new Date(prompt.validUntil).getTime();
  return now >= validFrom && now < validUntil;
}
```

### Q: Can offline verification be used indefinitely?

Theoretically yes, as long as:
- The cached JWKS contains the key used to sign the prompt
- The prompt hasn't expired (`validUntil`)
- No key compromise has occurred

In practice, refresh when connectivity is available.

---

## Summary

```
┌──────────────────────────────────────────────────────────────────┐
│                    VERIFICATION CHECKLIST                         │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  □ Fetch JWKS (cache for offline)                                │
│  □ Fetch prompt with hash and signature                          │
│  □ Verify: SHA256(content) === hash                              │
│  □ Verify: JWS signature with public key                         │
│  □ Verify: Claims (issuer, hash match, not future)               │
│  □ Only then: Use the prompt                                     │
│                                                                   │
│  If ANY step fails → REJECT the prompt                           │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```
