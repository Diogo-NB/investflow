# Changelog

## [2.0.0](https://github.com/Diogo-NB/investflow/compare/v1.2.0...v2.0.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* store own terms with the simulation ([#56](https://github.com/Diogo-NB/investflow/issues/56))
* replace users' curves with index forecasts ([#55](https://github.com/Diogo-NB/investflow/issues/55))

### Features

* follow the market forecast in the CDI and SELIC curves ([#50](https://github.com/Diogo-NB/investflow/issues/50)) ([2f8ef00](https://github.com/Diogo-NB/investflow/commit/2f8ef00d802e4deeb22f888fc5495eb35632d5a0))
* replace users' curves with index forecasts ([#55](https://github.com/Diogo-NB/investflow/issues/55)) ([881488e](https://github.com/Diogo-NB/investflow/commit/881488ec15cab26284aedcaf340f78360c4a696f))
* run post-migration scripts in the deploy ([#53](https://github.com/Diogo-NB/investflow/issues/53)) ([086cc59](https://github.com/Diogo-NB/investflow/commit/086cc5960b88d7c128fa7c5540fcd904c45f8f38))
* show monthly balances and monthly index values as bars ([#47](https://github.com/Diogo-NB/investflow/issues/47)) ([9400fc1](https://github.com/Diogo-NB/investflow/commit/9400fc18883e7f49c91b9e85b5668deaf6f580fb))
* simulate Tesouro Direto bonds ([#49](https://github.com/Diogo-NB/investflow/issues/49)) ([dce7574](https://github.com/Diogo-NB/investflow/commit/dce7574d832436981c3dda9753d49da99658faae))
* simulate with the market's or the user's index forecast ([#54](https://github.com/Diogo-NB/investflow/issues/54)) ([b4ef4f4](https://github.com/Diogo-NB/investflow/commit/b4ef4f42c2fd7e9ff9bcac01f73f1c058fe56690))
* store own terms with the simulation ([#56](https://github.com/Diogo-NB/investflow/issues/56)) ([10efc2b](https://github.com/Diogo-NB/investflow/commit/10efc2bdf378a401bf6898dfd484949bb778e471))

## [1.2.0](https://github.com/Diogo-NB/investflow/compare/v1.1.0...v1.2.0) (2026-12-24)


### Features

* follow the market forecast after the last published IPCA ([#41](https://github.com/Diogo-NB/investflow/issues/41)) ([7e18ae7](https://github.com/Diogo-NB/investflow/commit/7e18ae73539b8545a3451be48483b45f61f66149))
* show a simulation's balances by month, no longer by day ([#45](https://github.com/Diogo-NB/investflow/issues/45)) ([8472eba](https://github.com/Diogo-NB/investflow/commit/8472eba8f37783254f5993513d47d190bcc7b725))
* simulate titles that pay the CDI, the SELIC, or the IPCA plus a rate ([#42](https://github.com/Diogo-NB/investflow/issues/42)) ([c9efe14](https://github.com/Diogo-NB/investflow/commit/c9efe147c91ed0d45e6438999b5b4d70a47d676a))

## [1.1.0](https://github.com/Diogo-NB/investflow/compare/v1.0.0...v1.1.0) (2026-12-24)


### Features

* import the dollar and show index changes and history ([#36](https://github.com/Diogo-NB/investflow/issues/36)) ([eaebdd1](https://github.com/Diogo-NB/investflow/commit/eaebdd1c14f2f1c5fb66f3e14bcdf0e8c1e035ac))
* import the IPCA and keep its system curve up to date ([#40](https://github.com/Diogo-NB/investflow/issues/40)) ([1316da5](https://github.com/Diogo-NB/investflow/commit/1316da55be8572c0b154dafaeb1ed60c019b1562))


### Bug Fixes

* **investment-simulator:** tax LCI and LCA earnings from 2027 ([#37](https://github.com/Diogo-NB/investflow/issues/37)) ([de84cd6](https://github.com/Diogo-NB/investflow/commit/de84cd66b67398d368f3fa6011b4d71430215dc6))

## [1.0.0](https://github.com/Diogo-NB/investflow/compare/v0.7.0...v1.0.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* Node.js 24.9 or later is required.

### Features

* **infra:** alarm on dead-letter queues and add a homolog stack ([#25](https://github.com/Diogo-NB/investflow/issues/25)) ([47c4bed](https://github.com/Diogo-NB/investflow/commit/47c4bed07d2dfe3134ea63e5bfc17a0bede0d9cf))
* **mcp:** add an MCP server with sign-in and simulation options ([#27](https://github.com/Diogo-NB/investflow/issues/27)) ([f19aafc](https://github.com/Diogo-NB/investflow/commit/f19aafc11f99afc5c547e2dac668c3faa5ff394b))
* **mcp:** add the curve tools and show results of deleted offers as outdated ([#31](https://github.com/Diogo-NB/investflow/issues/31)) ([fef8d2b](https://github.com/Diogo-NB/investflow/commit/fef8d2b91ac64618760f439b681995d382f38390))
* **mcp:** add the simulation, offer, and index value tools ([#30](https://github.com/Diogo-NB/investflow/issues/30)) ([e011657](https://github.com/Diogo-NB/investflow/commit/e011657ee4c44718bba0f7670c8e4af937bd689e))
* **mcp:** deploy the MCP server to production ([#33](https://github.com/Diogo-NB/investflow/issues/33)) ([da309d3](https://github.com/Diogo-NB/investflow/commit/da309d3767629ecd625379b3d5eab45afdb9613a))
* **mcp:** simulate terms without an offer and manage investment plans ([#32](https://github.com/Diogo-NB/investflow/issues/32)) ([7c77c73](https://github.com/Diogo-NB/investflow/commit/7c77c737ad6cd4abc07e1b8760a7e3eb0d7f4e22))
* upgrade to NestJS 12 and Node.js 24 ([#28](https://github.com/Diogo-NB/investflow/issues/28)) ([aa7edc5](https://github.com/Diogo-NB/investflow/commit/aa7edc50e63827b8455a57c5c6850997fdd49278))


### Bug Fixes

* **simulator:** show results as outdated once their offer or curve is deleted ([fef8d2b](https://github.com/Diogo-NB/investflow/commit/fef8d2b91ac64618760f439b681995d382f38390))

## [0.7.0](https://github.com/Diogo-NB/investflow/compare/v0.6.0...v0.7.0) (2026-11-05)


### Features

* import and store the target SELIC ([#22](https://github.com/Diogo-NB/investflow/issues/22)) ([c2f39c1](https://github.com/Diogo-NB/investflow/commit/c2f39c1505ddf91925cb6003028ae314d8109748))
* show the latest published index values ([#23](https://github.com/Diogo-NB/investflow/issues/23)) ([d6b8c8a](https://github.com/Diogo-NB/investflow/commit/d6b8c8ab1fe9eefcf9b5262475f59fa8edd34ba4))


### Bug Fixes

* stop recalculating simulations when an import only extends a curve ([#20](https://github.com/Diogo-NB/investflow/issues/20)) ([ca7e7c4](https://github.com/Diogo-NB/investflow/commit/ca7e7c42f16c2b5f1825d9444887f2be0db1e190))

## [0.6.0](https://github.com/Diogo-NB/investflow/compare/v0.5.0...v0.6.0) (2026-11-04)


### Features

* import CDI and SELIC values from the Banco Central ([#18](https://github.com/Diogo-NB/investflow/issues/18)) ([f2f6796](https://github.com/Diogo-NB/investflow/commit/f2f67965c978a2e9e44eb5fb2ceb178070260dab))

## [0.5.0](https://github.com/Diogo-NB/investflow/compare/v0.4.0...v0.5.0) (2026-11-03)


### Features

* add one-off load of BCB system curves ([#15](https://github.com/Diogo-NB/investflow/issues/15)) ([5075756](https://github.com/Diogo-NB/investflow/commit/5075756ef1cbeeff267e1f530e9404bb30e754b6))

## [0.4.0](https://github.com/Diogo-NB/investflow/compare/v0.3.0...v0.4.0) (2026-11-03)


### Features

* log the event flow at a configurable level ([#12](https://github.com/Diogo-NB/investflow/issues/12)) ([d1adee1](https://github.com/Diogo-NB/investflow/commit/d1adee10f680deb96f4b9513c8d939acacb91046))
* turn the home into a simulation workspace ([#10](https://github.com/Diogo-NB/investflow/issues/10)) ([f30285f](https://github.com/Diogo-NB/investflow/commit/f30285fbf6a17f9e0f34353f3740b8b5f6ce9257))

## [0.3.0](https://github.com/Diogo-NB/investflow/compare/v0.2.0...v0.3.0) (2026-11-03)


### Features

* back off the outbox poller when idle and wake it from the relay ([#9](https://github.com/Diogo-NB/investflow/issues/9)) ([8f80f79](https://github.com/Diogo-NB/investflow/commit/8f80f79cda074b0f7364ca4f3b3a8826b9165fcc))
* give simulations their own terms as simulation-scoped offers ([#6](https://github.com/Diogo-NB/investflow/issues/6)) ([dd2b98b](https://github.com/Diogo-NB/investflow/commit/dd2b98b7e232a47926869f5663cdf19f8b04ba7c))
* validate each capability's environment variables at startup ([#8](https://github.com/Diogo-NB/investflow/issues/8)) ([b0ac9f0](https://github.com/Diogo-NB/investflow/commit/b0ac9f09288a80e2ca378892445e092fa6fad33d))

## [0.2.0](https://github.com/Diogo-NB/investflow/compare/v0.1.0...v0.2.0) (2026-10-31)


### Features

* release through pull requests and Release Please ([#4](https://github.com/Diogo-NB/investflow/issues/4)) ([95e621f](https://github.com/Diogo-NB/investflow/commit/95e621f9522156f9753f9c814ddc05fca33f2197))
