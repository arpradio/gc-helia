# Blockstore Browser

A comprehensive UI for browsing, managing, and analyzing locally stored IPFS blocks in your browser's IndexedDB.

## Features

### 📊 Storage Statistics
- **Total Blocks**: View the number of blocks stored locally
- **Total Size**: See the total storage space used
- **Database Info**: Display which wallet's database you're viewing

### 🔍 Search & Browse
- **CID Search**: Search for specific blocks by CID
- **Block Listing**: View all stored blocks in a table format
- **Copy CID**: Quickly copy CIDs to clipboard

### 👁️ Content Preview
- **Image Preview**: View stored images directly in the browser
- **JSON Formatting**: Pretty-print JSON data
- **Text Display**: View text-based content
- **Content Type Detection**: Automatically detect file types

### 💾 Block Management
- **Download**: Download individual blocks as files
- **Delete**: Remove specific blocks from storage
- **Clear All**: Remove all blocks (with confirmation)
- **Refresh**: Reload the block list

## Usage

### Accessing the Browser

Navigate to `/user` after connecting your wallet. The blockstore browser will display all blocks stored for your connected wallet address.

### Using the Component Directly

```tsx
import BlockstoreBrowser from '@/components/BlockstoreBrowser';

function MyPage() {
  return (
    <div>
      <h1>My IPFS Storage</h1>
      <BlockstoreBrowser />
    </div>
  );
}
```

### Using the Hook

For programmatic access to the blockstore:

```tsx
import { useBlockstore } from '@/app/hooks/useBlockstore';

function MyComponent() {
  const {
    blocks,
    stats,
    loading,
    error,
    refresh,
    searchBlocks,
    getBlock,
    deleteBlock,
    clearAll,
    hasBlock
  } = useBlockstore();

  // Check if a block exists
  const checkBlock = async () => {
    const exists = await hasBlock('QmYourCID...');
    console.log('Block exists:', exists);
  };

  // Get block data
  const fetchBlock = async () => {
    const data = await getBlock('QmYourCID...');
    console.log('Block data:', data);
  };

  // Delete a block
  const removeBlock = async () => {
    const success = await deleteBlock('QmYourCID...');
    console.log('Deleted:', success);
  };

  // Search for blocks
  const search = async () => {
    await searchBlocks('Qm...');
  };

  return (
    <div>
      <p>Total Blocks: {stats?.totalBlocks}</p>
      <p>Total Size: {stats?.totalSize} bytes</p>
      <button onClick={refresh}>Refresh</button>
    </div>
  );
}
```

## API Reference

### Utility Functions

Located in `src/app/lib/blockstore-browser.ts`:

#### `getAllBlocks(stakeAddress: string): Promise<BlockInfo[]>`
Get all blocks from the blockstore for a given wallet address.

#### `getStorageStats(stakeAddress: string): Promise<StorageStats>`
Get storage statistics including total blocks, size, and timestamps.

#### `getBlock(stakeAddress: string, cidString: string): Promise<Uint8Array | null>`
Retrieve the data for a specific block by CID.

#### `deleteBlock(stakeAddress: string, cidString: string): Promise<boolean>`
Delete a specific block from the blockstore.

#### `clearAllBlocks(stakeAddress: string): Promise<boolean>`
Delete all blocks from the blockstore (dangerous operation).

#### `searchBlocks(stakeAddress: string, searchTerm: string): Promise<BlockInfo[]>`
Search for blocks by CID prefix.

#### `hasBlock(stakeAddress: string, cidString: string): Promise<boolean>`
Check if a block exists in the blockstore.

#### `formatBytes(bytes: number, decimals?: number): string`
Convert byte count to human-readable format (e.g., "1.5 MB").

#### `detectContentType(data: Uint8Array): string`
Detect the content type of block data based on file signatures.

### Types

```typescript
interface BlockInfo {
  cid: string;
  size: number;
  timestamp?: number;
}

interface StorageStats {
  totalBlocks: number;
  totalSize: number;
  oldestBlock?: Date;
  newestBlock?: Date;
}
```

