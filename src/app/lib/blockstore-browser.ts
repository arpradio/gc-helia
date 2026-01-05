import { IDBBlockstore } from 'blockstore-idb';
import { CID } from 'multiformats/cid';
import type { Blockstore } from 'interface-blockstore';

export interface BlockInfo {
  cid: string;
  size: number;
  timestamp?: number;
  name?: string;
  isPinned?: boolean;
}

export interface StorageStats {
  totalBlocks: number;
  totalSize: number;
  oldestBlock?: Date;
  newestBlock?: Date;
}

/**
 * Get all blocks from the blockstore
 * Can accept either a Helia blockstore instance or a stake address
 * @param blockstoreOrAddress - Blockstore instance or stake address
 * @param heliaInstance - Optional Helia instance to get pins from
 * @param pinsOnly - If true, only return pinned blocks (root CIDs)
 */
export async function getAllBlocks(
  blockstoreOrAddress: Blockstore | string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  heliaInstance?: any,
  pinsOnly: boolean = false
): Promise<BlockInfo[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let blockstore: any; // Use any to avoid interface-blockstore version conflicts
  let shouldClose = false;

  if (typeof blockstoreOrAddress === 'string') {
    // Legacy mode: open new connection (may have issues with concurrent access)
    const dbName = `helia-${blockstoreOrAddress.slice(0, 12)}-blocks`;
    console.log('Opening new blockstore connection:', dbName);
    blockstore = new IDBBlockstore(dbName);
    await blockstore.open();
    shouldClose = true;
  } else {
    // Preferred mode: use existing Helia blockstore
    console.log('Using existing Helia blockstore');
    blockstore = blockstoreOrAddress;
  }

  // Get pinned CIDs if filtering by pins only
  const pinnedCids = new Set<string>();
  if (pinsOnly && heliaInstance?.pins) {
    try {
      console.log('📌 === PIN LISTING START ===');
      console.log('Helia instance ID:', heliaInstance?.libp2p?.peerId?.toString() || 'unknown');
      console.log('Pins API available:', !!heliaInstance.pins);
      console.log('Pins.ls type:', typeof heliaInstance.pins.ls);

      let pinCount = 0;
      for await (const cid of heliaInstance.pins.ls()) {
        pinCount++;
        const cidString = cid.toString();
        pinnedCids.add(cidString);
        console.log(`📍 Pin ${pinCount}: ${cidString}`);
      }
      console.log(`📌 Total pins found: ${pinnedCids.size}`);

      // If no pins found, log warning
      if (pinnedCids.size === 0) {
        console.warn('⚠️ ========================================');
        console.warn('⚠️ NO PINNED CIDs FOUND!');
        console.warn('⚠️ ========================================');
        console.warn('This could mean:');
        console.warn('  1. No files have been uploaded yet');
        console.warn('  2. Pinning is not working correctly');
        console.warn('  3. Pins were cleared or not persisted');
        console.warn('  4. Datastore is not persisting pins');
        console.warn('========================================');
      }
      console.log('📌 === PIN LISTING END ===');
    } catch (err) {
      console.error('❌ Error getting pinned CIDs:', err);
    }
  }

  try {
    const blocks: BlockInfo[] = [];

    console.log('=== BLOCKSTORE SCAN START ===');
    console.log('Blockstore type:', blockstore.constructor?.name || 'Unknown');
    console.log('Blockstore object:', blockstore);

    // Check if blockstore has required methods
    console.log('Has getAll method:', typeof blockstore.getAll === 'function');
    console.log('Has has method:', typeof blockstore.has === 'function');
    console.log('Has get method:', typeof blockstore.get === 'function');

    // Iterate through all blocks
    let count = 0;
    let skippedUnpinned = 0;
    try {
      for await (const entry of blockstore.getAll()) {
        count++;
        const { cid } = entry;
        const cidString = cid.toString();

        // If filtering by pins only, skip non-pinned blocks
        if (pinsOnly) {
          if (pinnedCids.size === 0) {
            // If no pins found but we're in pins-only mode, show all blocks as a fallback
            console.log('⚠️ Pins-only mode but no pins found - showing all blocks as fallback');
          } else if (!pinnedCids.has(cidString)) {
            skippedUnpinned++;
            continue;
          }
        }

        // Modern blockstore uses 'bytes' getter instead of 'block' property
        const blockData = 'bytes' in entry ? await entry.bytes : ('block' in entry ? entry.block : null);

        console.log(`Block ${count}:`, cidString, 'size:', blockData?.length || 'undefined', 'pinned:', pinnedCids.has(cidString));

        // Skip entries with undefined blocks
        if (!blockData) {
          console.warn('Skipping block with undefined data:', cidString);
          continue;
        }

        // Try to get metadata for this CID
        let name: string | undefined;
        if (heliaInstance?.datastore) {
          try {
            const { Key } = await import('interface-datastore');
            const metadataKey = new Key(`/ipfs-metadata/${cidString}`);
            const metadataBytes = await heliaInstance.datastore.get(metadataKey);
            const metadataJson = new TextDecoder().decode(metadataBytes);
            const metadata = JSON.parse(metadataJson);
            name = metadata.name;
          } catch {
            // No metadata found, that's okay
          }
        }

        blocks.push({
          cid: cidString,
          size: blockData.length,
          timestamp: Date.now(),
          isPinned: pinnedCids.has(cidString),
          name
        });
      }
    } catch (iterError) {
      console.error('Error during blockstore iteration:', iterError);
      throw iterError;
    }

    console.log(`Found ${blocks.length} blocks in blockstore (scanned ${count} total entries, skipped ${skippedUnpinned} unpinned)`);
    console.log('=== BLOCKSTORE SCAN END ===');

    if (shouldClose && blockstore.close) {
      await blockstore.close();
    }

    return blocks;
  } catch (error) {
    console.error('Error reading blocks:', error);

    if (shouldClose && blockstore.close) {
      await blockstore.close();
    }

    return [];
  }
}

