"use client";

import { useState, useEffect, useCallback } from 'react';
import { useWallet } from '@/app/providers/walletProvider';
import type { Helia } from 'helia';
import {
  getAllBlocks,
  getStorageStats,
  getBlock,
  searchBlocks,
  formatBytes,
  detectContentType,
  type BlockInfo,
  type StorageStats
} from '@/app/lib/blockstore-browser';
import {
  Database,
  Trash2,
  Search,
  RefreshCw,
  Eye,
  Copy,
  Download,
  AlertCircle,
  HardDrive,
  Package,
  Calendar,
  X,
  FileText
} from 'lucide-react';

interface BlockstoreBrowserProps {
  helia: Helia | null;
  isInitialized: boolean;
  stakeAddress?: string;
  refreshTrigger?: number;
}

export default function BlockstoreBrowser({
  helia,
  isInitialized,
  stakeAddress,
  refreshTrigger
}: BlockstoreBrowserProps) {
  const { isConnected } = useWallet();

  const [blocks, setBlocks] = useState<BlockInfo[]>([]);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBlock, setSelectedBlock] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<{
    cid: string;
    data: Uint8Array;
    contentType: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBlocks = useCallback(async () => {
    if (!stakeAddress || !isInitialized || !helia) {
      console.warn('loadBlocks called but missing requirements:', {
        stakeAddress: !!stakeAddress,
        isInitialized,
        helia: !!helia
      });
      return;
    }

    setLoading(true);
    setError(null);

    try {
      console.log('Loading blocks from Helia blockstore...');
      console.log('Helia instance:', helia);
      console.log('Blockstore:', helia.blockstore);

      // Show only pinned blocks (root CIDs of uploaded files)
      const pinsOnly = true;

      const [blocksData, statsData] = await Promise.all([
        searchTerm
          ? searchBlocks(helia.blockstore, searchTerm, helia, pinsOnly)
          : getAllBlocks(helia.blockstore, helia, pinsOnly), // Use Helia's blockstore directly
        getStorageStats(helia.blockstore, helia, pinsOnly)
      ]);

      console.log('Loaded blocks:', blocksData.length);
      setBlocks(blocksData);
      setStats(statsData);
    } catch (err) {
      console.error('Error loading blocks:', err);
      setError(err instanceof Error ? err.message : 'Failed to load blocks');
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, isInitialized, helia, searchTerm]);

  useEffect(() => {
    if (isConnected && stakeAddress) {
      loadBlocks();
    }
  }, [isConnected, stakeAddress, loadBlocks]);

  // Reload blocks when refreshTrigger changes (after uploads)
  useEffect(() => {
    console.log('refreshTrigger changed:', refreshTrigger);
    if (refreshTrigger && refreshTrigger > 0 && isConnected && stakeAddress) {
      console.log('=== REFRESH TRIGGER ACTIVATED ===');
      console.log('Trigger value:', refreshTrigger);
      console.log('Connected:', isConnected);
      console.log('Stake Address:', stakeAddress);
      console.log('Reloading blocks...');
      loadBlocks();
    }
  }, [refreshTrigger, isConnected, stakeAddress, loadBlocks]);

  const handleSearch = useCallback((term: string) => {
    setSearchTerm(term);
  }, []);

  const handlePreview = useCallback(async (cid: string) => {
    if (!stakeAddress || !isInitialized || !helia) return;

    setLoading(true);
    try {
      // Use Helia's blockstore directly
      const { CID } = await import('multiformats/cid');
      const cidObj = CID.parse(cid);
      const data = await helia.blockstore.get(cidObj);

      if (data) {
        const contentType = detectContentType(data);
        setPreviewData({ cid, data, contentType });
      }
    } catch (err) {
      console.error('Error previewing block:', err);
      setError('Failed to preview block');
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, isInitialized, helia]);

  const handleDelete = useCallback(async (cid: string) => {
    if (!stakeAddress || !isInitialized || !helia) return;

    if (!confirm(`Are you sure you want to delete this block?\n\nCID: ${cid}`)) {
      return;
    }

    setLoading(true);
    try {
      // Use Helia's blockstore directly
      const { CID } = await import('multiformats/cid');
      const cidObj = CID.parse(cid);
      await helia.blockstore.delete(cidObj);

      await loadBlocks();
      setSelectedBlock(null);
    } catch (err) {
      console.error('Error deleting block:', err);
      setError('Failed to delete block');
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, isInitialized, helia, loadBlocks]);

  const handleClearAll = useCallback(async () => {
    if (!stakeAddress || !isInitialized || !helia) return;

    if (!confirm(
      '⚠️ WARNING: This will delete ALL blocks from your local storage!\n\n' +
      'This action cannot be undone. Are you sure?'
    )) {
      return;
    }

    setLoading(true);
    try {
      // Get all CIDs from Helia's blockstore
      const cids = [];
      for await (const { cid } of helia.blockstore.getAll()) {
        cids.push(cid);
      }

      // Delete each block
      for (const cid of cids) {
        await helia.blockstore.delete(cid);
      }

      await loadBlocks();
      setSelectedBlock(null);
    } catch (err) {
      console.error('Error clearing blocks:', err);
      setError('Failed to clear blocks');
    } finally {
      setLoading(false);
    }
  }, [stakeAddress, isInitialized, helia, loadBlocks]);

  const handleCopy = useCallback((text: string) => {
    navigator.clipboard.writeText(text);
  }, []);

  const handleDownload = useCallback(async (cid: string) => {
    if (!stakeAddress) return;

    try {
      const data = await getBlock(stakeAddress, cid);
      if (data) {
        const blob = new Blob([new Uint8Array(data)]);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${cid}.bin`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error downloading block:', err);
      setError('Failed to download block');
    }
  }, [stakeAddress]);

  const closePreview = useCallback(() => {
    setPreviewData(null);
  }, []);

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-gray-900/50 rounded-lg border border-gray-700">
        <Database className="w-12 h-12 text-gray-600 mb-4" />
        <p className="text-gray-400 text-center">
          Please connect your wallet to browse the blockstore
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">


      {/* Header with Stats */}
      <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Database className="w-6 h-6 text-blue-400" />
            <h2 className="text-xl font-bold text-white">Blockstore Browser</h2>
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadBlocks}
              disabled={loading}
              className="px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded-lg flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleClearAll}
              disabled={loading || blocks.length === 0}
              className="px-3 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-700 text-white rounded-lg flex items-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Clear All
            </button>
          </div>
        </div>

        {/* Statistics */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
              <div className="flex items-center gap-2 mb-2">
                <Package className="w-4 h-4 text-blue-400" />
                <span className="text-gray-400 text-sm">Total Blocks</span>
              </div>
              <p className="text-2xl font-bold text-white">{stats.totalBlocks}</p>
            </div>
            <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
              <div className="flex items-center gap-2 mb-2">
                <HardDrive className="w-4 h-4 text-green-400" />
                <span className="text-gray-400 text-sm">Total Size</span>
              </div>
              <p className="text-2xl font-bold text-white">{formatBytes(stats.totalSize)}</p>
            </div>
            <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-4 h-4 text-purple-400" />
                <span className="text-gray-400 text-sm">Database</span>
              </div>
              <p className="text-sm font-mono text-white truncate">
                {stakeAddress?.slice(0, 12)}...
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="text"
            placeholder="Search by CID..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-900/20 border border-red-500 rounded-lg p-4 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-red-400" />
          <p className="text-red-400">{error}</p>
          <button
            onClick={() => setError(null)}
            className="ml-auto text-red-400 hover:text-red-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Blocks List */}
      <div className="bg-gray-900/50 rounded-lg border border-gray-700 overflow-hidden">
        {loading && blocks.length === 0 ? (
          <div className="p-8 text-center">
            <RefreshCw className="w-8 h-8 text-gray-600 animate-spin mx-auto mb-2" />
            <p className="text-gray-400">Loading blocks...</p>
          </div>
        ) : blocks.length === 0 ? (
          <div className="p-8 text-center">
            <Database className="w-12 h-12 text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400">No blocks found</p>
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="mt-2 text-blue-400 hover:text-blue-300"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-800/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    CID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Size
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {blocks.map((block) => (
                  <tr
                    key={block.cid}
                    className={`hover:bg-gray-800/50 transition-colors ${
                      selectedBlock === block.cid ? 'bg-blue-900/20' : ''
                    }`}
                    onClick={() => setSelectedBlock(block.cid)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {block.name ? (
                          <>
                            <FileText className="w-4 h-4 text-blue-400 flex-shrink-0" />
                            <span className="text-sm text-white font-medium truncate">
                              {block.name}
                            </span>
                          </>
                        ) : (
                          <span className="text-sm text-gray-500 italic">Unnamed</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <code className="text-xs text-blue-400 font-mono truncate max-w-xs">
                          {block.cid}
                        </code>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopy(block.cid);
                          }}
                          className="text-gray-500 hover:text-gray-300 flex-shrink-0"
                          title="Copy CID"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-sm text-gray-300">{formatBytes(block.size)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePreview(block.cid);
                          }}
                          className="p-2 text-blue-400 hover:bg-blue-900/20 rounded transition-colors"
                          title="Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownload(block.cid);
                          }}
                          className="p-2 text-green-400 hover:bg-green-900/20 rounded transition-colors"
                          title="Download"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(block.cid);
                          }}
                          className="p-2 text-red-400 hover:bg-red-900/20 rounded transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 rounded-lg border border-gray-700 max-w-4xl w-full max-h-[90vh] overflow-auto">
            <div className="sticky top-0 bg-gray-900 border-b border-gray-700 p-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white mb-1">Block Preview</h3>
                <code className="text-sm text-blue-400 font-mono">{previewData.cid}</code>
              </div>
              <button
                onClick={closePreview}
                className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4">
              <div className="mb-4">
                <span className="text-sm text-gray-400">Content Type: </span>
                <span className="text-sm text-white font-mono">{previewData.contentType}</span>
              </div>
              <div className="bg-gray-800 rounded-lg p-4 overflow-auto">
                {previewData.contentType.startsWith('image/') ? (
                  <img
                    src={URL.createObjectURL(new Blob([new Uint8Array(previewData.data)], { type: previewData.contentType }))}
                    alt="Preview"
                    className="max-w-full h-auto"
                  />
                ) : previewData.contentType === 'application/json' ? (
                  <pre className="text-sm text-gray-300 font-mono">
                    {JSON.stringify(JSON.parse(new TextDecoder().decode(previewData.data)), null, 2)}
                  </pre>
                ) : (
                  <pre className="text-sm text-gray-300 font-mono max-h-96 overflow-auto">
                    {new TextDecoder().decode(previewData.data.slice(0, 10000))}
                    {previewData.data.length > 10000 && '\n... (truncated)'}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
