import type { Helia } from 'helia';
import { unixfs, type UnixFS } from '@helia/unixfs';
import type { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';
import { fixedSize } from 'ipfs-unixfs-importer/chunker';
import { balanced } from 'ipfs-unixfs-importer/layout';

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

export interface UploadResult {
  cid: string;
  size: number;
  path?: string;
}

export interface UploadOptions {
  onProgress?: (progress: UploadProgress) => void;
  cidVersion?: 0 | 1;
  rawLeaves?: boolean;
}

/**
 * Upload a file to the Helia node
 */
export async function uploadFile(
  helia: Helia,
  file: File,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const fs = unixfs(helia);

  // Read file as array buffer
  const arrayBuffer = await file.arrayBuffer();
  const uint8Array = new Uint8Array(arrayBuffer);

  // Track progress if callback provided
  let loaded = 0;
  const total = uint8Array.length;

  const progressCallback = options.onProgress
    ? () => {
        loaded = Math.min(loaded + 262144, total); // Increment by chunk size (256KB)
        options.onProgress?.({
          loaded,
          total,
          percentage: (loaded / total) * 100
        });
      }
    : undefined;

  try {
    const cidVersion = options.cidVersion ?? 1;

    // Use addBytes to match Kubo's default behavior (no directory wrapping)
    // For CIDv0: rawLeaves=false, sha-256, 262144 byte chunks (Kubo defaults)
    // For CIDv1: rawLeaves=true, sha-256, 262144 byte chunks (Kubo defaults)
    const cid = await fs.addBytes(uint8Array, {
      cidVersion,
      rawLeaves: options.rawLeaves ?? (cidVersion === 1),
      hasher: sha256,
      chunker: fixedSize({ chunkSize: 262144 }),
      layout: balanced(), // Use balanced layout (default in Kubo)
      onProgress: progressCallback
        ? (evt) => {
            if (evt.type === 'unixfs:importer:progress:file') {
              progressCallback();
            }
          }
        : undefined
    });

    // Automatically pin the uploaded content for persistence
    console.log(`🔖 Adding pin for ${file.name}...`);
    await helia.pins.add(cid);
    console.log(`✅ Pin added for: ${file.name} with CID: ${cid.toString()}`);

    // Immediately verify the pin was added
    let pinVerified = false;
    for await (const pinnedCid of helia.pins.ls()) {
      if (pinnedCid.toString() === cid.toString()) {
        pinVerified = true;
        console.log(`✅ Pin verified immediately for: ${file.name}`);
        break;
      }
    }
    if (!pinVerified) {
      console.error(`❌ Pin NOT found immediately after adding for: ${file.name}`);
    }

    // Store filename metadata in datastore
    try {
      const { Key } = await import('interface-datastore');
      const metadataKey = new Key(`/ipfs-metadata/${cid.toString()}`);
      const metadata = {
        name: file.name,
        size: total,
        uploadedAt: Date.now(),
        type: 'file'
      };
      await helia.datastore.put(metadataKey, new TextEncoder().encode(JSON.stringify(metadata)));
      console.log('Stored metadata for:', file.name);
    } catch (metaErr) {
      console.warn('Failed to store metadata:', metaErr);
    }

    // Verify block is in blockstore and log blockstore info
    const hasBlock = await helia.blockstore.has(cid);
    const blockData = await helia.blockstore.get(cid);

    console.log('=== UPLOAD DEBUG ===');
    console.log(`CID: ${cid.toString()}`);
    console.log(`File: ${file.name}`);
    console.log(`Block in blockstore: ${hasBlock}`);
    console.log(`Block size: ${blockData.length} bytes`);
    console.log(`Blockstore type:`, helia.blockstore.constructor.name);

    // Test if we can iterate blocks
    let blockCount = 0;
    try {
      for await (const entry of helia.blockstore.getAll()) {
        blockCount++;
        if (blockCount <= 5) {
          console.log(`  Block ${blockCount}: ${entry.cid.toString()}`);
        }
      }
      console.log(`Total blocks in store: ${blockCount}`);
    } catch (err) {
      console.error('Error iterating blockstore:', err);
    }
    console.log('===================');

    // Ensure progress reaches 100%
    if (options.onProgress) {
      options.onProgress({
        loaded: total,
        total,
        percentage: 100
      });
    }

    return {
      cid: cid.toString(),
      size: total,
      path: file.name
    };
  } catch (error) {
    console.error('Error uploading file:', error);
    throw error;
  }
}

/**
 * Upload raw bytes to the Helia node
 */
export async function uploadBytes(
  helia: Helia,
  data: Uint8Array,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const fs = unixfs(helia);

  try {
    const cidVersion = options.cidVersion ?? 1;

    // Use addBytes to match Kubo's default behavior
    // Explicit parameters to match Kubo exactly
    const cid = await fs.addBytes(data, {
      cidVersion,
      rawLeaves: options.rawLeaves ?? (cidVersion === 1),
      hasher: sha256,
      chunker: fixedSize({ chunkSize: 262144 }),
      layout: balanced()
    });

    // Automatically pin the uploaded content for persistence
    await helia.pins.add(cid);

    // Store metadata for bytes upload (generic name)
    try {
      const { Key } = await import('interface-datastore');
      const metadataKey = new Key(`/ipfs-metadata/${cid.toString()}`);
      const metadata = {
        name: `data-${Date.now()}`,
        size: data.length,
        uploadedAt: Date.now(),
        type: 'bytes'
      };
      await helia.datastore.put(metadataKey, new TextEncoder().encode(JSON.stringify(metadata)));
    } catch (metaErr) {
      console.warn('Failed to store metadata:', metaErr);
    }

    return {
      cid: cid.toString(),
      size: data.length
    };
  } catch (error) {
    console.error('Error uploading bytes:', error);
    throw error;
  }
}

/**
 * Upload text content to the Helia node
 */
export async function uploadText(
  helia: Helia,
  text: string,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);

  const result = await uploadBytes(helia, data, options);

  // Update metadata with better name for text
  try {
    const { Key } = await import('interface-datastore');
    const metadataKey = new Key(`/ipfs-metadata/${result.cid}`);
    const metadata = {
      name: `text-${Date.now()}.txt`,
      size: result.size,
      uploadedAt: Date.now(),
      type: 'text'
    };
    await helia.datastore.put(metadataKey, new TextEncoder().encode(JSON.stringify(metadata)));
  } catch (metaErr) {
    console.warn('Failed to update text metadata:', metaErr);
  }

  return result;
}

