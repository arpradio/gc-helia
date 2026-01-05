# Helia Persistent Peer ID Integration Guide

This guide explains how to use the persistent, session-based peer ID system with Helia and the wallet integration.

## Overview

The system provides:
- **Deterministic Peer IDs**: Generated from user's stake address + `SEED_NONCE`
- **Persistent Storage**: Uses IndexedDB for blockstore and datastore
- **Session-based**: Peer ID is tied to the connected wallet address
- **Multi-account Support**: Different wallets get different peer IDs and separate storage

## Setup

### 1. Environment Variables

Add to your `.env` file:
```bash
NEXT_PUBLIC_SEED_NONCE=your-secret-nonce-here
```

### 2. Using the Peer Manager

```tsx
import { usePeerManager } from '@/app/hooks/usePeerManager';
import { useWallet } from '@/app/providers/walletProvider';

function MyComponent() {
  const { isConnected, walletData } = useWallet();

  const config = {
    gateways: [
      {
        id: 'web3-storage',
        url: 'https://w3s.link',
        name: 'Web3.Storage',
        status: 'unknown' as const,
        isEnabled: true,
        isDefault: true
      }
    ],
    customPeers: [],
    bootstrapPeers: [],
    timeout: 30000,
    retries: 2,
    autoBootstrap: true,
    maxConnections: 50,
    enableMdns: false
  };

  // Pass the stake address to the peer manager
  const {
    fetchIPFS,
    isInitialized,
    peerId,
    error
  } = usePeerManager(
    config,
    isConnected ? walletData?.data.address : undefined
  );

  return (
    <div>
      <p>Peer ID: {peerId || 'Not initialized'}</p>
      <p>Status: {isInitialized ? 'Ready' : 'Initializing...'}</p>
      {error && <p>Error: {error}</p>}
    </div>
  );
}
```

### 3. Fetching IPFS Content

```tsx
const handleFetch = async () => {
  try {
    const response = await fetchIPFS('QmYourCidHere');
    const data = await response.arrayBuffer();
    console.log('Fetched:', data);
  } catch (err) {
    console.error('Fetch failed:', err);
  }
};
```

### 4. Updating Stake Address on Wallet Change

The hook automatically handles wallet changes through the `updateStakeAddress` method:

```tsx
const { updateStakeAddress } = usePeerManager(config, stakeAddress);

// When wallet changes
useEffect(() => {
  if (walletData?.data.address) {
    updateStakeAddress(walletData.data.address);
  }
}, [walletData?.data.address]);
```

## How It Works

### Deterministic Peer ID Generation

1. When a wallet connects, the stake address is available
2. The peer ID generator creates a deterministic hash: `SHA256(stakeAddress + SEED_NONCE)`
3. This hash is used to generate an Ed25519 keypair
4. The peer ID is derived from the public key
5. The peer ID is stored in localStorage for quick retrieval

### Persistent Storage

- **Blockstore**: `IDBBlockstore` - stores IPFS blocks in IndexedDB at `helia-{address}-blocks`
- **Datastore**: `IDBDatastore` - stores metadata in IndexedDB at `helia-{address}-data`
- Each wallet address gets its own isolated storage databases

### Session Management

- Peer ID is automatically cleared on wallet disconnect
- New wallet connections generate their own peer ID
- Switching wallets triggers re-initialization with new peer ID

## Benefits

1. **Consistency**: Same wallet always gets the same peer ID
2. **Persistence**: IPFS data survives page refreshes
3. **Isolation**: Different wallets have separate storage
4. **Verifiable**: Peer ID is cryptographically linked to wallet address
5. **Privacy**: No centralized registration required

## Storage Locations

- **Peer ID**: `localStorage['helia_peer_id']`
- **Blockstore**: IndexedDB database `helia-{first12chars}-blocks`
- **Datastore**: IndexedDB database `helia-{first12chars}-data`

## Cleanup

On wallet disconnect:
- Peer ID is removed from localStorage
- IndexedDB databases remain (for reconnection)
- To fully clear: Use browser DevTools > Application > Clear Storage

## Advanced: Direct Manager Access

```tsx
const { fetchManager } = usePeerManager(config, stakeAddress);

// Get the raw peer ID object
const peerIdObj = fetchManager?.getPeerId();

// Get peer ID as string
const peerIdString = fetchManager?.getPeerIdString();

// Add custom peers
await fetchManager?.addCustomPeer({
  multiaddr: '/ip4/1.2.3.4/tcp/4001/p2p/12D3KooWABC123...',
  name: 'My Custom Peer',
  isBootstrap: true,
  isCustom: true
});
```

## Troubleshooting

### Peer ID not generating
- Check that wallet is connected
- Verify `NEXT_PUBLIC_SEED_NONCE` is set in `.env`
- Check browser console for errors

### Storage not persisting
- Ensure browser allows IndexedDB
- Check storage quota in DevTools
- Verify wallet address is being passed to hook

### Different peer ID on reconnect
- This happens if localStorage was cleared
- The peer ID will regenerate but be the same value
- This is expected behavior - deterministic generation ensures consistency
