# Contributing to effector-vite

Issues and pull requests are welcome. A bug with a small reproduction is the most useful thing you can send.

A change goes this way:

1. [Open an issue](https://github.com/lenialno/effector-vite/issues/new/choose) and agree on the change there, so that no work is lost. Only a typo needs no issue.
2. Fork the repository and make a branch from `main`.
3. Write the code and a test, and run `npm run check`.
4. Open a pull request that links the issue. One topic per pull request.

## Issues

Write in English or Russian. Search the [open issues](https://github.com/lenialno/effector-vite/issues) and the [limits](https://lenialno.github.io/effector-vite/guide/limits) first, then pick a template:

| Template      | When                                                                             |
| ------------- | -------------------------------------------------------------------------------- |
| Bug           | the build fails, a sid is missing, values do not arrive, a hot update goes wrong |
| Proposal      | a new option, a refactoring, a framework or a library that needs no settings     |
| Documentation | wrong or missing text                                                            |
| Question      | how to set up the plugin, or something in the docs is not clear                  |

Questions about effector itself go to the [effector community](https://effector.dev/en/introduction/community/).

A vulnerability goes to a private report, see [SECURITY.md](./SECURITY.md).

## Run the project

Node 22.18 or newer and npm. Fork the repository, then:

```bash
git clone https://github.com/your-username/effector-vite.git
cd effector-vite
git switch -c fix/scope-on-redirect
npm ci --ignore-scripts
npm run build
npm test
```

One file of tests: `npx vitest run tests/hmr.test.ts`. `npm run check` runs everything: types, formatting, the build, the package and all tests.

The site with the docs is a project of its own:

```bash
cd docs
npm ci --ignore-scripts
npm run dev
```

Every page is in English in `docs` and in Russian in `docs/ru`. If you write in one language only, say it in the pull request.

## Where things are

| Path          | What is there                                                                |
| ------------- | ---------------------------------------------------------------------------- |
| `src/core`    | the transform: finds calls of effector and adds sids, names and code for HMR |
| `src/scope`   | values that go from the server to the browser                                |
| `src/vike`    | extensions for React, Vue and Solid                                          |
| `src/nuxt.ts` | the module for Nuxt                                                          |
| `tests`       | most tests run a real Vite or Rolldown on small files, see `tests/run.ts`    |
| `docs`        | the site in English and Russian, made with VitePress                         |
| `brand`       | the logo                                                                     |

## Rules for code

- The transform only inserts text. It never prints code again, so formatting and source maps stay.
- A change of behaviour comes with a test that fails without it.
- A sid must not depend on the machine, the folder or the order of files: the server and the client are built apart.
- New dependencies need a good reason. The package has none.
- `npm run format` formats code and docs.

## Commits

Write commits in English by [the seven rules](https://cbea.ms/git-commit/): imperative mood, no period after the subject, and a body that says what and why. Two things differ here: the subject starts with a type in lower case and has up to 72 characters. If the branch has commits like "fix again", join them with an [interactive rebase](https://thoughtbot.com/blog/git-interactive-rebase-squash-amend-rewriting-history).

The subject starts with a type, as in [Conventional Commits](https://www.conventionalcommits.org/):

| Type       | For                                     | Release while the version is 0.x |
| ---------- | --------------------------------------- | -------------------------------- |
| `feat`     | an option, a framework, a new behaviour | patch                            |
| `fix`      | a bug                                   | patch                            |
| `perf`     | the same result, faster                 | patch                            |
| `refactor` | other code, the same behaviour          | none                             |
| `docs`     | README, docs                            | none                             |
| `test`     | tests only                              | none                             |
| `ci`       | workflows                               | none                             |
| `chore`    | everything else                         | none                             |

The scope is an area: `core`, `hmr`, `scope`, `vike`, `nuxt`. For example `fix(nuxt): keep values after a double click`. A change that breaks users has `!` after the scope and goes out as a minor version: `^0.1.0` in a project does not take 0.2.0.

## Pull requests

The title has the format of a commit, because the whole pull request becomes one commit on `main` with this title. Release notes are made from the same titles, and the type shows if a release is needed. Messages of your commits become the body.

1. Open it as a draft while you work.
2. Write `Closes #12` in the description, so the issue closes after the merge.
3. Wait for CI. Until your first pull request is merged, a maintainer has to approve the run after each push.
4. Resolve the comments of the review. Only the maintainer merges.

What CI checks:

| Check   | What it does                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------ |
| `ci`    | types, formatting, the package, tests on Node 22, 24 and 26 and on Windows, the site and the workflows |
| `title` | the format of the title                                                                                |

`ci` and `title` are required. To try the change in a project, open the run of `ci`, download the artifact `package`, unpack it and install the `.tgz` file with `npm install`.

After the merge CodeQL looks for vulnerabilities in the code and the workflows. Every Monday [fresh.yml](./.github/workflows/fresh.yml) runs the tests with the newest Vite, Rolldown, effector, Nuxt and Vike.

## Release

For the maintainer. A release starts with a tag `v*`, which only the maintainer can create. Nothing gets to users without an approval on npm.

1. Raise the version in a pull request:

   ```bash
   git switch -c chore/release
   npm version patch --no-git-tag-version
   git commit -am "chore: release 0.1.1"
   ```

2. After the merge wait for a green `ci` on `main`, then put a tag on it:

   ```bash
   git switch main && git pull
   git tag v0.1.1 && git push origin v0.1.1
   ```

3. [release.yml](./.github/workflows/release.yml) runs `npm run check`, sends the package to npm and makes a draft of the GitHub release. The package waits there and cannot be installed yet.
4. Approve it on npmjs.com in Staged Packages, or with `npm stage approve <id>`. npm asks for the second factor.
5. Edit the draft and publish it. After that the tag cannot be used again.

The first version is published by hand. Right before the tag of the second one create a trusted publisher in the settings of the package on npmjs.com: GitHub Actions, the repository `lenialno/effector-vite`, the workflow `release.yml`, the environment `npm`. If nothing is published through a new publisher within 2 days, it expires, so approve the package within this time. If the publisher has expired, delete it and create a new one.

If only the job `notes` failed, use "Re-run failed jobs". If the package has to change after it was sent, reject it with `npm stage reject <id>` before a new try: a version cannot be staged twice. Do not publish from a laptop: for pnpm users with `trustPolicy: no-downgrade` such a version does not install.

## License

By contributing you agree that your work is released under the [MIT license](./LICENSE).