/**
 * Get storage statistics
 */
export async function getStorageStats(
  blockstoreOrAddress: Blockstore | string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  heliaInstance?: any,
  pinsOnly: boolean = false
): Promise<StorageStats> {
  const blocks = await getAllBlocks(blockstoreOrAddress, heliaInstance, pinsOnly);

  const totalBlocks = blocks.length;
  const totalSize = blocks.reduce((sum, block) => sum + block.size, 0);

  const timestamps = blocks
    .map(b => b.timestamp)
    .filter((t): t is number => t !== undefined)
    .sort((a, b) => a - b);

  return {
    totalBlocks,
    totalSize,
    oldestBlock: timestamps.length > 0 ? new Date(timestamps[0]) : undefined,
    newestBlock: timestamps.length > 0 ? new Date(timestamps[timestamps.length - 1]) : undefined
  };
}

/**
 * Get a specific block by CID
 */
export async function getBlock(stakeAddress: string, cidString: string): Promise<Uint8Array | null> {
  const dbName = `helia-${stakeAddress.slice(0, 12)}-blocks`;
  const blockstore = new IDBBlockstore(dbName);

  try {
    await blockstore.open();
    const cid = CID.parse(cidString);

    // blockstore.get() may return data directly or as a generator
    const blockResult = await blockstore.get(cid);

    // If it's a generator/async iterable, consume it
    let block: Uint8Array;
    if (Symbol.asyncIterator in Object(blockResult)) {
      const chunks: Uint8Array[] = [];
      for await (const chunk of blockResult as AsyncIterable<Uint8Array>) {
        chunks.push(chunk);
      }
      // Concatenate chunks
      const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      block = new Uint8Array(totalLength);
      let offset = 0;
      for (const chunk of chunks) {
        block.set(chunk, offset);
        offset += chunk.length;
      }
    } else {
      block = blockResult as Uint8Array;
    }

    await blockstore.close();
    return block;
  } catch (error) {
    console.error('Error getting block:', error);
    await blockstore.close();
    return null;
  }
}

/**
 * Delete a block by CID
 */
export async function deleteBlock(stakeAddress: string, cidString: string): Promise<boolean> {
  const dbName = `helia-${stakeAddress.slice(0, 12)}-blocks`;
  const blockstore = new IDBBlockstore(dbName);

  try {
    await blockstore.open();
    const cid = CID.parse(cidString);
    await blockstore.delete(cid);
    await blockstore.close();
    return true;
  } catch (error) {
    console.error('Error deleting block:', error);
    await blockstore.close();
    return false;
  }
}

/**
 * Check if a block exists
 */
export async function hasBlock(stakeAddress: string, cidString: string): Promise<boolean> {
  const dbName = `helia-${stakeAddress.slice(0, 12)}-blocks`;
  const blockstore = new IDBBlockstore(dbName);

  try {
    await blockstore.open();
    const cid = CID.parse(cidString);
    const exists = await blockstore.has(cid);
    await blockstore.close();
    return exists;
  } catch (error) {
    console.error('Error checking block:', error);
    await blockstore.close();
    return false;
  }
}

/**
 * Clear all blocks (dangerous operation!)
 */
export async function clearAllBlocks(stakeAddress: string): Promise<boolean> {
  const dbName = `helia-${stakeAddress.slice(0, 12)}-blocks`;
  const blockstore = new IDBBlockstore(dbName);

  try {
    await blockstore.open();

    // Delete all blocks
    const cids: CID[] = [];
    for await (const { cid } of blockstore.getAll()) {
      cids.push(cid);
    }

    for (const cid of cids) {
      await blockstore.delete(cid);
    }

    await blockstore.close();
    return true;
  } catch (error) {
    console.error('Error clearing blocks:', error);
    await blockstore.close();
    return false;
  }
}

/**
 * Format bytes to human readable string
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Search blocks by CID prefix
 */
export async function searchBlocks(
  blockstoreOrAddress: Blockstore | string,
  searchTerm: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  heliaInstance?: any,
  pinsOnly: boolean = false
): Promise<BlockInfo[]> {
  const allBlocks = await getAllBlocks(blockstoreOrAddress, heliaInstance, pinsOnly);

  if (!searchTerm) {
    return allBlocks;
  }

  const searchLower = searchTerm.toLowerCase();
  return allBlocks.filter(block =>
    block.cid.toLowerCase().includes(searchLower) ||
    block.name?.toLowerCase().includes(searchLower)
  );
}

/**
 * Get content type from block data
 */
export function detectContentType(data: Uint8Array): string {
  // Check common file signatures
  const signatures: { [key: string]: number[] } = {
    'image/png': [0x89, 0x50, 0x4E, 0x47],
    'image/jpeg': [0xFF, 0xD8, 0xFF],
    'image/gif': [0x47, 0x49, 0x46],
    'image/webp': [0x52, 0x49, 0x46, 0x46],
    'application/pdf': [0x25, 0x50, 0x44, 0x46],
    'video/mp4': [0x66, 0x74, 0x79, 0x70],
  };

  for (const [contentType, signature] of Object.entries(signatures)) {
    if (signature.every((byte, index) => data[index] === byte)) {
      return contentType;
    }
  }

  // Try to detect JSON
  try {
    const text = new TextDecoder().decode(data.slice(0, 100));
    if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
      return 'application/json';
    }
  } catch {
    // Not text
  }

  return 'application/octet-stream';
}
