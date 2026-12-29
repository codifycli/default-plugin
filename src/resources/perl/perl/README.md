# perl

[Perl](https://www.perl.org) is a scripting language for text processing and system administration. macOS and most Linux distributions include one, since many system scripts are written in it. CPAN has its libraries.

This resource makes sure a Perl that fits is installed. Without a version, the Perl your system ships counts, so it usually does nothing. Ask for a release when a project needs a newer Perl than the system's.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `perl -e 'print $^V'` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `perl`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g perl@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "perl", "version": "5.40" }
]
```

`version` takes a release (`5.40`, or a partial one) or a keyword. `current`, the default, accepts any Perl and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=5.40` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall perl` lists the Perl versions in mise, and you pick the ones to remove. The system's Perl is never touched.

## Notes

- `perl` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- macOS ships a real Perl in `/usr/bin`, so it counts even without the Xcode Command Line Tools.
- mise builds Perl from source, which takes several minutes.