## Storage Structure

The blockstore uses IndexedDB databases named:
- `helia-{first12chars}-blocks` - Stores IPFS blocks
- `helia-{first12chars}-data` - Stores metadata

Each wallet address gets its own isolated databases.

## Content Type Detection

The browser can detect and preview various content types:

- **Images**: PNG, JPEG, GIF, WebP
- **Documents**: PDF
- **Data**: JSON
- **Video**: MP4
- **Generic**: Binary data (octet-stream)

## Security Considerations

1. **Wallet-Specific Storage**: Each wallet address has isolated storage
2. **Client-Side Only**: All data stays in your browser
3. **No Server Upload**: Blocks are never sent to any server
4. **Confirmation Required**: Destructive operations require user confirmation

## Performance Tips

1. **Large Blockstores**: If you have many blocks (>1000), search functionality helps find specific CIDs
2. **Storage Limits**: Browser IndexedDB has storage limits (usually 50% of available disk space)
3. **Cleanup**: Regularly delete unused blocks to free up space

## Examples

### Check if Content is Cached

```tsx
import { useBlockstore } from '@/app/hooks/useBlockstore';

function ContentChecker({ cid }: { cid: string }) {
  const { hasBlock } = useBlockstore();
  const [isCached, setIsCached] = useState(false);

  useEffect(() => {
    hasBlock(cid).then(setIsCached);
  }, [cid, hasBlock]);

  return (
    <div>
      {isCached ? '✅ Cached locally' : '❌ Not cached'}
    </div>
  );
}
```

### Download All Blocks

```tsx
import { useBlockstore } from '@/app/hooks/useBlockstore';

function BulkDownloader() {
  const { blocks, getBlock } = useBlockstore();

  const downloadAll = async () => {
    for (const block of blocks) {
      const data = await getBlock(block.cid);
      if (data) {
        const blob = new Blob([data]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${block.cid}.bin`;
        a.click();
        URL.revokeObjectURL(url);
      }
    }
  };

  return (
    <button onClick={downloadAll}>
      Download All ({blocks.length} blocks)
    </button>
  );
}
```

### Storage Usage Monitor

```tsx
import { useBlockstore } from '@/app/hooks/useBlockstore';
import { formatBytes } from '@/app/lib/blockstore-browser';

function StorageMonitor() {
  const { stats } = useBlockstore();

  if (!stats) return <div>Loading...</div>;

  const usagePercent = (stats.totalSize / (50 * 1024 * 1024)) * 100; // Assume 50MB limit

  return (
    <div>
      <h3>Storage Usage</h3>
      <p>{formatBytes(stats.totalSize)} / 50 MB</p>
      <div className="progress-bar">
        <div style={{ width: `${usagePercent}%` }} />
      </div>
      {usagePercent > 80 && (
        <p className="warning">Storage is running low!</p>
      )}
    </div>
  );
}
```

## Troubleshooting

### Blocks Not Showing
- Ensure wallet is connected
- Check that you're viewing the correct wallet's storage
- Try refreshing the page

### Can't Delete Blocks
- Verify you have the correct CID
- Check browser console for errors
- Ensure IndexedDB is enabled in your browser

### Preview Not Working
- Some content types may not be supported
- Large files might not preview well
- Check browser console for decoding errors

### Storage Quota Exceeded
- Delete unused blocks
- Clear all blocks if needed
- Check browser storage settings

## Future Enhancements

Potential improvements for the blockstore browser:

- 🔄 **Auto-sync**: Automatically sync blocks across devices
- 🏷️ **Tagging**: Add custom tags/labels to blocks
- 📊 **Analytics**: Track access patterns and popular content
- 🗜️ **Compression**: Compress blocks to save space
- 🔐 **Encryption**: Encrypt blocks at rest
- 📤 **Export/Import**: Backup and restore entire blockstore
- 🔍 **Advanced Search**: Filter by size, date, content type
- 📈 **Visualization**: Graph of storage usage over time
