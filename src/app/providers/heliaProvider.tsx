"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
  FC,
} from "react";
import type { Helia } from 'helia';
import { createHelia } from 'helia';
import { IDBBlockstore } from 'blockstore-idb';
import { IDBDatastore } from 'datastore-idb';
import { bootstrap } from '@libp2p/bootstrap';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { webSockets } from '@libp2p/websockets';
import { trustlessGateway } from '@helia/block-brokers';
import { getOrCreatePeerId } from '@/app/lib/peer-id-generator';
import type { Libp2pInit } from 'libp2p';
import type { PeerId } from '@libp2p/interface';
import type { Blockstore } from 'interface-blockstore';

export interface HeliaContextType {
  readonly helia: Helia | null;
  readonly peerId: string | null;
  readonly isInitialized: boolean;
  readonly isInitializing: boolean;
  readonly error: Error | null;
  readonly reinitialize: () => Promise<void>;
  readonly shutdown: () => Promise<void>;
}

const HeliaContext = createContext<HeliaContextType | undefined>(undefined);

interface HeliaProviderProps {
  readonly children: ReactNode;
  readonly stakeAddress?: string;
}

const DEFAULT_BOOTSTRAP_PEERS = [
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmNnooDu7bfjPFoTZYxMNLWUQJyrVwtbZg5gBMjTezGAJN',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmQCU2EcMqAqQPR2i9bChDtGNJchTbq5TbXJJ16u19uLTa',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmbLHAnMoJPWSCR5Zhtx6BHJX9KiKNN6tpvbUcqanj75Nb',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmcZf59bWwK5XFi76CZX8cbJ4BhTzzA3gU1ZjYZcYW3dwt',
];

export const HeliaProvider: FC<HeliaProviderProps> = ({ children, stakeAddress }) => {
  const [helia, setHelia] = useState<Helia | null>(null);
  const [peerId, setPeerId] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const buildLibp2pConfig = useCallback((): Libp2pInit => {
    return {
      addresses: {
        listen: []
      },
      transports: [
        webSockets()
      ],
      streamMuxers: [
        yamux()
      ],
      connectionEncrypters: [
        noise()
      ],
      peerDiscovery: [
        bootstrap({
          list: DEFAULT_BOOTSTRAP_PEERS
        })
      ],
      connectionManager: {
        maxConnections: 50
      }
    };
  }, []);

  const buildHeliaConfig = useCallback(async (libp2pConfig: Libp2pInit, peerIdObj: PeerId, address?: string) => {
    const dbName = address
      ? `helia-${address.slice(0, 12)}`
      : 'helia-default';

    console.log('=== HELIA GLOBAL INIT ===');
    console.log('Creating blockstore:', `${dbName}-blocks`);
    console.log('Creating datastore:', `${dbName}-data`);

    const idbBlockstore = new IDBBlockstore(`${dbName}-blocks`);
    const blockstore = idbBlockstore as unknown as Blockstore;
    const datastore = new IDBDatastore(`${dbName}-data`);

    await idbBlockstore.open();
    await datastore.open();

    console.log('✅ Blockstore and datastore opened successfully');
    console.log('📦 Blockstore type:', idbBlockstore.constructor.name);
    console.log('💾 Datastore type:', datastore.constructor.name);

    // Test datastore write/read to verify it's working
    try {
      const { Key } = await import('interface-datastore');
      const testKey = new Key('/test-persistence');
      const testValue = new TextEncoder().encode('test-data');
      await datastore.put(testKey, testValue);
      const retrieved = await datastore.get(testKey);
      const matches = new TextDecoder().decode(retrieved) === 'test-data';
      console.log('✅ Datastore persistence test:', matches ? 'PASSED' : 'FAILED');
      await datastore.delete(testKey);
    } catch (err) {
      console.error('❌ Datastore persistence test FAILED:', err);
    }

    console.log('========================');

    return {
      peerId: peerIdObj,
      libp2p: libp2pConfig,
      blockstore,
      datastore,
      blockBrokers: [trustlessGateway()],
      start: true
    };
  }, []);

  const shutdown = useCallback(async () => {
    if (helia) {
      console.log('Shutting down Helia instance...');
      try {
        await helia.stop();
        setHelia(null);
        setPeerId(null);
        setIsInitialized(false);
      } catch (err) {
        console.error('Error shutting down Helia:', err);
      }
    }
  }, [helia]);

  const initialize = useCallback(async (address?: string) => {
    if (isInitializing) {
      console.log('Helia initialization already in progress...');
      return;
    }

    setIsInitializing(true);
    setError(null);

    try {
      console.log('Initializing global Helia instance...');

      // Generate or retrieve deterministic peer ID
      const peerIdObj = await getOrCreatePeerId(address || 'default');
      const libp2pConfig = buildLibp2pConfig();
      const heliaConfig = await buildHeliaConfig(libp2pConfig, peerIdObj, address);

      const heliaInstance = await createHelia(heliaConfig);

      setHelia(heliaInstance);
      setPeerId(peerIdObj.toString());
      setIsInitialized(true);

      console.log('Global Helia instance initialized successfully');
      console.log('Peer ID:', peerIdObj.toString());
    } catch (err) {
      const errorMessage = err instanceof Error ? err : new Error('Failed to initialize Helia');
      setError(errorMessage);
      console.error('Helia initialization failed:', err);
    } finally {
      setIsInitializing(false);
    }
  }, [isInitializing, buildLibp2pConfig, buildHeliaConfig]);

  const reinitialize = useCallback(async () => {
    console.log('Reinitializing Helia instance...');
    await shutdown();
    await initialize(stakeAddress);
  }, [stakeAddress, shutdown, initialize]);

  // Initialize on mount or when stakeAddress changes
  useEffect(() => {
    initialize(stakeAddress);

    return () => {
      // Cleanup on unmount
      if (helia) {
        helia.stop().catch(console.error);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stakeAddress]); // Only re-init when stakeAddress changes, not when helia or initialize change

  const value: HeliaContextType = {
    helia,
    peerId,
    isInitialized,
    isInitializing,
    error,
    reinitialize,
    shutdown,
  };

  return (
    <HeliaContext.Provider value={value}>
      {children}
    </HeliaContext.Provider>
  );
};

export const useHelia = (): HeliaContextType => {
  const context = useContext(HeliaContext);
  if (context === undefined) {
    throw new Error("useHelia must be used within a HeliaProvider");
  }
  return context;
};
