'use client';

import { useWallet } from '@/app/providers/walletProvider';
import { useHelia } from '@/app/providers/heliaProvider';
import BlockstoreBrowser from '@/components/BlockstoreBrowser';
import IPFSUploader from '@/components/IPFSUploader';
import { useState, useCallback } from 'react';
import { Loader2 } from 'lucide-react';

export default function User() {
    const { isConnected, walletData } = useWallet();
    const { helia, isInitialized, isInitializing, peerId } = useHelia();
    const [activeView, setActiveView] = useState<'upload' | 'browse'>('upload');
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    const handleUploadComplete = useCallback((results: unknown) => {
        console.log('=== UPLOAD COMPLETE CALLBACK ===');
        console.log('Upload results:', results);
        console.log('Previous refresh trigger:', refreshTrigger);
        console.log('Setting new refresh trigger...');
        // Trigger a refresh of the blockstore browser
        setRefreshTrigger(prev => {
            const newValue = prev + 1;
            console.log('New refresh trigger:', newValue);
            return newValue;
        });
    }, [refreshTrigger]);

    const stakeAddress = isConnected ? walletData?.data.address : undefined;

    // Show loading state while Helia initializes
    if (isInitializing) {
        return (
            <section className="flex flex-col items-center justify-center text-neutral-300 p-8">
                <Loader2 className="w-12 h-12 text-blue-400 mb-4 animate-spin" />
                <p className="text-gray-400">Initializing global Helia IPFS node...</p>
                {peerId && <p className="text-xs text-gray-500 mt-2">Peer ID: {peerId.slice(0, 20)}...</p>}
            </section>
        );
    }

    return(
        <section className="flex flex-col text-neutral-300 p-4 md:p-8 max-w-7xl mx-auto">
            <div className="mb-8">
                <h1 className="text-3xl font-bold mb-2">GC-IPFS</h1>
                <p className="text-gray-400">A client-side IPFS node to empower users!</p>
                {isInitialized && peerId && (
                    <p className="text-xs text-gray-500 mt-2">
                        Peer ID: <code className="font-mono">{peerId.slice(0, 40)}...</code>
                    </p>
                )}
            </div>

            {/* Tab Navigation */}
            <div className="flex gap-4 mb-6 border-b border-gray-700">
                <button
                    onClick={() => setActiveView('upload')}
                    className={`px-4 py-2 font-semibold transition-colors ${
                        activeView === 'upload'
                            ? 'text-blue-400 border-b-2 border-blue-400'
                            : 'text-gray-400 hover:text-white'
                    }`}
                >
                    Upload to IPFS
                </button>
                <button
                    onClick={() => setActiveView('browse')}
                    className={`px-4 py-2 font-semibold transition-colors ${
                        activeView === 'browse'
                            ? 'text-blue-400 border-b-2 border-blue-400'
                            : 'text-gray-400 hover:text-white'
                    }`}
                >
                    Browse Datastore
                </button>
            </div>

            {/* Upload View */}
            {activeView === 'upload' && (
                <div>
                    <div className="mb-6">
                        <h2 className="text-2xl font-semibold mb-2">Upload to IPFS</h2>
                        <p className="text-gray-400 mb-4">
                            Upload files, text, or JSON data to your local Helia IPFS node. All uploads are stored
                            in your browser&apos;s IndexedDB with proper CID encoding and can be pinned for persistence.
                        </p>
                    </div>

                    <IPFSUploader
                        helia={helia}
                        isInitialized={isInitialized}
                        onUploadComplete={(results) => {
                            console.log('Upload complete:', results);
                            handleUploadComplete(results);
                        }}
                    />
                </div>
            )}

            {/* Browse View */}
            {activeView === 'browse' && (
                <div>
                    <div className="mb-6">
                        <h2 className="text-2xl font-semibold mb-2">Local Datastore</h2>
                        <p className="text-gray-400 mb-4">
                            Browse and manage your locally stored IPFS blocks. All data is stored in your browser&apos;s IndexedDB
                            and is tied to your connected wallet address.
                        </p>
                    </div>

                    <BlockstoreBrowser
                        helia={helia}
                        isInitialized={isInitialized}
                        stakeAddress={stakeAddress}
                        refreshTrigger={refreshTrigger}
                    />
                </div>
            )}
        </section>
    )
}