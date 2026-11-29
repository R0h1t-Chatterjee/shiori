# SHIORI — Contributor Handbook

**栞 | Engineering & Collaboration Guidelines**

This document defines how every SHIORI team member should organize, develop, review and contribute code to our shared repository.

---

## 01. Getting Started

Every developer must use their own GitHub account and Git identity.

Configure Git on your computer:

```bash
git config --global user.name "Your Name"
git config --global user.email "YOUR_GITHUB_EMAIL"
```

Clone the SHIORI repository once:

```bash
git clone REPOSITORY_URL
cd shiori
code .
```

Replace REPOSITORY_URL with the actual SHIORI repository URL.

All members work within the same repository. Forking is not required.

---

## 02. Understanding GitHub Projects

Navigate to:

**Repository → Projects → SHIORI — Development**

The project board is our central development tracker.

| Status      | Meaning                        |
| ----------- | ------------------------------ |
| Backlog     | Proposed work for the future   |
| Todo        | Confirmed work ready to begin  |
| In progress | Currently being developed      |
| In review   | Implementation awaiting review |
| Done        | Reviewed, merged and completed |

### Important Rules

- Check the board before starting development.
- Work on assigned issues.
- Avoid duplicating another member's work.
- Keep your task status updated.
- Never move unfinished work to Done.

Moving an issue to Done may automatically close it.

---

## 03. Project Views

Different views help organize the same development tasks.

| View              | Purpose                     |
| ----------------- | --------------------------- |
| Development Board | Overall project progress    |
| My Tasks          | Your assigned work          |
| Backend           | Java and Spring Boot tasks  |
| Frontend          | React and UI tasks          |
| Database          | MySQL tasks                 |
| AI & Intelligence | Recommendation and AI tasks |
| Review Queue      | Work awaiting review        |

Use the project filter bar to find specific tasks:

| Filter                     | Result                |
| -------------------------- | --------------------- |
| `assignee:@me`             | Your assigned tasks   |
| `label:backend`            | Backend tasks         |
| `label:frontend`           | Frontend tasks        |
| `label:database`           | Database tasks        |
| `label:ai`                 | AI-related tasks      |
| `status:"In review"`       | Tasks awaiting review |
| `assignee:@me status:todo` | Your upcoming tasks   |

Views display the same issues. Do not create duplicate issues for different views.

---

## 04. Creating an Issue

Every meaningful development task should have a GitHub Issue.

Navigate to:

**Repository → Issues → New issue**

Configure the following:

- **Title:** Clear description of the task.
- **Description:** Objective, requirements and expected result.
- **Type:** Task, Feature or Bug.
- **Assignee:** Responsible developer.
- **Labels:** Relevant development categories.
- **Status:** Backlog or Todo.
- **Project:** SHIORI — Development, if not automatically added.

### Issue Types

| Type    | Usage                                      |
| ------- | ------------------------------------------ |
| Task    | Configuration or specific development work |
| Feature | New application functionality              |
| Bug     | Unexpected behaviour or software defect    |

### Example

**Title:** Implement user registration API

**Objective:** Allow new users to register through the backend.

**Requirements:**

- Validate registration input.
- Hash user passwords.
- Store account information in MySQL.
- Return appropriate HTTP responses.
- Test the endpoint using Postman.

**Acceptance Criteria:** Valid users can register successfully, while duplicate emails and invalid requests are rejected.

**Labels:** backend, database, security

---

## 05. Using Labels

Apply relevant labels to both issues and pull requests.

| Label         | Usage                                    |
| ------------- | ---------------------------------------- |
| backend       | Java, Spring Boot and server-side logic  |
| frontend      | React, components and interface          |
| database      | MySQL, schema and queries                |
| ai            | AI integration and recommendation logic  |
| api           | REST APIs and external integrations      |
| testing       | Postman and automated testing            |
| payment       | Simulated payment functionality          |
| security      | Authentication and application security  |
| setup         | Project configuration and initialization |
| documentation | Technical documentation                  |
| bug           | Software defects                         |
| enhancement   | Improvements to existing functionality   |

Multiple labels can be applied when appropriate.

Do not create labels for individual developers or task statuses. Use assignees and the project Status field instead.

---

## 06. Branching Strategy

The `main` branch contains the stable application.

Never develop directly on main.

Create a separate branch for each meaningful issue.

### Branch Naming

| Prefix    | Purpose               |
| --------- | --------------------- |
| feature/  | New functionality     |
| fix/      | Bug fixes             |
| docs/     | Documentation         |
| chore/    | Setup and maintenance |
| refactor/ | Code restructuring    |
| test/     | Testing improvements  |

