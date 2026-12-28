# Code signing: the choice, the costs and the rules

The release pipeline signs as soon as six `AZURE_*` secrets exist. Nothing is bought, so releases are unsigned. The owner wants it ("i dont' care about
putting it on the store, i just want it signed"). The owner's steps, one by one: [RELEASING.md](../RELEASING.md), "Code signing". Everything below was read
on 2026-12-05 from the pages under "Sources"; check prices again before paying.

## The choice: Azure Artifact Signing, Basic

US$9.99 a month, US$119.88 a year, plus tax. 5,000 signatures a month are included; a release uses about 11.

- **It does not remove the warning on day one.** A signed file still shows it "until reputation accumulates", with the publisher's name instead of "Unknown publisher". The
  reputation then carries over to later releases of the same signer. Unsigned, every release starts from zero.
- **What it fixes at once:** the name in the dialog and the file's properties, and Smart App Control on Windows 11, which blocks an unsigned app with no way past it.
- **The owner's legal name, city, state and country are on every signed file.** An individual cannot choose another name.

## What players see

| | Unsigned | Signed |
|---|---|---|
| SmartScreen on a browser download | "Windows protected your PC"; More info says Unknown publisher; Run anyway | The same box with the publisher's name while the reputation is new, then nothing |
| How long | "Unsigned files must build reputation anew with every update" | "it can take several weeks and hundreds of clean installs from a wide audience" |
| Smart App Control, when on | Blocked: "There is currently no way to bypass Smart App Control protection for individual apps" | Runs |
| Properties, Digital Signatures | No tab | The certificate, with the legal name |
| Automatic updates | No SmartScreen, because the updater does the download (inferred, not tested) | The same |

So the warning meets new players and those who reinstall by hand.

## The other options

Outside the Store every option builds reputation over time. EV certificates have not skipped SmartScreen since 2024.

| Option | Cost a year | Why not |
|---|---|---|
| Certum Open Source, cloud | EUR 49 | Needs an open-source project, and FSL is not such a licence. In CI only through unofficial tools |
| SSL.com OV or IV with eSigner | $129 + $240, and $1 for each signing over 20 a month | The cost grows with every release |
| SSL.com OV or IV with a YubiKey | $129 + $379 once | Every release signed by hand with a USB key |
| DigiCert OV or EV | $696 or $972 | Price |
| Sectigo OV or EV, on a token | from $536.25 on five years; resellers $150 to $300 | A token cannot sit in a hosted runner |
| SignPath Foundation | Free | Not before 2028: it needs an open-source licence on all parts, and the original code is FSL until it turns MIT ([LICENSING.md](../../../licenses/LICENSING.md)) |
| Microsoft Store (MSIX) | Free | A second build ([MS-STORE.md](../MS-STORE.md)), and the GitHub installer stays unsigned |

Since June 2023 a signing key must live on a token or in a hardware module. Since 2026-03-01 a certificate lasts at most 460 days.

## Azure in detail

- Individuals must be in the United States or Canada. An unsourced answer on Microsoft's forum says individual sign-up was paused at some point; the guide shows it as open. See that
  "Individual" is offered before paying for more than a month.
- It needs a paid subscription with a billing account of type Individual. The legal name and address there must match the photo ID.
- The identity check: a photo ID, a phone number, a live selfie, then a Verified ID in Microsoft Authenticator. Often minutes, plan for a few business days. It expires; Microsoft
  writes 60 days before.
- Billing starts when the account is created, a full month whatever the day.
- Certificates live 3 days and are renewed by the service, so every signature needs a timestamp to stay valid. The script adds it.
- To stop: delete the signing account and the identity check, then cancel the subscription. Files already signed stay valid.
- The original app was signed this way, under its author's name.

## The updater: phase 1 and phase 2

- **Phase 1, built: no `publisherName`.** SmartScreen and Smart App Control look at the signature only. The updater keeps today's check: HTTPS and the sha512 in `test.yml`.
  Installs from before signing take a signed release normally, and signing can stop later with no harm.
- **Phase 2, only on the owner's word: `publisherName` set.** Then an installed app refuses an update not signed by that name. It would stop someone with a stolen GitHub login
  from pushing an update, but not someone who can also edit workflows, because they can use the secrets.
  - On PCs where PowerShell answers nothing the check fails the download (about 330 such reports on the original app).
  - It must match the certificate exactly. `check-release-identity.mts`, `tests/communityIdentity.test.mts` and `tests/enginePackaging.test.mts` refuse it today and change with it.
  - **To turn it off again:** first ship a signed release without `publisherName`, wait until installs have it, then cancel. Skipping that strands every install.
- Electron's DLLs and koffi's `.node` file ship unsigned, and Smart App Control checks every DLL, so `signExts` adds `.dll` and `.node`.
- The hook counts every file as signed and skips in silence when the secrets are missing, so the workflow checks the signatures itself (`verify-signatures.ps1`).
- electron-builder's own `azureSignOptions` (26.18) still installs the old `TrustedSigning` module. Keep the hook.

## Questions for the owner

1. When to buy. The plan and the price are agreed; the Azure setup is about two hours.
2. Phase 2 later, or never?
3. A client secret (wired; it expires) or OIDC, which needs no secret, for the CI login?
4. Should the Apps list keep "Kaltinril" as publisher when the certificate shows the legal name? Default: keep.
5. How many players download each release? It decides whether the reputation builds in weeks or much longer.

## Sources

- Artifact Signing: [guide](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), [questions](https://learn.microsoft.com/en-us/azure/artifact-signing/faq),
  [integrations](https://learn.microsoft.com/en-us/azure/artifact-signing/how-to-signing-integrations), [prices](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/)
  (the figures: `https://prices.azure.com/api/retail/prices?$filter=serviceName%20eq%20'Trusted%20Signing'`), [GitHub action](https://github.com/Azure/artifact-signing-action),
  [PowerShell module](https://www.powershellgallery.com/packages/ArtifactSigning/), [the paused sign-up](https://learn.microsoft.com/en-us/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident).
- [SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation),
  [signing options](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options),
  [Smart App Control](https://support.microsoft.com/en-us/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003),
  [best practices](https://textslashplain.com/2024/11/15/best-practices-for-smartscreen-apprep/), [460 days](https://cabforum.org/2025/11/17/ballot-csc-31-maximum-validity-reduction).
- [electron-builder](https://www.electron.build/v26/docs/features/code-signing/code-signing-win), [Certum](https://shop.certum.eu/open-source-code-signing-on-simplysign.html),
  [SSL.com](https://www.ssl.com/certificates/code-signing/buy/) and [eSigner](https://www.ssl.com/guide/esigner-pricing-for-code-signing/),
  [DigiCert](https://www.digicert.com/signing/code-signing-certificates), [Sectigo](https://www.sectigo.com/ssl-certificates-tls/code-signing), [SignPath](https://signpath.org/terms),
  [Microsoft Store](https://learn.microsoft.com/en-us/windows/apps/publish/faq/get-started-with-the-microsoft-store).
