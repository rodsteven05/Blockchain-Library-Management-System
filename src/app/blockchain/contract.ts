declare global {
  interface ImportMetaEnv {
    readonly VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

import { Contract, Signer } from 'ethers';
import { 
  getBrowserProvider, 
  getReadOnlyProvider, 
  DEFAULT_CHAIN_ID, 
  DEFAULT_CHAIN_NAME, 
  requestWalletAccounts, 
  getConnectedChainId,
  switchToCorrectNetwork,
} from './provider';

export const LIBRARY_AUDIT_CONTRACT_ADDRESS = import.meta.env.VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS || '';
export const LIBRARY_AUDIT_CONTRACT_ABI = [
  'event BorrowRecorded(string indexed bookId, string indexed borrower, uint256 timestamp, string txType, string txId)',
  'event ReturnRecorded(string indexed bookId, string indexed borrower, uint256 timestamp, string txType, string txId)',
  'event FineRecorded(string indexed bookId, string indexed borrower, uint256 amount, uint256 timestamp)',
  'function recordBorrow(string bookId, string borrower, uint256 timestamp, string txId) external',
  'function recordReturn(string bookId, string borrower, uint256 timestamp, string txId) external',
  'function recordFine(string bookId, string borrower, uint256 amount, uint256 timestamp) external',
  'function getBorrowHistory(string bookId) external view returns (tuple(string bookId, string borrower, uint256 timestamp, string txType, string txId)[])',
] as const;

export type AuditActionType = 'borrow' | 'return' | 'fine';

export interface LibraryAuditPayload {
  bookId: string;
  borrower: string;
  timestamp?: number;
  txId?: string;
  amount?: string | number;
}

export interface LibraryAuditResult {
  hash: string;
  chainId: number | null;
  contractAddress: string;
}

function getContractAddress(): string {
  return LIBRARY_AUDIT_CONTRACT_ADDRESS;
}

function getContractWithSigner(signer: Signer): Contract {
  return new Contract(getContractAddress(), LIBRARY_AUDIT_CONTRACT_ABI, signer);
}

function getContractWithProvider() {
  const provider = getReadOnlyProvider();
  if (!provider || !getContractAddress()) return null;
  return new Contract(getContractAddress(), LIBRARY_AUDIT_CONTRACT_ABI, provider);
}

export async function isWalletReady(): Promise<{ available: boolean; chainId: number | null; correctNetwork: boolean }> {
  const chainId = await getConnectedChainId();
  return {
    available: Boolean(getBrowserProvider()),
    chainId,
    correctNetwork: chainId === DEFAULT_CHAIN_ID,
  };
}

export async function connectLibraryWallet(): Promise<string | null> {
  const accounts = await requestWalletAccounts();
  if (accounts?.[0]) {
    await switchToCorrectNetwork();
  }
  return accounts?.[0] || null;
}

export async function recordBorrowOnChain(payload: LibraryAuditPayload): Promise<LibraryAuditResult | null> {
  if (!getContractAddress()) return null;
  const provider = getBrowserProvider();
  if (!provider) return null;

  const signer = await provider.getSigner();
  const contract = getContractWithSigner(signer);
  const timestamp = payload.timestamp ?? Date.now();

  const tx = await contract.recordBorrow(payload.bookId, payload.borrower, timestamp, payload.txId ?? '');
  return {
    hash: tx.hash,
    chainId: Number((await provider.getNetwork()).chainId),
    contractAddress: getContractAddress(),
  };
}

export async function recordReturnOnChain(payload: LibraryAuditPayload): Promise<LibraryAuditResult | null> {
  if (!getContractAddress()) return null;
  const provider = getBrowserProvider();
  if (!provider) return null;

  const signer = await provider.getSigner();
  const contract = getContractWithSigner(signer);
  const timestamp = payload.timestamp ?? Date.now();

  const tx = await contract.recordReturn(payload.bookId, payload.borrower, timestamp, payload.txId ?? '');
  return {
    hash: tx.hash,
    chainId: Number((await provider.getNetwork()).chainId),
    contractAddress: getContractAddress(),
  };
}

export async function recordFineOnChain(payload: LibraryAuditPayload): Promise<LibraryAuditResult | null> {
  if (!getContractAddress()) return null;
  const provider = getBrowserProvider();
  if (!provider) return null;

  const signer = await provider.getSigner();
  const contract = getContractWithSigner(signer);
  const timestamp = payload.timestamp ?? Date.now();

  const tx = await contract.recordFine(payload.bookId, payload.borrower, Number(payload.amount ?? 0), timestamp);
  return {
    hash: tx.hash,
    chainId: Number((await provider.getNetwork()).chainId),
    contractAddress: getContractAddress(),
  };
}

export async function getBorrowHistory(bookId: string) {
  const contract = getContractWithProvider();
  if (!contract) return [];
  return contract.getBorrowHistory(bookId);
}

export function getNetworkHint(): string {
  return `${DEFAULT_CHAIN_NAME} (${DEFAULT_CHAIN_ID})`;
}
