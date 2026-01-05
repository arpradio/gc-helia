# IPFS Upload Guide

Complete guide for uploading content to your local Helia IPFS node with proper CID encoding.

## Overview

The IPFS Upload system allows you to add content to your local Helia node where it is:
- ✅ Encoded with proper IPFS CIDs (Content Identifiers)
- ✅ Stored persistently in IndexedDB
- ✅ Chunked using UnixFS for efficient storage
- ✅ Pinnable for guaranteed persistence
- ✅ Retrievable via CID from your local node or network

## Features

### Upload Types

**1. File Upload**
- Upload single or multiple files
- Progress tracking
- Automatic chunking for large files
- Preserves original filenames

**2. Text Upload**
- Upload raw text content
- UTF-8 encoding
- Stored as UnixFS file

**3. JSON Upload**
- Upload structured JSON data
- Automatic validation
- Pretty-printed format

**4. Directory Upload**
- Upload entire directories
- Preserves folder structure
- Each file gets its own CID

### CID Encoding

All uploads use:
- **CID Version**: 1 (default)
- **Chunker**: Fixed (262144 bytes / 256KB chunks)
- **Raw Leaves**: Enabled (leaf nodes use raw format)
- **Hash Function**: SHA-256
- **Codec**: dag-pb or raw

## Usage

### Basic File Upload

```tsx
import { uploadFile } from '@/app/lib/ipfs-uploader';
import { usePeerManager } from '@/app/hooks/usePeerManager';

function MyComponent() {
  const { fetchManager } = usePeerManager(config, address);

  const handleUpload = async (file: File) => {
    const helia = fetchManager?.getHelia();
    if (!helia) return;

    const result = await uploadFile(helia, file, {
      onProgress: (progress) => {
        console.log(`${progress.percentage}% complete`);
      }
    });

    console.log('Uploaded:', result.cid);
  };

  return <input type="file" onChange={(e) => handleUpload(e.target.files[0])} />;
}
```

### Upload Text Content

```tsx
import { uploadText } from '@/app/lib/ipfs-uploader';

const result = await uploadText(helia, "Hello, IPFS!");
console.log('CID:', result.cid);
// CID: bafkreidivzimqfqtoqxkrpge6bjyhlvxqs3rhe73owtmdulaxr5do5in7u
```

### Upload JSON Data

```tsx
import { uploadJSON } from '@/app/lib/ipfs-uploader';

const data = {
  name: "My NFT",
  description: "A cool NFT",
  image: "ipfs://QmHash..."
};

const result = await uploadJSON(helia, data);
console.log('Metadata CID:', result.cid);
```

### Upload Directory

```tsx
import { uploadDirectory } from '@/app/lib/ipfs-uploader';

const files = Array.from(fileInput.files);
const results = await uploadDirectory(helia, files);

results.forEach(r => {
  console.log(`${r.path}: ${r.cid}`);
});
```

## Upload Options

```typescript
interface UploadOptions {
  onProgress?: (progress: UploadProgress) => void;
  chunker?: 'fixed' | 'rabin';  // Default: 'fixed'
  cidVersion?: 0 | 1;            // Default: 1
  rawLeaves?: boolean;            // Default: true
}
```

### Progress Tracking

```tsx
const result = await uploadFile(helia, file, {
  onProgress: (progress) => {
    console.log(`
      Loaded: ${progress.loaded} bytes
      Total: ${progress.total} bytes
      Progress: ${progress.percentage}%
    `);
  }
});
```

### Custom CID Version

```tsx
// Use CID v0 (legacy)
const result = await uploadFile(helia, file, {
  cidVersion: 0
});
// CID starts with "Qm..."

// Use CID v1 (recommended)
const result = await uploadFile(helia, file, {
  cidVersion: 1
});
// CID starts with "bafk..." or "bafy..."
```

### Chunking Strategy

```tsx
// Fixed-size chunking (default, faster)
const result = await uploadFile(helia, file, {
  chunker: 'fixed'
});

// Rabin chunking (content-defined, better deduplication)
const result = await uploadFile(helia, file, {
  chunker: 'rabin'
});
```

## Pinning Content

Pin content to ensure it stays in your local blockstore:

```tsx
import { pinContent, isPinned, unpinContent } from '@/app/lib/ipfs-uploader';

// Pin content
await pinContent(helia, 'bafk...');

// Check if pinned
const pinned = await isPinned(helia, 'bafk...');

// Unpin content
await unpinContent(helia, 'bafk...');

// List all pinned CIDs
const pinnedCids = await listPinned(helia);
```

## Retrieving Content

### Download File

```tsx
import { downloadFile } from '@/app/lib/ipfs-uploader';

const data = await downloadFile(helia, 'bafk...');

// Save to file
const blob = new Blob([data]);
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'file.bin';
a.click();
```

