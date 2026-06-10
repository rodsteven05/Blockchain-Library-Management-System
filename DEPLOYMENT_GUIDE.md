# 🚀 BlockLib Smart Contract Deployment Guide

This guide will walk you through deploying your `LibraryAudit` smart contract to the Polygon Amoy testnet.

---

## 📋 Prerequisites

1. **Node.js** installed (v18 or higher)
2. **MetaMask** browser extension installed
3. **Free POL tokens** (testnet) - for gas fees
4. Wallet with some POL on Polygon Amoy

---

## 🦊 Step 1: Setup MetaMask

### Add Polygon Amoy Network to MetaMask

1. Open MetaMask → Click network dropdown (top left)
2. Click "Add Network" → "Add Network Manually"
3. Enter these details:
   - **Network Name**: `Polygon Amoy`
   - **RPC URL**: `https://rpc-amoy.polygon.technology`
   - **Chain ID**: `80002`
   - **Currency Symbol**: `POL`
   - **Block Explorer URL**: `https://amoy.polygonscan.com`

4. Click **Save**

### Get Free Testnet POL

1. Go to: https://faucet.polygon.technology/
2. Select **Amoy** network
3. Paste your MetaMask wallet address
4. Click **Submit**
5. Wait ~30 seconds, then check your MetaMask balance

---

## 🔧 Step 2: Install Dependencies

Open terminal in your project root:

```bash
npm install
```

This will install Hardhat and all required dependencies.

---

## 🔑 Step 3: Configure Environment Variables

1. Copy the example env file:
   ```bash
   copy .env.example .env
   ```

2. Open `.env` and add your **Private Key**:
   
   ```
   PRIVATE_KEY=0xYourPrivateKeyHere
   ```
   
   **How to get Private Key:**
   - MetaMask → Account ⋮ → "Account Details"
   - Click "Show Private Key"
   - Enter password, copy the key
   - Paste in `.env` with `0x` prefix

   ⚠️ **NEVER share this key or commit to git!**

---

## 🚀 Step 4: Deploy the Contract

### Option A: Deploy to Polygon Amoy (Recommended)

```bash
npm run deploy:contract
```

### Option B: Deploy to Local Hardhat Network (Testing)

```bash
npm run deploy:local
```

---

## ✅ Step 5: Save Contract Address

After successful deployment, you'll see:

```
==========================================
📄 Contract Address: 0x1234567890abcdef...
⛽ Transaction Hash: 0x...
==========================================
```

1. **Copy the Contract Address**
2. **Add to your `.env` file:**
   ```
   VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS=0x1234567890abcdef...
   ```
3. **Save the file**

---

## 🔄 Step 6: Restart Dev Server

```bash
# Stop current server (Ctrl+C), then:
npm run dev
```

---

## 🔍 Step 7: Verify Deployment

### Check on Polygonscan
1. Go to: `https://amoy.polygonscan.com/address/YOUR_CONTRACT_ADDRESS`
2. You should see your deployed contract

### Check in Your App
1. Open your app: `http://localhost:5173`
2. Connect MetaMask
3. Borrow a book
4. Check browser console for blockchain transaction hash

---

## 🛠️ Troubleshooting

### Error: "insufficient funds"
```
Solution: Get more POL from faucet: https://faucet.polygon.technology/
```

### Error: "network not found"
```
Solution: Make sure you've added Polygon Amoy network to MetaMask (see Step 1)
```

### Error: "Private key is not valid"
```
Solution: Make sure your PRIVATE_KEY in .env starts with 0x and has 64 hex characters
```

### Error: "Nonce too low"
```
Solution: Reset MetaMask account:
MetaMask → Settings → Advanced → Clear Activity Tab Data
```

---

## 📁 Project Structure

```
Blockchain Library Management System/
├── contracts/
│   └── LibraryAudit.sol      # Smart contract code
├── scripts/
│   └── deploy.js             # Deployment script
├── hardhat.config.js         # Hardhat configuration
├── .env                      # Your secrets (gitignored)
├── .env.example              # Template for .env
└── DEPLOYMENT_GUIDE.md       # This file
```

---

## 📜 Contract Functions

Once deployed, your contract supports:

| Function | Purpose |
|----------|---------|
| `recordBorrow(bookId, borrower, timestamp, txId)` | Record a borrow transaction |
| `recordReturn(bookId, borrower, timestamp, txId)` | Record a return transaction |
| `recordFine(bookId, borrower, amount, timestamp)` | Record a fine |
| `getBorrowHistory(bookId)` | Get all transactions for a book |
| `getTransactionCount(bookId)` | Get number of transactions |

---

## 🎉 Success!

Your smart contract is now deployed! Every borrow/return in your library system will be recorded on the Polygon blockchain with an immutable audit trail.

Need help? Check the console output or contact support.
