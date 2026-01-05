import { useState, useCallback, useEffect } from 'react';
import { useWallet } from '@/app/providers/walletProvider';
import {
  getAllBlocks,
  getStorageStats,
  getBlock,
  deleteBlock,
  clearAllBlocks,
  searchBlocks,
  hasBlock,
  type BlockInfo,
  type StorageStats
} from '@/app/lib/blockstore-browser';

export interface UseBlockstoreReturn {
  blocks: BlockInfo[];
  stats: StorageStats | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  searchBlocks: (term: string) => Promise<void>;
  getBlock: (cid: string) => Promise<Uint8Array | null>;
  deleteBlock: (cid: string) => Promise<boolean>;
  clearAll: () => Promise<boolean>;
  hasBlock: (cid: string) => Promise<boolean>;
}

export function useBlockstore(): UseBlockstoreReturn {
  const { isConnected, walletData } = useWallet();
  const [blocks, setBlocks] = useState<BlockInfo[]>([]);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stakeAddress = walletData?.data.address;

  const refresh = useCallback(async () => {
    if (!stakeAddress) {
      setBlocks([]);
      setStats(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [blocksData, statsData] = await Promise.all([
        getAllBlocks(stakeAddress),
        getStorageStats(stakeAddress)
      ]);

      setBlocks(blocksData);
      setStats(statsData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load blocks';
      setError(errorMessage);
      console.error('Error loading blocks:', err);
    } finally {
      setLoading(false);
    }
  }, [stakeAddress]);

  const search = useCallback(async (term: string) => {
    if (!stakeAddress) return;

    setLoading(true);
    setError(null);

    try {
      const blocksData = await searchBlocks(stakeAddress, term);
      setBlocks(blocksData);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to search blocks';
      setError(errorMessage);
      console.error('Error searching blocks:', err);
    } finally {
      setLoading(false);
    }
  }, [stakeAddress]);

  const getBlockData = useCallback(async (cid: string): Promise<Uint8Array | null> => {
    if (!stakeAddress) return null;

    try {
      return await getBlock(stakeAddress, cid);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get block';
      setError(errorMessage);
      console.error('Error getting block:', err);
      return null;
    }
  }, [stakeAddress]);

  const deleteBlockData = useCallback(async (cid: string): Promise<boolean> => {
    if (!stakeAddress) return false;

    setLoading(true);
    try {
      const success = await deleteBlock(stakeAddress, cid);
      if (success) {
        await refresh();
      }
      return success;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete block';
      setError(errorMessage);
      console.error('Error deleting block:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, refresh]);

  const clearAllData = useCallback(async (): Promise<boolean> => {
    if (!stakeAddress) return false;

    setLoading(true);
    try {
      const success = await clearAllBlocks(stakeAddress);
      if (success) {
        await refresh();
      }
      return success;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to clear blocks';
      setError(errorMessage);
      console.error('Error clearing blocks:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, refresh]);

  const checkBlock = useCallback(async (cid: string): Promise<boolean> => {
    if (!stakeAddress) return false;

    try {
      return await hasBlock(stakeAddress, cid);
    } catch (err) {
      console.error('Error checking block:', err);
      return false;
    }
  }, [stakeAddress]);

  useEffect(() => {
    if (isConnected && stakeAddress) {
      refresh();
    }
  }, [isConnected, stakeAddress, refresh]);

  return {
    blocks,
    stats,
    loading,
    error,
    refresh,
    searchBlocks: search,
    getBlock: getBlockData,
    deleteBlock: deleteBlockData,
    clearAll: clearAllData,
    hasBlock: checkBlock
  };
}
