# Complete Usage Example

This document demonstrates how to use the persistent Helia peer ID system with the blockstore browser.

## Complete Integration Example

Here's a full example of a component that uses both the peer manager and blockstore browser:

```tsx
'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@/app/providers/walletProvider';
import { usePeerManager } from '@/app/hooks/usePeerManager';
import { useBlockstore } from '@/app/hooks/useBlockstore';
import { formatBytes } from '@/app/lib/blockstore-browser';

export default function IPFSManager() {
  const { isConnected, walletData } = useWallet();
  const [cidToFetch, setCidToFetch] = useState('');
  const [fetchStatus, setFetchStatus] = useState('');

  // Configure peer manager
  const peerManagerConfig = {
    gateways: [
      {
        id: 'web3-storage',
        url: 'https://w3s.link',
        name: 'Web3.Storage',
        status: 'unknown' as const,
        isEnabled: true,
        isDefault: true
      },
      {
        id: 'ipfs-io',
        url: 'https://ipfs.io',
        name: 'IPFS.io',
        status: 'unknown' as const,
        isEnabled: true,
        isDefault: false
      }
    ],
    customPeers: [],
    bootstrapPeers: [
      {
        id: 'bootstrap-1',
        multiaddr: '/dnsaddr/bootstrap.libp2p.io/p2p/QmNnooDu7bfjPFoTZYxMNLWUQJyrVwtbZg5gBMjTezGAJN',
        name: 'libp2p Bootstrap 1',
        status: 'unknown' as const,
        isBootstrap: true,
        isCustom: false
      }
    ],
    timeout: 30000,
    retries: 2,
    autoBootstrap: true,
    maxConnections: 50,
    enableMdns: false
  };

  // Initialize peer manager with wallet address
  const {
    peerId,
    fetchIPFS,
    isInitialized,
    error: peerError
  } = usePeerManager(
    peerManagerConfig,
    isConnected ? walletData?.data.address : undefined
  );

  // Initialize blockstore browser
  const {
    blocks,
    stats,
    loading: blockstoreLoading,
    hasBlock,
    refresh
  } = useBlockstore();

  // Fetch IPFS content and store it locally
  const handleFetchIPFS = async () => {
    if (!cidToFetch || !isInitialized) {
      setFetchStatus('Please wait for initialization or enter a CID');
      return;
    }

    try {
      setFetchStatus('Fetching...');

      // Check if already cached
      const isCached = await hasBlock(cidToFetch);
      if (isCached) {
        setFetchStatus('✅ Already cached locally!');
        return;
      }

      // Fetch from IPFS
      const response = await fetchIPFS(cidToFetch);
      const data = await response.arrayBuffer();

      setFetchStatus(`✅ Fetched ${formatBytes(data.byteLength)} - Now cached locally`);

      // Refresh blockstore to show new content
      await refresh();
    } catch (err) {
      setFetchStatus(`❌ Error: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      {/* Connection Status */}
      <div className="bg-gray-900/50 border border-gray-700 rounded-lg p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Connection Status</h2>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-gray-400">Wallet:</span>
            <span className="text-white font-mono">
              {isConnected ? walletData?.data.address.slice(0, 20) + '...' : 'Not connected'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-400">Peer ID:</span>
            <span className="text-blue-400 font-mono text-sm">
              {peerId || 'Not initialized'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-400">Helia Status:</span>
            <span className={isInitialized ? 'text-green-400' : 'text-yellow-400'}>
              {isInitialized ? '✅ Ready' : '⏳ Initializing...'}
            </span>
          </div>
        </div>
      </div>

      {/* Storage Statistics */}
      {stats && (
        <div className="bg-gray-900/50 border border-gray-700 rounded-lg p-6">
          <h2 className="text-2xl font-bold text-white mb-4">Local Storage</h2>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="text-gray-400 text-sm mb-1">Total Blocks</div>
              <div className="text-2xl font-bold text-white">{stats.totalBlocks}</div>
            </div>
            <div>
              <div className="text-gray-400 text-sm mb-1">Total Size</div>
              <div className="text-2xl font-bold text-white">
                {formatBytes(stats.totalSize)}
              </div>
            </div>
            <div>
              <div className="text-gray-400 text-sm mb-1">Avg Block Size</div>
              <div className="text-2xl font-bold text-white">
                {stats.totalBlocks > 0
                  ? formatBytes(Math.floor(stats.totalSize / stats.totalBlocks))
                  : '0 Bytes'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fetch IPFS Content */}
      <div className="bg-gray-900/50 border border-gray-700 rounded-lg p-6">
        <h2 className="text-2xl font-bold text-white mb-4">Fetch IPFS Content</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-gray-400 mb-2">CID</label>
            <input
              type="text"
              value={cidToFetch}
              onChange={(e) => setCidToFetch(e.target.value)}
              placeholder="QmYourCidHere..."
              className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white font-mono"
              disabled={!isInitialized}
            />
          </div>
          <button
            onClick={handleFetchIPFS}
            disabled={!isInitialized || !cidToFetch}
            className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded-lg font-semibold transition-colors"
          >
            {isInitialized ? 'Fetch & Cache' : 'Initializing...'}
          </button>
          {fetchStatus && (
            <div className="p-3 bg-gray-800 border border-gray-700 rounded-lg text-white">
              {fetchStatus}
            </div>
          )}
        </div>
      </div>

      {/* Recent Blocks */}
      {blocks.length > 0 && (
        <div className="bg-gray-900/50 border border-gray-700 rounded-lg p-6">
          <h2 className="text-2xl font-bold text-white mb-4">Recent Blocks</h2>
          <div className="space-y-2">
            {blocks.slice(0, 5).map((block) => (
              <div
                key={block.cid}
                className="flex items-center justify-between p-3 bg-gray-800 rounded-lg"
              >
                <code className="text-blue-400 font-mono text-sm truncate flex-1">
                  {block.cid}
                </code>
                <span className="text-gray-400 text-sm ml-4">
                  {formatBytes(block.size)}
                </span>
              </div>
            ))}
            {blocks.length > 5 && (
              <div className="text-center text-gray-500 text-sm">
                + {blocks.length - 5} more blocks
              </div>
            )}
          </div>
        </div>
      )}

      {/* Errors */}
      {peerError && (
        <div className="bg-red-900/20 border border-red-500 rounded-lg p-4 text-red-400">
          Error: {peerError}
        </div>
      )}
    </div>
  );
}
```

## Quick Start Checklist

### 1. Environment Setup
```bash
# Add to .env
NEXT_PUBLIC_SEED_NONCE=your-secret-nonce-here
```

### 2. Connect Wallet
```tsx
import { useWallet } from '@/app/providers/walletProvider';

const { connect, isConnected, walletData } = useWallet();

// Connect wallet
await connect();
```

### 3. Initialize Helia with Persistent Peer ID
```tsx
import { usePeerManager } from '@/app/hooks/usePeerManager';

const { peerId, fetchIPFS, isInitialized } = usePeerManager(
  config,
  walletData?.data.address
);
```

### 4. Fetch and Store IPFS Content
```tsx
// Fetch content - it will be automatically stored in IndexedDB
const response = await fetchIPFS('QmYourCID...');
const data = await response.arrayBuffer();
```

### 5. Browse Stored Content
```tsx
import { useBlockstore } from '@/app/hooks/useBlockstore';

const { blocks, stats } = useBlockstore();

// List all blocks
console.log(blocks);

// View statistics
console.log(`Total: ${stats.totalBlocks} blocks, ${formatBytes(stats.totalSize)}`);
```

## Common Use Cases

### Use Case 1: Cache-First IPFS Fetching

```tsx
async function fetchWithCache(cid: string) {
  const { hasBlock, getBlock } = useBlockstore();
  const { fetchIPFS } = usePeerManager(config, address);

  // Check cache first
  if (await hasBlock(cid)) {
    console.log('Cache hit!');
    return await getBlock(cid);
  }

  // Fetch from network
  console.log('Cache miss, fetching from network...');
  const response = await fetchIPFS(cid);
  return await response.arrayBuffer();
}
```

### Use Case 2: Preload Important Content

```tsx
async function preloadContent(cids: string[]) {
  const { fetchIPFS } = usePeerManager(config, address);
  const { hasBlock } = useBlockstore();

  for (const cid of cids) {
    if (!(await hasBlock(cid))) {
      console.log(`Preloading ${cid}...`);
      await fetchIPFS(cid);
    }
  }

  console.log('Preload complete!');
}

// Usage
await preloadContent([
  'QmContentID1...',
  'QmContentID2...',
  'QmContentID3...'
]);
```

### Use Case 3: Storage Management

```tsx
async function manageStorage() {
  const { stats, blocks, deleteBlock } = useBlockstore();

  // Check if running low on space
  const MAX_SIZE = 100 * 1024 * 1024; // 100MB
  if (stats.totalSize > MAX_SIZE) {
    console.warn('Storage limit exceeded!');

    // Delete oldest blocks (if we tracked timestamps)
    const sorted = blocks.sort((a, b) =>
      (a.timestamp || 0) - (b.timestamp || 0)
    );

    // Delete first 10 blocks
    for (let i = 0; i < 10 && i < sorted.length; i++) {
      await deleteBlock(sorted[i].cid);
    }
  }
}
```

### Use Case 4: Multi-Wallet Support

```tsx
function MultiWalletIPFS() {
  const { walletData } = useWallet();
  const [selectedAddress, setSelectedAddress] = useState<string>();

  // Switch between different wallet addresses
  const { peerId, blocks } = usePeerManager(
    config,
    selectedAddress || walletData?.data.address
  );

  return (
    <div>
      <select onChange={(e) => setSelectedAddress(e.target.value)}>
        <option value={walletData?.data.address}>Current Wallet</option>
        <option value="addr1...">Wallet 2</option>
        <option value="addr2...">Wallet 3</option>
      </select>

      <p>Peer ID: {peerId}</p>
      <p>Blocks: {blocks.length}</p>
    </div>
  );
}
```

## Testing Your Setup

### 1. Test Peer ID Persistence

```bash
# In browser console:
localStorage.getItem('helia_peer_id')
# Should return stored peer ID JSON
```

### 2. Test Block Storage

```bash
# In browser DevTools > Application > IndexedDB
# Look for databases named: helia-{address}-blocks and helia-{address}-data
```

### 3. Test Deterministic Peer ID

```tsx
// Connect wallet, note the peer ID
const peerId1 = /* note this */;

// Disconnect and reconnect
// The peer ID should be the same
const peerId2 = /* should match peerId1 */;
```

### 4. Test Content Persistence

```tsx
// Fetch some content
await fetchIPFS('QmTest...');

// Refresh the page
// The content should still be in the blockstore
```

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        User Layer                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ Components   │  │    Hooks     │  │    Pages     │      │
│  │              │  │              │  │              │      │
│  │ - Browser UI │  │ - usePeer... │  │ - /user      │      │
│  │ - Preview    │  │ - useBlock..│  │ - /ipfs      │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      Manager Layer                          │
│  ┌──────────────────────────────────────────────────┐       │
│  │        HeliaVerifiedFetchManager                 │       │
│  │  - Deterministic Peer ID (from stake address)   │       │
│  │  - Persistent Blockstore (IndexedDB)            │       │
│  │  - Persistent Datastore (IndexedDB)             │       │
│  │  - Trustless Gateways                           │       │
│  └──────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      Storage Layer                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ localStorage │  │  IndexedDB   │  │  IndexedDB   │      │
│  │              │  │              │  │              │      │
│  │ - Peer ID    │  │ - Blocks     │  │ - Metadata   │      │
│  │ - Keys       │  │ - CIDs       │  │ - Pins       │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

## Best Practices

1. **Always check `isInitialized`** before fetching IPFS content
2. **Handle errors gracefully** with try-catch blocks
3. **Monitor storage usage** to avoid quota exceeded errors
4. **Clear cache periodically** for unused content
5. **Use cache-first** approach for better performance
6. **Validate CIDs** before attempting to fetch
7. **Show loading states** during initialization and fetches
8. **Test with multiple wallets** to ensure isolation

## Performance Optimization

### Lazy Loading

```tsx
// Only load blockstore when needed
const BlockstorePanel = lazy(() => import('@/components/BlockstoreBrowser'));

<Suspense fallback={<div>Loading...</div>}>
  <BlockstorePanel />
</Suspense>
```

### Debounced Search

```tsx
import { useCallback } from 'react';
import debounce from 'lodash/debounce';

const debouncedSearch = useCallback(
  debounce((term: string) => {
    searchBlocks(term);
  }, 300),
  []
);
```

### Virtual Scrolling for Large Lists

For blockstores with thousands of blocks, consider using react-window or react-virtual for efficient rendering.

## Troubleshooting

### Issue: Peer ID changes on reconnect
- **Cause**: localStorage was cleared
- **Solution**: The deterministic generator will recreate the same peer ID

### Issue: Blocks not persisting
- **Cause**: Private browsing mode or disabled IndexedDB
- **Solution**: Use regular browsing mode, enable IndexedDB

### Issue: Different peer IDs for same wallet
- **Cause**: SEED_NONCE changed
- **Solution**: Keep SEED_NONCE consistent

### Issue: Storage quota exceeded
- **Cause**: Too many blocks stored
- **Solution**: Delete unused blocks or increase quota
