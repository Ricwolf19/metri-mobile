# Issue tracker

Specs, tickets and maps live in one of two places: **local markdown** in `.scratch/`, or **GitHub Issues**.
The dev picks, feature by feature.

## Ask the dev where it goes

Before writing the first spec, ticket or map of a feature, ask: **"Local markdown or GitHub Issues?"**

- Recommend **local** while the idea is still being shaped, or is not ready to be public.
- Recommend **GitHub** once it is settled and anyone may read it.

Write the answer as the `Tracker:` line of the feature's `state.md`. Don't ask again when that line exists, or
when the dev gave a path (local) or an issue number or link (GitHub). Moving a local feature to GitHub later is
the dev's word too: publish it, then change the line and link the issues in `state.md`.

## State that outlives a session

`.scratch/` stays out of git (by its own `.gitignore`) and holds one folder per feature, whichever tracker it uses:

```
.scratch/<feature-slug>/
├── state.md              where the work stands
├── spec.md               local tracker only
├── map.md                local tracker only, from /wayfinder
└── issues/<NN>-<slug>.md local tracker only, one ticket per file
```

**Starting:** list `.scratch/*/state.md` and read the one for this feature before anything else. It is what
earlier sessions settled, so build on it and don't ask those questions again.

**Working:** update `state.md` after every grilling round, before asking the next one, and whenever a spec, a
ticket or a decision changes. A session can end at any moment, and what isn't in the file is lost.

```markdown
# <Feature>

Tracker: local | github
Stage: grilling | spec | tickets | building | done
Updated: YYYY-MM-DD

## Decided

- <the decision>, because <why>.

## Open

- <each question still to settle, with the recommended answer>

## Next

- <the one thing the next session should do>

## Links

- <spec, tickets or issues, branch, ADRs, reports>
```

- A decision that passes the bar for an ADR gets one in `docs/adr`, and a new word goes in `GLOSSARY.md`. Both are
  committed. `state.md` links to them.
- `.scratch/` exists only in this checkout. A git worktree doesn't have it, so give a subagent working in one the
  absolute path to the main checkout's folder.

## Local markdown

- **Spec**: `.scratch/<feature-slug>/spec.md`.
- **Tickets**: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, blockers first.
- **Triage**: a `Status:` line near the top of the ticket, with a role from
  [`triage-labels.md`](triage-labels.md).
- **Blocking**: a `Blocked by: NN, NN` line under it.
- **Comments**: appended under a `## Comments` heading.
- **Close**: `Status: resolved`, with the commit or pull request that did it.

## GitHub Issues

**The repo is public, and so is every issue.** Write nothing that identifies a lifter, no credentials, and no
unannounced plan the owner hasn't agreed to publish. Account deletion never goes through an issue: it would show
the person's email.

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

### Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says…

- **"Publish to the issue tracker"**: ask as above if the feature has no `Tracker:` line, then create the file or
  the GitHub issue, and link it in `state.md`.
- **"Fetch the relevant ticket"**: a path is a local file; a number or a link is a GitHub issue.

## Wayfinding operations

Used by `/wayfinder`. **On local markdown**, the map is `.scratch/<effort>/map.md` and each child ticket a file in
`issues/`, with a `Type:` line (`research`/`prototype`/`grilling`/`task`) and a `Status:` line. The frontier is the
open, unblocked, unclaimed files, lowest number first. Claim with `Status: claimed`. Resolve with an `## Answer`
heading and `Status: resolved`, then add a pointer to the map's Decisions-so-far.

**On GitHub:** The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
