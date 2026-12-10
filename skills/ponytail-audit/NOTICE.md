Source: DietrichGebert/ponytail, tag v5.3.3, revision 7801d061243d7b753bad0e0b3c057cd250b11755.
Only skill text and the upstream MIT license are included. No plugin hooks are installed.
Toolkit change: `disable-model-invocation: true` and an explicit-request note in the description. The skill runs only on explicit request, because the native `/code-review` covers automatic reviews.
Toolkit change: the last line of `SKILL.md` points to `toolkit-additions.md`. That file is Toolkit text, not upstream text. It adds a search for rules without enforcement, four failure cases, and a migration note in the Fix part. When you update from upstream, keep the file and add the pointer line again.
