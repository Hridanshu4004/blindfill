# Credits

## Idea
- **Sidekick.ai** (https://github.com/heemankv/Sidekick.ai, GPL-3.0): the original idea of an AI agent that
  fills forms from a profile the user controls. BlindFill reuses the idea only. No Sidekick.ai code is copied
  into this repository. (Sidekick.ai filled forms with Selenium and sent values to the LLM; BlindFill does
  neither.)

## Code
- **agent-vault-starter** (https://github.com/Terminal-3/agent-vault-starter, Apache-2.0): the `contract/`
  crate layout, build profile, vendored host WIT packages and the caller-key pattern are derived from it.
  Its LICENSE and NOTICE are kept in `contract/`. Changed files are marked as modified.
- **z-tenant-flight** (https://github.com/Terminal-3/z-tenant-flight): pattern for outbound HTTP from a
  TEE contract with a customer-sealed record and per-host egress grants.
- **@terminal3/t3n-sdk** (MIT): Terminal 3 SDK.

## Frontend
- Original React components with layout references from [shadcn/ui](https://ui.shadcn.com/blocks/login) and [HyperUI](https://hyperui.dev/).
- Inter by the Inter Project Authors (SIL OFL 1.1) and Lucide icons (ISC and MIT). License texts ship in frontend/public/licenses/.
