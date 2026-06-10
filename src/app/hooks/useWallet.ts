import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_CHAIN_ID,
  DEFAULT_CHAIN_NAME,
  getConnectedChainId,
  getCurrentWalletAccounts,
  hasEthereumProvider,
  requestWalletAccounts,
} from '../blockchain/provider';

export interface WalletState {
  available: boolean;
  connected: boolean;
  connecting: boolean;
  address: string | null;
  chainId: number | null;
  chainName: string;
  correctNetwork: boolean;
  error: string | null;
}

const initialState: WalletState = {
  available: false,
  connected: false,
  connecting: false,
  address: null,
  chainId: null,
  chainName: DEFAULT_CHAIN_NAME,
  correctNetwork: false,
  error: null,
};

function shortAddress(address: string | null): string {
  if (!address) return '';
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function useWallet() {
  const [state, setState] = useState<WalletState>({
    ...initialState,
    available: hasEthereumProvider(),
  });

  const refreshWallet = useCallback(async () => {
    const available = hasEthereumProvider();
    const chainId = await getConnectedChainId();
    const accounts = await getCurrentWalletAccounts();

    setState((prev) => ({
      ...prev,
      available,
      connected: Boolean(accounts?.length),
      address: accounts?.[0] ?? null,
      chainId,
      chainName: chainId === DEFAULT_CHAIN_ID ? DEFAULT_CHAIN_NAME : prev.chainName,
      correctNetwork: chainId === DEFAULT_CHAIN_ID,
      connecting: false,
      error: null,
    }));
  }, []);

  useEffect(() => {
    refreshWallet();

    const ethereum = (window as Window & { ethereum?: any }).ethereum;
    if (!ethereum) return;

    const handleAccountsChanged = (accounts: string[]) => {
      setState((prev) => ({
        ...prev,
        connected: accounts.length > 0,
        address: accounts[0] ?? null,
        error: null,
      }));
    };

    const handleChainChanged = async () => {
      const chainId = await getConnectedChainId();
      setState((prev) => ({
        ...prev,
        chainId,
        chainName: chainId === DEFAULT_CHAIN_ID ? DEFAULT_CHAIN_NAME : prev.chainName,
        correctNetwork: chainId === DEFAULT_CHAIN_ID,
        error: null,
      }));
    };

    ethereum.request({ method: 'eth_accounts' }).catch(() => undefined);

    ethereum.on?.('accountsChanged', handleAccountsChanged);
    ethereum.on?.('chainChanged', handleChainChanged);

    return () => {
      ethereum.removeListener?.('accountsChanged', handleAccountsChanged);
      ethereum.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [refreshWallet]);

  const connect = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, connecting: true, error: null }));
      const accounts = await requestWalletAccounts();
      const chainId = await getConnectedChainId();

      setState((prev) => ({
        ...prev,
        connecting: false,
        connected: Boolean(accounts?.length),
        address: accounts?.[0] ?? null,
        chainId,
        chainName: chainId === DEFAULT_CHAIN_ID ? DEFAULT_CHAIN_NAME : prev.chainName,
        correctNetwork: chainId === DEFAULT_CHAIN_ID,
        error: null,
      }));

      return accounts?.[0] ?? null;
    } catch (error) {
      setState((prev) => ({
        ...prev,
        connecting: false,
        error: error instanceof Error ? error.message : 'Failed to connect wallet',
      }));
      return null;
    }
  }, []);

  const disconnect = useCallback(() => {
    setState((prev) => ({
      ...prev,
      connected: false,
      address: null,
      error: null,
    }));
  }, []);

  return useMemo(
    () => ({
      ...state,
      shortAddress: shortAddress(state.address),
      connect,
      disconnect,
      refreshWallet,
    }),
    [state, connect, disconnect, refreshWallet]
  );
}
