# Scripts

| Script                                       | Command                  | Purpose                                                     |
| -------------------------------------------- | ------------------------ | ----------------------------------------------------------- |
| [buildIcons](buildIcons/AGENTS.md)           | `yarn buildIcons`        | Rebuild custom icon font from SVGs                          |
| [sortI18n](sortI18n/AGENTS.md)               | `yarn sortI18n`          | Sort i18n JSON keys to match fallback language              |
| [organizeImports](organizeImports/AGENTS.md) | `yarn organizeImports`   | Organize import statements into external/internal blocks    |
| checkTestCommands                            | `yarn checkTestCommands` | Check that only a test build's bundle has the test commands |

`android-signing.sh` keeps the key that signs the builds in the system keychain, see _Signing_ in the main `AGENTS.md`.
`AndroidKeystore.java` is its helper.
