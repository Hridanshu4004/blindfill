// Terminal 3 connection for the BlindFill backend. Testnet only.
// Patterns follow the T3 Get Started guide (run and verified in my-t3n-app/quickstart.ts).
import {
  T3nClient, TenantClient, setEnvironment, loadWasmComponent, resolveTrustAnchor,
  eth_get_address, metamask_sign, createEthAuthInput, getNodeUrl, getContractVersion, invoke,
} from "@terminal3/t3n-sdk";

setEnvironment("testnet");

export const CONTRACT_TAIL = "blindfill";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

/** Developer (tenant/org admin) session, signed with T3N_API_KEY. */
export async function devSession() {
  const key = need("T3N_API_KEY");
  const wasmComponent = await loadWasmComponent();
  const address = eth_get_address(key);
  const t3n = new T3nClient({
    trustAnchor: await resolveTrustAnchor("testnet"),
    wasmComponent,
    handlers: { EthSign: metamask_sign(address, undefined, key) },
  });
  await t3n.handshake();
  const tenantDid = (await t3n.authenticate(createEthAuthInput(address))).value;
  const tenant = new TenantClient({ t3n, baseUrl: getNodeUrl(), tenantDid });
  const contractName = `z:${tenantDid.slice("did:t3n:".length)}:${CONTRACT_TAIL}`;
  return { t3n, tenant, tenantDid, contractName };
}

export async function contractVersion(contractName: string) {
  return getContractVersion(getNodeUrl(), contractName);
}

/** Agent call, billed to the agent. With userDid: on behalf of a user who granted it on T3.
 *  Without: a direct agent call (contract v0.4.0 reads the student from the input). */
export async function agentInvoke(contractName: string, fn: string, userDid: string | undefined, input: unknown) {
  return invoke({
    baseUrl: getNodeUrl(),
    apiKey: need("AGENT_API_KEY"),
    request: {
      contract_id: contractName,
      contract_version: await contractVersion(contractName),
      function_name: fn,
      ...(userDid ? { pii_did: userDid } : {}),
      input,
    },
  });
}
