# Replay old bugs

The replay puts old bugs back and looks at whether the tests find them. It scores the bugs that the tests catch, not the number of tests. Ten bugs give a first impression, not a rate for all bugs.

1. Agree on the number of bugs, the time, and the tests that run. Run everything locally. The replay starts no CI run.
2. Choose about 10 fixes from the Git history: the newest ones in different parts of the product, each with one line about what broke. Search for `fix`, `revert`, `hotfix`, and `regression`. Say how you chose them.
3. Create one disposable worktree of the integration branch with `git worktree add --detach "$d/replay" origin/<integration branch>` in a directory from `mktemp -d`. Register its removal at once.
4. Run the selected tests once without a change. They must pass.
5. For each bug, undo only the product code of the fix. Keep the tests of today. If the code moved, port the change by hand. If the code is gone, drop the bug and say so.
6. Run the tests that the selection of the project chooses for this change. Record `caught` or `missed`, and the name of the failed test. A failure for another reason does not count.
7. For each missed bug, run the full suite, or the tests of that part. If they fail, the selection has a gap. If they pass, no test protects this behavior.
8. Restore the files before the next bug.
9. Remove the worktree with `git worktree remove`, and remove the directory.

Group the missed bugs by the mistake behind them, not by file. Send a selection gap to the findings of this audit. Send a missing test to `test-audit`, which chooses between a type, a lint rule, a property test, and an example test.

If a bug passes on the branch of today without your change, it is a live bug. Report it, and do not weaken the test.