Include the issue number wherever possible.

Examples:

- `feature/12-user-registration`
- `feature/15-movie-catalogue`
- `fix/21-login-validation`
- `docs/24-api-reference`
- `chore/8-backend-setup`

---

## 07. Starting a New Task

Open the assigned issue and confirm its requirements.

Move the issue to In progress.

Check your current local changes:

```bash
git status
```

Ensure your working directory is clean before switching branches.

Update main:

```bash
git switch main
git pull --ff-only origin main
```

Create a new feature branch:

```bash
git switch -c feature/12-user-registration
```

Verify your current branch:

```bash
git branch --show-current
```

You can now begin development.

Never use an old, merged feature branch for a new task.

---

## 08. Continuing an Existing Branch

If you already created the branch locally:

```bash
git switch feature/12-user-registration
git pull --ff-only origin feature/12-user-registration
```

If the branch has never been pushed, skip the pull command.

If the branch exists on GitHub but not locally:

```bash
git fetch origin
git switch --track origin/feature/12-user-registration
```

Only work on another developer's branch after coordinating with them.

Do not create another branch for the same unfinished task unnecessarily.

---

## 09. Updating Your Branch with Latest Code

Other developers may merge new code into main while you are working.

Before synchronization, commit or safely stash unfinished changes.

While on your feature branch:

```bash
git fetch origin
git merge origin/main
```

This incorporates the latest main branch changes into your current branch.

Run relevant tests after merging.

If Git reports merge conflicts, resolve them before proceeding.

Never use force push or destructive reset commands to solve synchronization problems.

---

## 10. Committing Changes

Review your modifications:

```bash
git status
git diff
```

Stage only the relevant files:

```bash
git add PATH_TO_FILE
```

Replace PATH_TO_FILE with the actual modified file or directory.

Review staged changes:

```bash
git diff --cached
```

Create a descriptive commit:

```bash
git commit -m "feat: implement user registration API"
```

### Commit Conventions

| Prefix    | Usage                         |
| --------- | ----------------------------- |
| feat:     | Introduce functionality       |
| fix:      | Resolve a defect              |
| docs:     | Update documentation          |
| chore:    | Configuration and maintenance |
| refactor: | Restructure existing code     |
| test:     | Add or improve tests          |
| style:    | Formatting or visual styling  |

Examples:

```text
feat: implement movie search endpoint
fix: resolve duplicate room creation
docs: update database schema reference
test: add recommendation scoring tests
chore: configure Maven dependencies
```

Keep commits focused. Avoid messages such as "update", "changes" or "final code".

---

## 11. Pushing Your Branch

For the first push:

```bash
git push -u origin feature/12-user-registration
```

For subsequent pushes on the same branch:

```bash
git push
```

Verify that your branch and commits appear on GitHub.

Pushing a branch does not automatically merge it into main.

---

## 12. Creating a Pull Request

Navigate to:

**Repository → Pull requests → New pull request**

Configure:

- **Base:** main
- **Compare:** Your development branch
- **Title:** Clear description of the implementation
- **Reviewers:** At least one other team member
- **Assignee:** Responsible developer
- **Labels:** Relevant development categories

Use the following description structure:

```markdown
## Summary

Implemented user registration functionality.

## Changes

- Added registration REST endpoint.
- Added input validation.
- Implemented password hashing.
- Configured MySQL persistence.

## Testing

- Verified successful registration.
- Verified duplicate email handling.
- Tested invalid input using Postman.

## Screenshots

Add screenshots if relevant to UI changes.

## Related Issue

Closes #12
```

Replace the example issue number with your actual issue number.

Use `Closes #12` only when the pull request completes the issue.

For partial implementation, use `Related to #12` and keep the issue open.

Labels from an issue are not automatically guaranteed to appear on its pull request. Apply the relevant labels manually.

---

## 13. Draft Pull Requests

If implementation is unfinished but you want teammates to see your progress, create a Draft Pull Request.

Draft PRs are useful for:

- Early feedback.
- Work-in-progress implementations.
- Discussing technical approaches.
- Tracking incomplete functionality.

When implementation and testing are complete, select Ready for review.

Continue pushing changes to the same branch. GitHub automatically updates the existing pull request.

Do not create a new pull request for every additional commit.

---

## 14. Reviewing a Pull Request

Open the pull request and select Files changed.

Check the following:

- [ ] Implementation meets the issue requirements.
- [ ] Code is understandable and organized.
- [ ] Relevant tests have passed.
- [ ] Existing functionality is not broken.
- [ ] No credentials or sensitive information are exposed.
- [ ] Database and API changes are documented.
- [ ] Unnecessary files are not included.

Review options:

