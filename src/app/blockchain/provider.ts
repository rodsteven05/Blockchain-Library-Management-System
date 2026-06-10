declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
    };
  }

  interface ImportMetaEnv {
    readonly VITE_BLOCKCHAIN_RPC_URL?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

import { BrowserProvider, JsonRpcProvider } from 'ethers';

export type BlockchainProvider = BrowserProvider | JsonRpcProvider;

export const DEFAULT_CHAIN_ID = 11155111;
export const DEFAULT_CHAIN_NAME = 'Ethereum Sepolia';
export const DEFAULT_RPC_URL = import.meta.env.VITE_BLOCKCHAIN_RPC_URL || '';

export function hasEthereumProvider(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export function getBrowserProvider(): BrowserProvider | null {
  if (!hasEthereumProvider()) return null;
  return new BrowserProvider(window.ethereum as any);
}

export function getReadOnlyProvider(): JsonRpcProvider | null {
  if (!DEFAULT_RPC_URL) return null;
  return new JsonRpcProvider(DEFAULT_RPC_URL);
}

export async function getConnectedChainId(): Promise<number | null> {
  const provider = getBrowserProvider();
  if (!provider) return null;
  const network = await provider.getNetwork();
  return Number(network.chainId);
}

export async function requestWalletAccounts(): Promise<string[] | null> {
  if (!hasEthereumProvider()) return null;
  const accounts = await window.ethereum!.request({ method: 'eth_requestAccounts' });
  return Array.isArray(accounts) ? (accounts as string[]) : null;
}

export async function getCurrentWalletAccounts(): Promise<string[] | null> {
  if (!hasEthereumProvider()) return null;
  const accounts = await window.ethereum!.request({ method: 'eth_accounts' });
  return Array.isArray(accounts) ? (accounts as string[]) : null;
}

export async function switchToCorrectNetwork(): Promise<boolean> {
  if (!hasEthereumProvider()) return false;
  const chainHex = `0x${DEFAULT_CHAIN_ID.toString(16)}`;
  try {
    await window.ethereum!.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: chainHex }],
    });
    return true;
  } catch (error: unknown) {
    const err = error as { code?: number };
    if (err?.code === 4902) {
      try {
        await window.ethereum!.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: chainHex,
            chainName: DEFAULT_CHAIN_NAME,
            rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://rpc.sepolia.org'],
            nativeCurrency: { name: 'SepoliaETH', symbol: 'ETH', decimals: 18 },
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          }],
        });
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
