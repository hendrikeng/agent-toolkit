Source: DietrichGebert/ponytail, tag v5.4.0, revision 4b36f09c2754e7663f93afe1ee8b79b684e59356.
Only skill text and the upstream MIT license are included. No plugin hooks are installed.
Toolkit change: `disable-model-invocation: true` and an explicit-request note in the description. The skill runs only on explicit request, because the native `/code-review` covers automatic reviews.
Toolkit change: the last line of `SKILL.md` points to `toolkit-additions.md`. That file is Toolkit text, not upstream text. It adds a search for rules without enforcement, four failure cases, a migration note in the Fix part, and rules for dead code. When you update from upstream, keep the file and add the pointer line again.
