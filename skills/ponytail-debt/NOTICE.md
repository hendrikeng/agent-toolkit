Source: DietrichGebert/ponytail, tag v5.4.0, revision 4b36f09c2754e7663f93afe1ee8b79b684e59356.
Only skill text and the upstream MIT license are included. No plugin hooks are installed.
Toolkit change: read each hit in context, and exclude string literals and documentation examples that describe the convention.
The scan reads the new `shortcut:` markers and the older `ponytail:` markers.
Toolkit change: the skill runs only on explicit request (`disable-model-invocation: true`), the same as `ponytail-review` and `ponytail-audit`.
