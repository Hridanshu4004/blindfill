// One-off BlindFill setup on testnet. Run from backend/:
//   npx tsx --env-file=../my-t3n-app/.env src/setup.ts --register --save-test-profile --grant --keys
// Each step is guarded so re-running never registers or funds twice by accident.
import { appendFileSync, readFileSync } from "node:fs";
import { fanOutGrant, toBaseUnits, formatTokens, type BoundGrant } from "@terminal3/t3n-sdk";
import { devSession, contractVersion, agentInvoke, CONTRACT_TAIL } from "./t3.js";

const ENV_FILE = "../my-t3n-app/.env";
const WASM = "../contract/target/wasm32-wasip2/release/blindfill_contract.wasm";
const VERSION = process.env.BF_VERSION ?? "0.1.0";
const arg = (f: string) => process.argv.includes(f);

const { t3n, tenant, tenantDid, contractName } = await devSession();
console.log("tenant:", tenantDid, "| contract:", contractName);

// New version of the already-registered contract (BF_VERSION, e.g. 0.2.0). Guarded per version.
if (arg("--register-version")) {
  const v = process.env.BF_VERSION;
  const flag = `BF_REGISTERED_${String(v).replace(/\W/g, "_")}`;
  if (!v || !process.env.BF_CONTRACT_ID) throw new Error("need BF_VERSION and an existing BF_CONTRACT_ID");
  if (process.env[flag]) console.log("already registered", v, "id", process.env[flag]);
  else {
    const { contract_id } = await tenant.contracts.register({ tail: CONTRACT_TAIL, version: v, wasm: readFileSync(WASM) });
    appendFileSync(ENV_FILE, `${flag}=${contract_id}\n`);
    console.log("registered", contractName, v, "id", contract_id, "| previous id", process.env.BF_CONTRACT_ID);
    if (String(contract_id) !== String(process.env.BF_CONTRACT_ID)) {
      const prev = Object.entries(process.env).filter(([k]) => k.startsWith("BF_REGISTERED_")).map(([, v]) => Number(v));
      const ids = [...new Set([Number(process.env.BF_CONTRACT_ID), ...prev, Number(contract_id)])];
      await tenant.maps.update("profiles", { writers: { only: ids }, readers: { only: ids } });
      console.log("map profiles ACL now", ids.join(","));
    }
  }
}

if (arg("--register")) {
  if (process.env.BF_CONTRACT_ID) {
    console.log("already registered: BF_CONTRACT_ID", process.env.BF_CONTRACT_ID);
  } else {
    const { contract_id } = await tenant.contracts.register({ tail: CONTRACT_TAIL, version: VERSION, wasm: readFileSync(WASM) });
    appendFileSync(ENV_FILE, `BF_CONTRACT_ID=${contract_id}\nBF_CONTRACT_NAME=${contractName}\n`);
    console.log("registered", contractName, "id", contract_id);
    const acl = { writers: { only: [contract_id] }, readers: { only: [contract_id] } };
    try {
      await tenant.maps.create({ tail: "profiles", visibility: "private", ...acl });
      console.log("created private map profiles (contract-only)");
    } catch (err) {
      if (!/already.?exists/i.test(String((err as Error).message))) throw err;
      await tenant.maps.update("profiles", acl);
      console.log("map profiles existed; ACL moved to contract", contract_id);
    }
  }
}

const version = await contractVersion(contractName);

if (arg("--save-test-profile")) {
  // FICTIONAL test data, sealed as the tenant acting as its own test user.
  const out = await t3n.executeAndDecode({
    contract_id: contractName, contract_version: version, function_name: "save-profile",
    input: { full_name: "Test Student", roll_no: "TEST0001", branch: "CSE", cgpa: "8.50", email: "test.student@example.com" },
  });
  console.log("save-profile:", out);
}

if (arg("--grant")) {
  await t3n.updateMemberDelegation(
    fanOutGrant<BoundGrant>(
      { grantee: process.env.AGENT_DID!, contract_id: contractName, scopes: [], allowed_hosts: ["docs.google.com"] },
      ["save-profile", "forget-profile", "profile-keys", "fill-form"],
    ),
  );
  console.log("granted agent save-profile, forget-profile, profile-keys, fill-form; egress docs.google.com only");
}

const fundIdx = process.argv.indexOf("--fund");
if (fundIdx > 0) {
  const n = Number(process.argv[fundIdx + 1]);
  if (!(n > 0 && n <= 500)) throw new Error("--fund <1..500>");
  await t3n.fundAgent(process.env.AGENT_DID!, toBaseUnits(n));
  appendFileSync(ENV_FILE, `# funded agent ${n} credits at ${new Date().toISOString()}\n`);
  console.log(`funded agent ${n} credits`);
}

if (arg("--keys")) {
  console.log("profile-keys (as agent):", JSON.stringify(await agentInvoke(contractName, "profile-keys", tenantDid, {})));
}

if (arg("--balance")) console.log("balance:", formatTokens((await t3n.getBalance()).available));