| Option          | Meaning                             |
| --------------- | ----------------------------------- |
| Comment         | Provide suggestions or observations |
| Approve         | Implementation is acceptable        |
| Request changes | Corrections are required            |

Every pull request requires review from another team member before merging.

---

## 15. Updating a Pull Request After Feedback

If a reviewer requests changes:

1. Return to your existing feature branch.
2. Correct the reported issues.
3. Test the updated implementation.
4. Commit the corrections.
5. Push to the same branch.

Example:

```bash
git add PATH_TO_FILE
git commit -m "fix: address registration review feedback"
git push
```

The existing pull request updates automatically.

Notify the reviewer and request another review.

---

## 16. Handling Merge Conflicts

Merge conflicts occur when Git cannot automatically combine overlapping changes.

If a conflict occurs:

1. Run `git status` to identify conflicting files.
2. Open the files in VS Code.
3. Review both versions carefully.
4. Preserve the required changes from both developers.
5. Remove conflict markers.
6. Test the resolved code.

Then complete the merge:

```bash
git add PATH_TO_RESOLVED_FILE
git commit
git push
```

To cancel an unfinished merge:

```bash
git merge --abort
```

Contact the developer responsible for overlapping changes if you are unsure.

Never blindly accept or delete another person's code.

---

## 17. Merging and Completing a Task

A pull request may be merged when:

- Implementation is complete.
- Required tests have passed.
- At least one teammate has approved it.
- No unresolved merge conflicts remain.
- All configured branch protection requirements are satisfied.

Select Create a merge commit, if available, to preserve individual commit history.

After merging a PR containing `Closes #12` into main:

- The linked issue closes automatically.
- GitHub Projects synchronizes its completed status.
- The issue moves to Done.

Verify the automation instead of assuming it worked.

---

## 18. Cleaning Up After Completion

After the pull request is merged:

```bash
git switch main
git pull --ff-only origin main
git branch -d feature/12-user-registration
```

The merged remote branch can also be deleted through GitHub.

Do not delete branches containing unfinished work.

You are now ready to begin another assigned issue.

---

## 19. SHIORI Automation

The following behaviour is expected from our configured GitHub workflows:

| Action                           | Expected Result                |
| -------------------------------- | ------------------------------ |
| Create matching repository issue | Automatically added to project |
| Start development                | Move issue to In progress      |
| Link a draft PR                  | Issue can move to In progress  |
| Link a ready-for-review PR       | Issue can move to In review    |
| Merge PR with closing keyword    | Linked issue closes            |
| Issue closes as completed        | Moves to Done                  |
| Reopen issue                     | Returns to an active status    |

If an automatic status change does not occur, verify the linked issue and update the status manually when appropriate.

Do not manually close an issue while its implementation is incomplete.

---

## 20. Security and Development Rules

- Never push directly to main.
- Never share GitHub credentials.
- Never commit API keys, database passwords or tokens.
- Keep environment variables outside tracked source files.
- Never commit node_modules, target or generated build files.
- Use your own Git identity.
- Coordinate changes to shared APIs and database schemas.
- Do not overwrite another developer's work.
- Do not force push shared branches.
- Keep the application functional after every merge.
- Revoke and rotate accidentally exposed credentials immediately.

---

## 21. Definition of Done

A development task is completed only when:

- [ ] All issue requirements are satisfied.
- [ ] Implementation works correctly.
- [ ] Relevant tests pass.
- [ ] Documentation is updated where necessary.
- [ ] Another developer has reviewed and approved the changes.
- [ ] The pull request is merged into main.
- [ ] The issue is closed.
- [ ] The project status reflects Done.

---

## 22. Daily Developer Checklist

**Before development**

- Check assigned issues.
- Synchronize your branch.
- Confirm task requirements.

**During development**

- Implement functionality.
- Test regularly.
- Create meaningful commits.
- Push progress.

**After development**

- Create or update a pull request.
- Add appropriate labels.
- Link the related issue.
- Request a teammate's review.
- Resolve feedback.
- Merge after approval.
- Verify task completion.

---

## Quick Workflow Reference

**Issue → Branch → Develop → Test → Commit → Push → Pull Request → Review → Merge → Done**

Every developer follows the same workflow.

---

## Official References

- GitHub Flow: https://docs.github.com/en/get-started/using-github/github-flow
- Project Filters: https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/filtering-projects
- Issue Statuses: https://docs.github.com/en/issues/tracking-your-work-with-issues/learning-about-issues/about-issue-statuses
- Linking Issues and Pull Requests: https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue

---

**SHIORI Engineering**

Build collaboratively. Commit responsibly. Review thoughtfully.
