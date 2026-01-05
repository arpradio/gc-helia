import { generateKeyPairFromSeed, generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import type { PeerId } from '@libp2p/interface';

const PEER_ID_STORAGE_KEY = 'helia_peer_id';
const SEED_NONCE = process.env.NEXT_PUBLIC_SEED_NONCE || process.env.SEED_NONCE || '';

interface StoredPeerId {
  address: string;
  peerId: string;
  privateKey: string;
  publicKey: string;
  timestamp: number;
}

/**
 * Generate a deterministic seed from stake address and SEED_NONCE using Web Crypto API
 */
async function generateDeterministicSeed(stakeAddress: string): Promise<Uint8Array> {
  if (!SEED_NONCE) {
    console.warn('SEED_NONCE not found in environment. Using empty string.');
  }

  const combined = `${stakeAddress}:${SEED_NONCE}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(combined);

  // Use Web Crypto API for browser compatibility
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(hashBuffer);
}

/**
 * Create or retrieve a persistent, deterministic peer ID for a given stake address
 * The peer ID is seeded with the user's stake address and SEED_NONCE from environment
 */
export async function getOrCreatePeerId(stakeAddress: string): Promise<PeerId> {
  // For server-side execution, always generate new peer ID
  if (typeof window === 'undefined') {
    const privateKey = await generateKeyPair('Ed25519');
    return peerIdFromPrivateKey(privateKey);
  }

  // Try to retrieve from localStorage first
  const stored = localStorage.getItem(PEER_ID_STORAGE_KEY);

  if (stored) {
    try {
      const data: StoredPeerId = JSON.parse(stored);

      // Check if the stored peer ID matches the current address
      if (data.address === stakeAddress && data.privateKey) {
        // Reconstruct the private key from stored data
        const { privateKeyFromProtobuf } = await import('@libp2p/crypto/keys');
        const privKeyBytes = Uint8Array.from(Buffer.from(data.privateKey, 'base64'));
        const privateKey = privateKeyFromProtobuf(privKeyBytes);

        // Create peer ID from the private key
        return peerIdFromPrivateKey(privateKey);
      }
    } catch (error) {
      console.error('Error loading stored peer ID:', error);
      // Continue to generate new peer ID
    }
  }

  // Generate a new deterministic peer ID
  // Note: The seed ensures the same stake address always generates the same peer ID
  const seed = await generateDeterministicSeed(stakeAddress);

  // Generate Ed25519 key pair from seed
  const privateKey = await generateKeyPairFromSeed('Ed25519', seed);

  // Create peer ID from the private key
  const peerId = peerIdFromPrivateKey(privateKey);

  // Store the peer ID for future use
  const { privateKeyToProtobuf, publicKeyToProtobuf } = await import('@libp2p/crypto/keys');
  const storedData: StoredPeerId = {
    address: stakeAddress,
    peerId: peerId.toString(),
    privateKey: Buffer.from(privateKeyToProtobuf(privateKey)).toString('base64'),
    publicKey: Buffer.from(publicKeyToProtobuf(privateKey.publicKey)).toString('base64'),
    timestamp: Date.now()
  };

  try {
    localStorage.setItem(PEER_ID_STORAGE_KEY, JSON.stringify(storedData));
  } catch (error) {
    console.error('Error storing peer ID:', error);
  }

  return peerId;
}

/**
 * Clear the stored peer ID (useful for logout or switching accounts)
 */
export function clearStoredPeerId(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(PEER_ID_STORAGE_KEY);
  }
}

/**
 * Get the currently stored peer ID info without creating a new one
 */
export function getStoredPeerIdInfo(): StoredPeerId | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const stored = localStorage.getItem(PEER_ID_STORAGE_KEY);
  if (!stored) {
    return null;
  }

  try {
    return JSON.parse(stored);
  } catch (error) {
    console.error('Error parsing stored peer ID:', error);
    return null;
  }
}