/**
 * Upload JSON data to the Helia node
 */
export async function uploadJSON(
  helia: Helia,
  data: unknown,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const json = JSON.stringify(data, null, 2);
  const result = await uploadText(helia, json, options);

  // Update metadata with JSON-specific name
  try {
    const { Key } = await import('interface-datastore');
    const metadataKey = new Key(`/ipfs-metadata/${result.cid}`);
    const metadata = {
      name: `data-${Date.now()}.json`,
      size: result.size,
      uploadedAt: Date.now(),
      type: 'json'
    };
    await helia.datastore.put(metadataKey, new TextEncoder().encode(JSON.stringify(metadata)));
  } catch (metaErr) {
    console.warn('Failed to update JSON metadata:', metaErr);
  }

  return result;
}

/**
 * Upload multiple files as a directory
 */
export async function uploadDirectory(
  helia: Helia,
  files: File[],
  options: UploadOptions = {}
): Promise<UploadResult[]> {
  const fs = unixfs(helia);
  const results: UploadResult[] = [];
  const cidVersion = options.cidVersion ?? 1;

  for (const file of files) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);

      // Use addBytes to match Kubo's default behavior for individual files
      // Explicit parameters to match Kubo exactly
      const cid = await fs.addBytes(uint8Array, {
        cidVersion,
        rawLeaves: options.rawLeaves ?? (cidVersion === 1),
        hasher: sha256,
        chunker: fixedSize({ chunkSize: 262144 }),
        layout: balanced()
      });

      // Automatically pin the uploaded content for persistence
      console.log(`🔖 Adding pin for ${file.name}...`);
      await helia.pins.add(cid);
      console.log(`✅ Pin added for: ${file.name} with CID: ${cid.toString()}`);

      // Immediately verify the pin was added
      let pinVerified = false;
      for await (const pinnedCid of helia.pins.ls()) {
        if (pinnedCid.toString() === cid.toString()) {
          pinVerified = true;
          console.log(`✅ Pin verified immediately for: ${file.name}`);
          break;
        }
      }
      if (!pinVerified) {
        console.error(`❌ Pin NOT found immediately after adding for: ${file.name}`);
      }

      // Store filename metadata in datastore
      try {
        const { Key } = await import('interface-datastore');
        const metadataKey = new Key(`/ipfs-metadata/${cid.toString()}`);
        const metadata = {
          name: file.name,
          size: uint8Array.length,
          uploadedAt: Date.now(),
          type: 'file'
        };
        await helia.datastore.put(metadataKey, new TextEncoder().encode(JSON.stringify(metadata)));
        console.log('Stored metadata for:', file.name);
      } catch (metaErr) {
        console.warn('Failed to store metadata for directory file:', metaErr);
      }

      results.push({
        cid: cid.toString(),
        size: uint8Array.length,
        path: file.name
      });
    } catch (error) {
      console.error(`Error uploading file ${file.name}:`, error);
      throw error;
    }
  }

  return results;
}

