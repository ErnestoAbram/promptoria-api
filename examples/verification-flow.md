# Prompt Verification Flow

This document explains how to verify prompt integrity and authenticity.

## Overview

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

## Step 1: Fetch Public Keys (JWKS)

```bash
GET /api/public/keys/jwks.json
```

Response:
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

**Note:** JWKS can be cached. Check `Cache-Control` headers.

## Step 2: Fetch Published Prompt

```bash
GET /api/public/prompts/{id}
```

Response:
```json
{
  "content": "You are a helpful assistant...",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1",
  "promptoriaSignature": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6InBsYXRmb3JtLWtleS0xIn0...",
  "userSignature": null
}
```

## Step 3: Verify Content Hash

Compute SHA-256 of the content and compare:

```javascript
const crypto = require('crypto');

function verifyHash(content, expectedHash) {
  const computedHash = crypto
    .createHash('sha256')
    .update(content, 'utf8')
    .digest('hex');

  return computedHash === expectedHash;
}

// Usage
if (!verifyHash(prompt.content, prompt.hash)) {
  throw new Error('Content has been tampered!');
}
```

## Step 4: Verify JWS Signature

Extract the Key ID from the JWS header and verify with the corresponding public key:

```javascript
const jose = require('jose');

async function verifySignature(jws, jwks) {
  // Parse the JWS header to get kid
  const { kid } = jose.decodeProtectedHeader(jws);

  // Find the matching key
  const key = jwks.keys.find(k => k.kid === kid);
  if (!key) {
    throw new Error(`Key not found: ${kid}`);
  }

  // Import and verify
  const publicKey = await jose.importJWK(key, 'RS256');
  const { payload } = await jose.jwtVerify(jws, publicKey);

  return payload;
}
```

## Step 5: Verify Claims

The JWS payload contains claims that should be verified:

```json
{
  "iss": "https://promptoria.example.com",
  "iat": 1732900000,
  "type": "prompt",
  "name": "customer-support-agent",
  "hash": "a3f2b8c9d4e5f6a7b8c9d0e1f2a3b4c5..."
}
```

Verify:
- `iss` matches expected issuer
- `hash` matches the prompt hash
- `iat` is not in the future

```javascript
function verifyClaims(claims, prompt, expectedIssuer) {
  if (claims.iss !== expectedIssuer) {
    throw new Error('Invalid issuer');
  }

  if (claims.hash !== prompt.hash) {
    throw new Error('Hash mismatch in signature');
  }

  if (claims.iat > Date.now() / 1000) {
    throw new Error('Token issued in the future');
  }

  return true;
}
```

## Step 6: Use the Prompt

After successful verification, the prompt is safe to use:

```javascript
const llm = new LLMClient();

const response = await llm.chat({
  system: prompt.content,
  user: userMessage
});
```

## Complete Example

```javascript
async function getVerifiedPrompt(id, baseUrl, expectedIssuer) {
  // Step 1: Fetch JWKS
  const jwksResponse = await fetch(`${baseUrl}/api/public/keys/jwks.json`);
  const jwks = await jwksResponse.json();

  // Step 2: Fetch prompt
  const promptResponse = await fetch(`${baseUrl}/api/public/prompts/${id}`);
  if (!promptResponse.ok) {
    throw new Error('Prompt not found');
  }
  const prompt = await promptResponse.json();

  // Step 3: Verify hash
  if (!verifyHash(prompt.content, prompt.hash)) {
    throw new Error('Content tampered');
  }

  // Step 4: Verify signature
  const claims = await verifySignature(prompt.promptoriaSignature, jwks);

  // Step 5: Verify claims
  verifyClaims(claims, prompt, expectedIssuer);

  // Step 6: Return verified content
  return prompt.content;
}
```

## Error Handling

| Error | Meaning | Action |
|-------|---------|--------|
| Hash mismatch | Content was modified | Reject prompt |
| Invalid signature | Not signed by platform | Reject prompt |
| Key not found | Key rotation issue | Refresh JWKS and retry |
| Issuer mismatch | Wrong platform | Reject prompt |
| Prompt not found | Expired or inactive | Handle gracefully |

## Security Considerations

1. **Always verify both hash AND signature**
2. **Cache JWKS** but refresh periodically (respect Cache-Control)
3. **Handle key rotation** - multiple keys may be active
4. **Fail closed** - reject prompts that fail verification
5. **Log verification failures** for security monitoring
