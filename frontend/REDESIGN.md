# BlindFill frontend audit and feasibility

The baseline production build passed with React 19, strict TypeScript, Vite 8 and Tailwind 4. The original flow lacked a 401 reset and kept approval after answer changes. The old prefill action silently discarded additional checkbox selections.

## Template review

All adopted patterns use original React components, native HTML controls and the existing API. They work with the current TypeScript, Tailwind and Vite configuration. The only new runtime packages are locally bundled Inter and Lucide. No template scripts, external authentication providers, remote fonts or analytics run in the browser.

| Reference | Source and compatibility | Adaptation and privacy checks |
| --- | --- | --- |
| [Login-05](https://ui.shadcn.com/blocks/login) | [MIT](https://github.com/shadcn-ui/ui), React. The email layout needs no shadcn CLI or framework runtime here. | One labelled email input, compact mobile illustration and existing auth/start endpoint. |
| [21st.dev OTP](https://21st.dev/@uvain/components/auth-forms-signin-signup) | Source, terms, dependencies, responsiveness and accessibility unverified. | Original numeric input supports paste, autofill and 4–8 digits. The code goes only to auth/verify. |
| [Profile](https://hyperui.dev/components/application/form-layouts/) | HyperUI | One column on phones, labelled groups, no profile retrieval, clear on save. |
| [Steps](https://hyperui.dev/components/application/steps/) | HyperUI | Keyboard buttons with current-step semantics. Labels stack on phones. |
| [Permissions](https://hyperui.dev/components/application/checkboxes/) | HyperUI | Wrapping scope descriptions and explicit grant and revoke actions. No assumed grant state. |
| [Mebius review](https://www.mebius.design/freebies/forms/new-project) | Source, terms, dependencies, responsiveness and accessibility unverified. | Original single-column review with labelled fields, optional manual overrides and fresh consent after edits. |
| [Badges](https://hyperui.dev/components/application/badges/) | HyperUI | Text, lock and colour identify sealed key names. No values in markup. |
| [Stats](https://hyperui.dev/components/application/stats/) | HyperUI | Semantic definition list in two or three columns. Only API counts appear. |

[HyperUI](https://github.com/markmead/hyperui) publishes MIT-licensed Tailwind v4 HTML patterns. The [index](https://hyperui.dev/llms.txt) was readable. The [full export](https://hyperui.dev/llms-full.txt) was unavailable. The patterns require no additional runtime when expressed in JSX.

## Verification and limits

- Production build passed before and after changes. Headless Chrome ran the flow at 360, 390, 768, 1280 and 1440 CSS pixels with API interception isolated to the test process. Checks included overflow, input size, profile clearing, request bodies, approval reset, rejected results, manual mapping fallback, prefill, navigation, session expiry and a marker check in storage, console and network requests.
- The real local server returned 200 for stats, 401 for an unsigned profile request, 400 for an invalid email and 404 for an unknown pending sign-in. Live OTP, sealing, delegation, model mapping and Google delivery remain unverified.
- The prefill API takes one string per entry. To support multiple checkbox options in links, accept arrays and append each option as a repeated query parameter in the backend. The current UI tells users to add remaining options on Google.
- The contract classifies HTTP 200 as submitted. A future contract change should distinguish confirmation pages from validation errors. Verify with an owned test form before relying on this signal.
- Configure the real backend destination in vercel.json before deployment.
