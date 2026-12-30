# DokuWiki plugin: codeenhancement

Adds a small toolbar to every `<code>` and `<file>` block:

* **Copy**: copies the block's content to the clipboard (a checkmark shows it worked)
* **Line numbers**: off by default; click to show or hide them. Long lines then
  scroll horizontally instead of wrapping, so each number matches one source line.
  Blocks already numbered by GeSHi (`[enable_line_numbers]`) get only the copy button.

DokuWiki's own copy button (added in recent releases) is hidden inside enhanced blocks.

* JavaScript + CSS only, no PHP
* Made for the [Bootstrap3 template](https://www.dokuwiki.org/template:bootstrap3), works with others too
* Uses `navigator.clipboard` and falls back to `execCommand('copy')` on non-HTTPS sites

## Installation

Copy this folder to `lib/plugins/codeenhancement/` in your DokuWiki installation.
Then purge the cache, for example by opening any page with `?purge=true`.

## License

GPL 2 (see [LICENSE](LICENSE)), like DokuWiki itself.
