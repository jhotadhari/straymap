# Scripts

| Script                                       | Command                  | Purpose                                                                |
| -------------------------------------------- | ------------------------ | ---------------------------------------------------------------------- |
| onlineAccessTable                            | `yarn onlineAccessTable` | Write the table of online access into PRIVACY.md                       |
| downloadSources                              | `yarn downloadSources`   | Read the download servers, check the links, write the lists of the app |
| [buildIcons](buildIcons/AGENTS.md)           | `yarn buildIcons`        | Rebuild custom icon font from SVGs                                     |
| [sortI18n](sortI18n/AGENTS.md)               | `yarn sortI18n`          | Sort i18n JSON keys to match fallback language                         |
| [organizeImports](organizeImports/AGENTS.md) | `yarn organizeImports`   | Organize import statements into external/internal blocks               |
| checkTestCommands                            | `yarn checkTestCommands` | Check that only a test build's bundle has the test commands            |
| checkPackages                                | `yarn checkPackages`     | Stop a release with local or mismatched packages                       |

`android-signing.sh` keeps the key that signs the builds in the system keychain, see _Signing_ in the main `AGENTS.md`.
`AndroidKeystore.java` is its helper.
