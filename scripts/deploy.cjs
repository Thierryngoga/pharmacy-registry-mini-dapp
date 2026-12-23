const { ethers } = require('hardhat');
const fs=require('node:fs');
async function main(){
  const [owner,issuer] = await ethers.getSigners();
  const contract=await ethers.deployContract('PharmacyBatchRegistry');
  const receipt=await contract.deploymentTransaction().wait();
  await (await contract.addIssuer(owner.address)).wait();
  await (await contract.addIssuer(issuer.address)).wait();
  const chainId=Number((await ethers.provider.getNetwork()).chainId);
  const artifact=await require('hardhat').artifacts.readArtifact('PharmacyBatchRegistry');
  const config={chainId,address:await contract.getAddress(),deploymentBlock:receipt.blockNumber,abi:artifact.abi};
  fs.writeFileSync('docs/deployment.json',JSON.stringify(config,null,2));
  console.log(JSON.stringify({chainId,address:config.address,block:receipt.blockNumber,tx:receipt.hash,owner:owner.address,issuer:issuer.address},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