/**
 * Retrieve file from Helia node
 */
export async function downloadFile(
  helia: Helia,
  cidString: string
): Promise<Uint8Array> {
  const fs = unixfs(helia);
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  const chunks: Uint8Array[] = [];

  for await (const chunk of fs.cat(cid)) {
    chunks.push(chunk);
  }

  // Combine chunks
  const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }

  return result;
}

/**
 * Get file stats from Helia node
 */
export async function getFileStats(
  helia: Helia,
  cidString: string
): Promise<{
  cid: string;
  size: number;
  type: 'file' | 'directory';
  blocks: number;
}> {
  const fs = unixfs(helia);
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  try {
    const stats = await fs.stat(cid);

    return {
      cid: cidString,
      size: Number(stats.fileSize),
      type: stats.type,
      blocks: stats.blocks
    };
  } catch (error) {
    console.error('Error getting file stats:', error);
    throw error;
  }
}

/**
 * List directory contents
 */
export async function listDirectory(
  helia: Helia,
  cidString: string
): Promise<Array<{
  name: string;
  cid: string;
  size: number;
  type: 'file' | 'directory';
}>> {
  const fs = unixfs(helia);
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  const entries: Array<{
    name: string;
    cid: string;
    size: number;
    type: 'file' | 'directory';
  }> = [];

  try {
    for await (const entry of fs.ls(cid)) {
      entries.push({
        name: entry.name,
        cid: entry.cid.toString(),
        size: Number(entry.size),
        type: entry.type
      });
    }

    return entries;
  } catch (error) {
    console.error('Error listing directory:', error);
    throw error;
  }
}

/**
 * Pin content to ensure it stays in the local blockstore
 */
export async function pinContent(
  helia: Helia,
  cidString: string
): Promise<void> {
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  try {
    await helia.pins.add(cid);
  } catch (error) {
    console.error('Error pinning content:', error);
    throw error;
  }
}

/**
 * Unpin content
 */
export async function unpinContent(
  helia: Helia,
  cidString: string
): Promise<void> {
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  try {
    await helia.pins.rm(cid);
  } catch (error) {
    console.error('Error unpinning content:', error);
    throw error;
  }
}

/**
 * Check if content is pinned
 */
export async function isPinned(
  helia: Helia,
  cidString: string
): Promise<boolean> {
  const { CID } = await import('multiformats/cid');
  const cid = CID.parse(cidString);

  try {
    for await (const pinnedCid of helia.pins.ls()) {
      if (pinnedCid.equals(cid)) {
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error('Error checking pin status:', error);
    return false;
  }
}

/**
 * List all pinned content
 */
export async function listPinned(
  helia: Helia
): Promise<string[]> {
  const pinned: string[] = [];

  try {
    for await (const cid of helia.pins.ls()) {
      pinned.push(cid.toString());
    }
    return pinned;
  } catch (error) {
    console.error('Error listing pinned content:', error);
    return [];
  }
}
