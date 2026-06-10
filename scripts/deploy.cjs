const hre = require('hardhat');
const fs = require('fs');
const path = require('path');

async function main() {
  console.log('==========================================');
  console.log('   BlockLib Contract Deployment');
  console.log('==========================================\n');

  // Check if PRIVATE_KEY is set
  if (!process.env.PRIVATE_KEY) {
    console.error('❌ PRIVATE_KEY not found in environment variables!');
    console.log('\nPlease add your wallet private key to .env file:');
    console.log('PRIVATE_KEY=0xYourPrivateKeyHere\n');
    console.log('⚠️  WARNING: Never share your private key or commit it to git!\n');
    process.exit(1);
  }

  // Get network info
  const network = hre.network;
  console.log(`🌐 Network: ${network.name}`);
  console.log(`🔗 Chain ID: ${network.config.chainId}\n`);

  // Get deployer account
  const [deployer] = await hre.ethers.getSigners();
  console.log(`👤 Deployer: ${deployer.address}`);
  
  // Check balance
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`💰 Balance: ${hre.ethers.formatEther(balance)} SepoliaETH\n`);

  if (balance === 0n) {
    console.error('❌ Insufficient balance for deployment!');
    if (network.name === 'sepolia') {
      console.log('\n🚰 Get free SepoliaETH from:');
      console.log('   https://sepoliafaucet.org/\n');
    }
    process.exit(1);
  }

  // Deploy contract
  console.log('📝 Deploying LibraryAudit contract...\n');
  
  const LibraryAudit = await hre.ethers.getContractFactory('LibraryAudit');
  const libraryAudit = await LibraryAudit.deploy();
  
  // Wait for deployment
  await libraryAudit.waitForDeployment();
  
  const contractAddress = await libraryAudit.getAddress();
  
  console.log('✅ Contract deployed successfully!\n');
  console.log('==========================================');
  console.log(`📄 Contract Address: ${contractAddress}`);
  console.log(`⛽ Transaction Hash: ${libraryAudit.deploymentTransaction().hash}`);
  console.log('==========================================\n');

  // Save deployment info
  const deploymentInfo = {
    network: network.name,
    chainId: network.config.chainId,
    contractAddress: contractAddress,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    transactionHash: libraryAudit.deploymentTransaction().hash,
  };

  // Save to deployment file
  const deploymentPath = path.join(__dirname, '..', 'deployment.json');
  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log(`💾 Deployment info saved to: deployment.json\n`);

  // Update .env instructions
  console.log('📝 NEXT STEPS:');
  console.log('   1. Add this to your .env file:');
  console.log(`      VITE_LIBRARY_AUDIT_CONTRACT_ADDRESS=${contractAddress}`);
  console.log('   2. Restart your dev server: npm run dev');
  console.log('   3. Test the blockchain integration!\n');

  // Verify contract if not local network
  if (network.name !== 'hardhat') {
    console.log('⏳ Waiting for block confirmations before verification...');
    await libraryAudit.deploymentTransaction().wait(5);
    
    try {
      console.log('🔍 Verifying contract on Etherscan Sepolia...\n');
      await hre.run('verify:verify', {
        address: contractAddress,
        constructorArguments: [],
      });
      console.log('✅ Contract verified!\n');
    } catch (error) {
      console.log('⚠️  Verification failed (can retry later):', error.message);
      console.log(`   Manual verification: https://sepolia.etherscan.io/address/${contractAddress}#code\n`);
    }
  }
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('\n❌ Deployment failed:', error);
    process.exit(1);
  });
