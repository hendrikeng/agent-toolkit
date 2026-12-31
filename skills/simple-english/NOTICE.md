# Attribution

Vendored from [`AminBlg/SimpleEnglish`](https://github.com/AminBlg/SimpleEnglish),
skill `simple-english` version 3.0.3, at revision
`1f90ffd6eb1de9f43b7e577c7eeeb89b38610639`.

Version 3.0.3 changes only the version number of the skill, so the Toolkit text did
not change. The copy before it was version 3.0.2, at revision
`01c43f690f33631d788e0af3055c1c07d5974128`.

The previous Toolkit copies were version 2.1.2, at revision
`300432a9e4c473229a7049ab61b8ca2522d9214c`, and version 1.2.0, at revision
`59bf6702197a5aadc96d197ea17f290d8d50dcd3`.

The upstream skill is MIT licensed. See `LICENSE` in this directory. The
license text did not change between these revisions.

The four vendored files in `references/` are upstream copies. The only change is one
removed blank line at the end of `references/rule-catalog.md`. The Toolkit vendors
only `SKILL.md` and `references/`. It does not install the upstream hooks,
linters, evals, plugins, output styles, prompts, or tools.

The Toolkit also does not copy the levels of version 3 (lite, full, ultra):
the `Levels` section, `references/level-full.md`, `references/level-ultra.md`,
and `scripts/`. The full level gets text samples from the network, and the ultra
level starts more agents. The Toolkit uses the text that upstream calls lite.

Toolkit changes to the upstream `SKILL.md`:

- The description also triggers automatically when an agent creates, edits,
  reviews, or audits Markdown documentation: README.md, AGENTS.md, CLAUDE.md,
  SKILL.md, and Markdown prompt files. It also names an explicit Simple
  English request and check work. The upstream sentence about the reply moved
  out of the description.
- The Document section starts with one line that tells the agent to read the
  full skill for Markdown documentation work. The shared Toolkit startup
  guidance gives the same instruction.
- The reply register applies only when the user asks for a Simple English or
  plain-English reply. Upstream applies it to every chat reply. In the
  Toolkit, the `caveman` skill sets the register of replies to the human user,
  and Simple English applies to persisted documentation. Two reply registers
  conflict, so `caveman` wins unless the user asks for a Simple English
  reply.
- The self-check of a reply and the Modes section name the same condition.
- The Modes section says which catalog rules a Plain check does not report.
  Upstream 3.0.2 relaxed these rules for writing, but its catalog still has
  them.
- The Limits section keeps the trademark notice from upstream 1.2.0. ASD and
  STEMG do not endorse the skill, and ASD-STE100 is a registered trademark of
  ASD.

Toolkit changes from 1.2.0 that the update to 2.1.2 dropped:

- The short `SKILL.md` with the full catalog in `references/rules.md`.
  Upstream 2.x now has the same split, with the catalog in
  `references/rule-catalog.md`.
- `references/checklist.md`. Upstream removed it in 2.0.1, because its content
  repeated the self-check and the catalog.
- The mode name "pragmatic". The Toolkit now uses the upstream names: Plain is
  the default, and Strict is an opt-in overlay for documents.