### Get File Stats

```tsx
import { getFileStats } from '@/app/lib/ipfs-uploader';

const stats = await getFileStats(helia, 'bafk...');
console.log({
  cid: stats.cid,
  size: stats.size,
  type: stats.type,  // 'file' or 'directory'
  blocks: stats.blocks
});
```

### List Directory

```tsx
import { listDirectory } from '@/app/lib/ipfs-uploader';

const entries = await listDirectory(helia, 'bafybei...');

entries.forEach(entry => {
  console.log(`
    Name: ${entry.name}
    CID: ${entry.cid}
    Size: ${entry.size} bytes
    Type: ${entry.type}
  `);
});
```

## Using the Upload Component

The `IPFSUploader` component provides a complete UI:

```tsx
import IPFSUploader from '@/components/IPFSUploader';

<IPFSUploader
  peerManagerConfig={config}
  stakeAddress={walletAddress}
  onUploadComplete={(results) => {
    results.forEach(r => {
      console.log(`Uploaded: ${r.path} -> ${r.cid}`);
    });
  }}
/>
```

## CID Format Explained

### CID Version 1 Structure

```
bafkreidivzimqfqtoqxkrpge6bjyhlvxqs3rhe73owtmdulaxr5do5in7u
│││││└─────────────────────────────────────┘
││││└─ Hash digest
│││└── Hash function (kreid = SHA-256)
││└─── Codec (k = raw, y = dag-pb)
│└──── Multibase (b = base32)
└───── CID version (baf = v1)
```

### Common CID Prefixes

- `bafk...` - CID v1, raw codec (single block)
- `bafy...` - CID v1, dag-pb codec (UnixFS)
- `Qm...` - CID v0, dag-pb codec (legacy)

## Storage Location

Uploads are stored in:
```
IndexedDB:
├── helia-{address}-blocks  ← Block data
└── helia-{address}-data    ← Metadata
```

## Examples

### Complete Upload Flow

```tsx
import { useState } from 'react';
import { uploadFile, pinContent } from '@/app/lib/ipfs-uploader';

function FileUploader({ helia }) {
  const [cid, setCid] = useState('');
  const [progress, setProgress] = useState(0);

  const handleUpload = async (file) => {
    // Upload file
    const result = await uploadFile(helia, file, {
      onProgress: (p) => setProgress(p.percentage)
    });

    setCid(result.cid);

    // Pin it to keep it
    await pinContent(helia, result.cid);

    console.log('Uploaded and pinned:', result.cid);
  };

  return (
    <div>
      <input type="file" onChange={(e) => handleUpload(e.target.files[0])} />
      {progress > 0 && <div>Progress: {progress}%</div>}
      {cid && <div>CID: {cid}</div>}
    </div>
  );
}
```

### Upload NFT Metadata

```tsx
async function uploadNFTMetadata(helia, imageFile) {
  // 1. Upload image
  const imageResult = await uploadFile(helia, imageFile);
  await pinContent(helia, imageResult.cid);

  // 2. Create metadata
  const metadata = {
    name: "My NFT",
    description: "A unique digital asset",
    image: `ipfs://${imageResult.cid}`,
    attributes: [
      { trait_type: "Rarity", value: "Common" }
    ]
  };

  // 3. Upload metadata
  const metadataResult = await uploadJSON(helia, metadata);
  await pinContent(helia, metadataResult.cid);

  return {
    imageCid: imageResult.cid,
    metadataCid: metadataResult.cid
  };
}
```

### Batch Upload

```tsx
async function batchUpload(helia, files) {
  const results = [];

  for (const file of files) {
    try {
      const result = await uploadFile(helia, file);
      await pinContent(helia, result.cid);
      results.push({ ...result, status: 'success' });
    } catch (error) {
      results.push({
        path: file.name,
        status: 'error',
        error: error.message
      });
    }
  }

  return results;
}
```

### Upload with Retry

```tsx
async function uploadWithRetry(helia, file, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await uploadFile(helia, file);
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      console.log(`Retry ${i + 1}/${maxRetries}`);
      await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
    }
  }
}
```

## Performance Considerations

### File Size Limits

| Size | Recommendation |
|------|----------------|
| < 1 MB | No special handling needed |
| 1-10 MB | Use progress tracking |
| 10-100 MB | Consider chunking options |
| > 100 MB | May hit browser limits |

### Chunking Impact

```typescript
// Fixed chunking (256KB chunks)
// + Faster upload
// + Predictable chunk sizes
// - Less deduplication

const result1 = await uploadFile(helia, file, {
  chunker: 'fixed'
});

// Rabin chunking (content-defined)
// + Better deduplication
// + More efficient for updates
// - Slower upload

