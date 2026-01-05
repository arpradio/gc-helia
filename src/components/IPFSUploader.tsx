"use client";

import { useState, useCallback, useRef } from 'react';
import { useWallet } from '@/app/providers/walletProvider';
import type { Helia } from 'helia';
import {
  uploadFile,
  uploadText,
  uploadJSON,
  uploadDirectory,
  pinContent,
  type UploadProgress,
  type UploadResult
} from '@/app/lib/ipfs-uploader';
import {
  Upload,
  File,
  FileText,
  Code,
  Folder,
  Check,
  X,
  Copy,
  Loader2,
  Pin,
  AlertCircle
} from 'lucide-react';

interface UploadedFile extends UploadResult {
  status: 'uploading' | 'success' | 'error';
  error?: string;
  progress?: number;
  pinned?: boolean;
}

interface IPFSUploaderProps {
  helia: Helia | null;
  isInitialized: boolean;
  onUploadComplete?: (results: UploadResult[]) => void;
}

export default function IPFSUploader({
  helia,
  isInitialized,
  onUploadComplete
}: IPFSUploaderProps) {
  const { isConnected } = useWallet();

  const [activeTab, setActiveTab] = useState<'file' | 'text' | 'json' | 'directory'>('file');
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [textContent, setTextContent] = useState('');
  const [jsonContent, setJsonContent] = useState('{}');
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cidVersion, setCidVersion] = useState<0 | 1>(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0 || !helia || !isInitialized) {
      setError('Helia not initialized');
      return;
    }

    setIsUploading(true);
    setError(null);

    const newUploads: UploadedFile[] = Array.from(files).map(file => ({
      cid: '',
      size: file.size,
      path: file.name,
      status: 'uploading' as const,
      progress: 0
    }));

    setUploads(prev => [...prev, ...newUploads]);

    try {
      const results: UploadResult[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const uploadIndex = uploads.length + i;

        try {
          const result = await uploadFile(helia, file, {
            cidVersion,
            onProgress: (progress: UploadProgress) => {
              setUploads(prev => {
                const updated = [...prev];
                updated[uploadIndex] = {
                  ...updated[uploadIndex],
                  progress: progress.percentage
                };
                return updated;
              });
            }
          });

          results.push(result);

          setUploads(prev => {
            const updated = [...prev];
            updated[uploadIndex] = {
              ...result,
              status: 'success',
              progress: 100,
              pinned: true
            };
            return updated;
          });
        } catch (err) {
          setUploads(prev => {
            const updated = [...prev];
            updated[uploadIndex] = {
              ...updated[uploadIndex],
              status: 'error',
              error: err instanceof Error ? err.message : 'Upload failed'
            };
            return updated;
          });
        }
      }

      onUploadComplete?.(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }, [helia, isInitialized, uploads.length, onUploadComplete, cidVersion]);

  const handleTextUpload = useCallback(async () => {
    if (!textContent.trim() || !helia || !isInitialized) {
      setError('Helia not initialized');
      return;
    }

    setIsUploading(true);
    setError(null);

    const newUpload: UploadedFile = {
      cid: '',
      size: new Blob([textContent]).size,
      path: 'text-content.txt',
      status: 'uploading'
    };

    setUploads(prev => [...prev, newUpload]);
    const uploadIndex = uploads.length;

    try {
      const result = await uploadText(helia, textContent, { cidVersion });

      setUploads(prev => {
        const updated = [...prev];
        updated[uploadIndex] = {
          ...result,
          path: 'text-content.txt',
          status: 'success',
          pinned: true
        };
        return updated;
      });

      setTextContent('');
      onUploadComplete?.([result]);
    } catch (err) {
      setUploads(prev => {
        const updated = [...prev];
        updated[uploadIndex] = {
          ...updated[uploadIndex],
          status: 'error',
          error: err instanceof Error ? err.message : 'Upload failed'
        };
        return updated;
      });
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }, [textContent, helia, isInitialized, uploads.length, onUploadComplete, cidVersion]);

  const handleJSONUpload = useCallback(async () => {
    if (!jsonContent.trim() || !helia || !isInitialized) {
      setError('Helia not initialized');
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      const parsed = JSON.parse(jsonContent);

      const newUpload: UploadedFile = {
        cid: '',
        size: new Blob([jsonContent]).size,
        path: 'data.json',
        status: 'uploading'
      };

      setUploads(prev => [...prev, newUpload]);
      const uploadIndex = uploads.length;

      const result = await uploadJSON(helia, parsed, { cidVersion });

      setUploads(prev => {
        const updated = [...prev];
        updated[uploadIndex] = {
          ...result,
          path: 'data.json',
          status: 'success',
          pinned: true
        };
        return updated;
      });

      setJsonContent('{}');
      onUploadComplete?.([result]);
    } catch (err) {
      if (err instanceof SyntaxError) {
        setError('Invalid JSON format');
      } else {
        setError(err instanceof Error ? err.message : 'Upload failed');
      }
    } finally {
      setIsUploading(false);
    }
  }, [jsonContent, helia, isInitialized, uploads.length, onUploadComplete, cidVersion]);

  const handleDirectoryUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0 || !helia || !isInitialized) {
      setError('Helia not initialized');
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      const filesArray = Array.from(files);
      const results = await uploadDirectory(helia, filesArray, { cidVersion });

      setUploads(prev => [
        ...prev,
        ...results.map(r => ({ ...r, status: 'success' as const, pinned: true }))
      ]);

      onUploadComplete?.(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }, [helia, isInitialized, onUploadComplete, cidVersion]);

  const handlePin = useCallback(async (cid: string, index: number) => {
    if (!helia || !isInitialized) return;

    try {
      await pinContent(helia, cid);

      setUploads(prev => {
        const updated = [...prev];
        updated[index] = {
          ...updated[index],
          pinned: true
        };
        return updated;
      });
    } catch (err) {
      console.error('Error pinning content:', err);
    }
  }, [helia, isInitialized]);

  const handleCopy = useCallback((text: string) => {
    navigator.clipboard.writeText(text);
  }, []);

  const clearUploads = useCallback(() => {
    setUploads([]);
  }, []);

  if (!isConnected) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-gray-900/50 rounded-lg border border-gray-700">
        <Upload className="w-12 h-12 text-gray-600 mb-4" />
        <p className="text-gray-400 text-center">
          Please connect your wallet to upload to IPFS
        </p>
      </div>
    );
  }

  if (!isInitialized) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-gray-900/50 rounded-lg border border-gray-700">
        <Loader2 className="w-12 h-12 text-blue-400 mb-4 animate-spin" />
        <p className="text-gray-400 text-center">
          Initializing Helia node...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* CID Version Selector */}
      <div className="bg-gray-900/50 rounded-lg border border-gray-700 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-white font-semibold mb-1">CID Version</h3>
            <p className="text-gray-400 text-sm">Choose which CID version to use for uploads</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setCidVersion(0)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                cidVersion === 0
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              v0
            </button>
            <button
              onClick={() => setCidVersion(1)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                cidVersion === 1
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              v1
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-gray-900/50 rounded-lg border border-gray-700">
        <div className="flex border-b border-gray-700">
          <button
            onClick={() => setActiveTab('file')}
            className={`flex-1 px-4 py-3 flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'file'
                ? 'bg-blue-900/30 border-b-2 border-blue-500 text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <File className="w-4 h-4" />
            File
          </button>
          <button
            onClick={() => setActiveTab('text')}
            className={`flex-1 px-4 py-3 flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'text'
                ? 'bg-blue-900/30 border-b-2 border-blue-500 text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
            Text
          </button>
          <button
            onClick={() => setActiveTab('json')}
            className={`flex-1 px-4 py-3 flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'json'
                ? 'bg-blue-900/30 border-b-2 border-blue-500 text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Code className="w-4 h-4" />
            JSON
          </button>
          <button
            onClick={() => setActiveTab('directory')}
            className={`flex-1 px-4 py-3 flex items-center justify-center gap-2 transition-colors ${
              activeTab === 'directory'
                ? 'bg-blue-900/30 border-b-2 border-blue-500 text-white'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Folder className="w-4 h-4" />
            Directory
          </button>
        </div>

        <div className="p-6">
          {/* File Upload */}
          {activeTab === 'file' && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={(e) => handleFileUpload(e.target.files)}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="w-full px-4 py-8 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-800 border-2 border-dashed border-gray-600 rounded-lg text-white transition-colors flex flex-col items-center gap-2"
              >
                <Upload className="w-8 h-8" />
                <span className="font-semibold">Click to select files</span>
                <span className="text-sm text-gray-400">or drag and drop</span>
              </button>
            </div>
          )}

          {/* Text Upload */}
          {activeTab === 'text' && (
            <div className="space-y-4">
              <textarea
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                placeholder="Enter text content to upload..."
                className="w-full h-64 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm resize-none"
              />
              <button
                onClick={handleTextUpload}
                disabled={!textContent.trim() || isUploading}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded-lg font-semibold transition-colors"
              >
                {isUploading ? 'Uploading...' : 'Upload Text'}
              </button>
            </div>
          )}

          {/* JSON Upload */}
          {activeTab === 'json' && (
            <div className="space-y-4">
              <textarea
                value={jsonContent}
                onChange={(e) => setJsonContent(e.target.value)}
                placeholder='{"key": "value"}'
                className="w-full h-64 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 font-mono text-sm resize-none"
              />
              <button
                onClick={handleJSONUpload}
                disabled={!jsonContent.trim() || isUploading}
                className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 text-white rounded-lg font-semibold transition-colors"
              >
                {isUploading ? 'Uploading...' : 'Upload JSON'}
              </button>
            </div>
          )}

          {/* Directory Upload */}
          {activeTab === 'directory' && (
            <div className="space-y-4">
              <input
                ref={dirInputRef}
                type="file"
                multiple
                // @ts-expect-error - webkitdirectory is not in the TypeScript types
                webkitdirectory="true"
                onChange={(e) => handleDirectoryUpload(e.target.files)}
                className="hidden"
              />
              <button
                onClick={() => dirInputRef.current?.click()}
                disabled={isUploading}
                className="w-full px-4 py-8 bg-gray-800 hover:bg-gray-700 disabled:bg-gray-800 border-2 border-dashed border-gray-600 rounded-lg text-white transition-colors flex flex-col items-center gap-2"
              >
                <Folder className="w-8 h-8" />
                <span className="font-semibold">Click to select directory</span>
                <span className="text-sm text-gray-400">All files will be uploaded</span>
              </button>
            </div>
          )}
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

      {/* Upload Results */}
      {uploads.length > 0 && (
        <div className="bg-gray-900/50 rounded-lg border border-gray-700">
          <div className="p-4 border-b border-gray-700 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Uploaded Files</h3>
            <button
              onClick={clearUploads}
              className="text-gray-400 hover:text-white text-sm"
            >
              Clear All
            </button>
          </div>
          <div className="divide-y divide-gray-700 max-h-96 overflow-y-auto">
            {uploads.map((upload, index) => (
              <div key={index} className="p-4">
                <div className="flex items-start gap-3">
                  <div className="mt-1">
                    {upload.status === 'uploading' && (
                      <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                    )}
                    {upload.status === 'success' && (
                      <Check className="w-5 h-5 text-green-400" />
                    )}
                    {upload.status === 'error' && (
                      <X className="w-5 h-5 text-red-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-white font-medium truncate">
                        {upload.path || 'Unnamed'}
                      </span>
                      <span className="text-gray-400 text-sm">
                        ({(upload.size / 1024).toFixed(2)} KB)
                      </span>
                    </div>
                    {upload.cid && (
                      <div className="flex items-center gap-2">
                        <code className="text-blue-400 text-sm font-mono truncate">
                          {upload.cid}
                        </code>
                        <button
                          onClick={() => handleCopy(upload.cid)}
                          className="text-gray-500 hover:text-gray-300"
                          title="Copy CID"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handlePin(upload.cid, index)}
                          disabled={upload.pinned}
                          className={`${
                            upload.pinned
                              ? 'text-green-400'
                              : 'text-gray-500 hover:text-gray-300'
                          }`}
                          title={upload.pinned ? 'Pinned' : 'Pin content'}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                    {upload.progress !== undefined && upload.status === 'uploading' && (
                      <div className="mt-2 bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all"
                          style={{ width: `${upload.progress}%` }}
                        />
                      </div>
                    )}
                    {upload.error && (
                      <p className="text-red-400 text-sm mt-1">{upload.error}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
