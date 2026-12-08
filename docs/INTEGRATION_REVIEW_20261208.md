# Frontend integration review candidate — not deployable

This source branch cherry-picks the bilingual delivery-location, browser-tab branding and release-evidence changes from reviewed feature branches. Dependency updates remain separate. It is based on verified `origin/main` commit `7cc3b29464b767911972cf717a4f425e08775414` and has not been merged or deployed.

The location fixture agrees with the companion API candidate. Kamboul and Ta Khmao are priced by the API at $2.00 (8,000 KHR at 4,000 KHR/USD). The interface uses USD. Location and address changes trigger fresh quotes. Switching language clears geography to prevent an incorrect translation from independently sorted lists; stable bilingual location identifiers remain follow-up work.

The Firebase preflight pins a historical reviewed frontend checkpoint. The integrated site is intentionally refused until its changed assets receive review and a separately authorized release process updates the pin. The offline ancestry test has one expected failure on this combined branch because it expects the pinned preview tree to pass; do not bypass the guard merely to make the test green. The release gates depend on a reviewed API candidate, build metadata and matching Firebase/nginx trees.

Public Firebase responses, mounted nginx assets and the historic review release have differing hashes. The currently running API contains source changes absent from the main-based candidate. Reconcile production source and deployment provenance, establish rollback/backup and migration prerequisites, and run end-to-end candidate tests before seeking any deployment authorization.