const result2 = await uploadFile(helia, file, {
  chunker: 'rabin'
});
```

### Memory Management

```tsx
// For large files, use streaming
async function uploadLargeFile(helia, file) {
  const result = await uploadFile(helia, file, {
    onProgress: (p) => {
      // Clear memory periodically
      if (p.percentage % 25 === 0) {
        if (global.gc) global.gc();
      }
    }
  });

  return result;
}
```

## Error Handling

```tsx
async function safeUpload(helia, file) {
  try {
    const result = await uploadFile(helia, file);
    return { success: true, ...result };
  } catch (error) {
    if (error.message.includes('QuotaExceededError')) {
      return {
        success: false,
        error: 'Storage quota exceeded. Please free up space.'
      };
    }

    if (error.message.includes('NetworkError')) {
      return {
        success: false,
        error: 'Network error. Please check your connection.'
      };
    }

    return {
      success: false,
      error: error.message || 'Upload failed'
    };
  }
}
```

## Best Practices

### 1. Always Pin Important Content

```tsx
const result = await uploadFile(helia, file);
await pinContent(helia, result.cid);  // ✅ Pinned
```

### 2. Validate Before Upload

```tsx
function validateFile(file) {
  // Check size
  if (file.size > 100 * 1024 * 1024) {  // 100MB
    throw new Error('File too large');
  }

  // Check type
  const allowedTypes = ['image/png', 'image/jpeg', 'application/json'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('File type not allowed');
  }

  return true;
}
```

### 3. Show Progress for Large Files

```tsx
if (file.size > 1024 * 1024) {  // > 1MB
  await uploadFile(helia, file, {
    onProgress: (p) => setProgress(p.percentage)
  });
}
```

### 4. Handle Quota Errors

```tsx
try {
  await uploadFile(helia, file);
} catch (error) {
  if (error.name === 'QuotaExceededError') {
    // Prompt user to clear space
    alert('Storage full. Please delete some files.');
  }
}
```

## Troubleshooting

### Upload Fails Immediately
- Check that Helia is initialized
- Verify wallet is connected
- Check browser console for errors

### Progress Not Updating
- Ensure `onProgress` callback is provided
- Check that file size is > 0
- Verify browser supports progress events

### CID Different Each Time
- You're likely using random chunking
- Switch to `chunker: 'fixed'` for deterministic CIDs
- Or use `cidVersion: 0` for legacy format

### Content Not Persisting
- Make sure to pin the content: `await pinContent(helia, cid)`
- Check IndexedDB quota
- Verify browser allows IndexedDB

### Large Files Fail
- Break into smaller chunks
- Increase browser storage quota
- Use streaming approach

## API Reference

### Upload Functions

| Function | Parameters | Returns | Description |
|----------|-----------|---------|-------------|
| `uploadFile()` | `helia, file, options` | `UploadResult` | Upload a file |
| `uploadBytes()` | `helia, data, options` | `UploadResult` | Upload raw bytes |
| `uploadText()` | `helia, text, options` | `UploadResult` | Upload text |
| `uploadJSON()` | `helia, data, options` | `UploadResult` | Upload JSON |
| `uploadDirectory()` | `helia, files, options` | `UploadResult[]` | Upload directory |

### Retrieval Functions

| Function | Parameters | Returns | Description |
|----------|-----------|---------|-------------|
| `downloadFile()` | `helia, cid` | `Uint8Array` | Download file data |
| `getFileStats()` | `helia, cid` | `FileStats` | Get file metadata |
| `listDirectory()` | `helia, cid` | `DirectoryEntry[]` | List directory contents |

### Pin Functions

| Function | Parameters | Returns | Description |
|----------|-----------|---------|-------------|
| `pinContent()` | `helia, cid` | `void` | Pin content |
| `unpinContent()` | `helia, cid` | `void` | Unpin content |
| `isPinned()` | `helia, cid` | `boolean` | Check pin status |
| `listPinned()` | `helia` | `string[]` | List all pins |

## TypeScript Types

```typescript
interface UploadResult {
  cid: string;
  size: number;
  path?: string;
}

interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

interface UploadOptions {
  onProgress?: (progress: UploadProgress) => void;
  chunker?: 'fixed' | 'rabin';
  cidVersion?: 0 | 1;
  rawLeaves?: boolean;
}

interface FileStats {
  cid: string;
  size: number;
  type: 'file' | 'directory';
  blocks: number;
}

interface DirectoryEntry {
  name: string;
  cid: string;
  size: number;
  type: 'file' | 'directory';
}
```

## Conclusion

The IPFS upload system provides a complete solution for adding content to your local Helia node with proper CID encoding, persistence, and retrieval capabilities. All content is stored locally in IndexedDB and can be shared via the IPFS network using the generated CIDs.
