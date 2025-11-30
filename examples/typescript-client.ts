/**
 * Promptoria API TypeScript Client Example
 *
 * This example demonstrates how to:
 * 1. Fetch a published prompt
 * 2. Verify its integrity (hash)
 * 3. Verify its signature (JWS)
 */

// Types
interface PublishedPrompt {
  content: string;
  hash: string;
  promptoriaSignature: string;
  userSignature: string | null;
}

interface Jwks {
  keys: JwkKey[];
}

interface JwkKey {
  kty: string;
  kid: string;
  alg: string;
  n?: string;
  e?: string;
}

// Configuration
const BASE_URL = "https://api.promptoria.example.com";

/**
 * Fetch JWKS (public keys) from the platform
 */
async function fetchJwks(): Promise<Jwks> {
  const response = await fetch(`${BASE_URL}/api/public/keys/jwks.json`);
  if (!response.ok) {
    throw new Error(`Failed to fetch JWKS: ${response.status}`);
  }
  return response.json();
}

/**
 * Fetch a published prompt by ID
 */
async function getPublishedPrompt(id: string): Promise<PublishedPrompt> {
  const response = await fetch(`${BASE_URL}/api/public/prompts/${id}`);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error("Prompt not found or not valid");
    }
    throw new Error(`Failed to fetch prompt: ${response.status}`);
  }
  return response.json();
}

/**
 * Compute SHA-256 hash of content
 */
async function computeHash(content: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(content);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Extract Key ID from JWS header
 */
function extractKidFromJws(jws: string): string {
  const [headerB64] = jws.split(".");
  const header = JSON.parse(atob(headerB64.replace(/-/g, "+").replace(/_/g, "/")));
  return header.kid;
}

/**
 * Verify JWS signature (simplified - use a proper JWT library in production)
 */
async function verifyJws(jws: string, jwk: JwkKey): Promise<boolean> {
  // In production, use a proper JWT library like jose
  // This is a simplified example showing the verification flow

  const [headerB64, payloadB64, signatureB64] = jws.split(".");

  // Import the public key
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,
      alg: jwk.alg,
      ext: true,
    },
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["verify"]
  );

  // Decode signature
  const signature = Uint8Array.from(
    atob(signatureB64.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0)
  );

  // Verify
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signature, data);
}

/**
 * Verify a published prompt
 */
async function verifyPrompt(prompt: PublishedPrompt, jwks: Jwks): Promise<boolean> {
  // Step 1: Verify content hash
  const computedHash = await computeHash(prompt.content);
  if (computedHash !== prompt.hash) {
    console.error("Hash mismatch - content may have been tampered");
    return false;
  }

  // Step 2: Find the correct key
  const kid = extractKidFromJws(prompt.promptoriaSignature);
  const jwk = jwks.keys.find((k) => k.kid === kid);
  if (!jwk) {
    console.error(`Key not found: ${kid}`);
    return false;
  }

  // Step 3: Verify signature
  const isValidSignature = await verifyJws(prompt.promptoriaSignature, jwk);
  if (!isValidSignature) {
    console.error("Invalid signature");
    return false;
  }

  return true;
}

// Main example
async function main() {
  const PROMPT_ID = "550e8400-e29b-41d4-a716-446655440000";

  try {
    // Fetch JWKS (can be cached)
    console.log("Fetching public keys...");
    const jwks = await fetchJwks();
    console.log(`Found ${jwks.keys.length} public key(s)`);

    // Fetch prompt
    console.log(`Fetching prompt ${PROMPT_ID}...`);
    const prompt = await getPublishedPrompt(PROMPT_ID);
    console.log("Prompt content:", prompt.content.substring(0, 50) + "...");

    // Verify
    console.log("Verifying prompt integrity...");
    const isValid = await verifyPrompt(prompt, jwks);

    if (isValid) {
      console.log("Prompt verified successfully!");
      // Safe to use the prompt
      return prompt.content;
    } else {
      console.error("Prompt verification failed!");
      return null;
    }
  } catch (error) {
    console.error("Error:", error);
    return null;
  }
}

main();
