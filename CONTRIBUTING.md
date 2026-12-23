# Contributing to effector-vite

Issues and pull requests are welcome. A bug with a small reproduction is the most useful thing you can send.

## Issues

Search the [open issues](https://github.com/lenialno/effector-vite/issues) and the [limits](https://lenialno.github.io/effector-vite/guide/limits) first, then pick a template:

| Template      | When                                                                             |
| ------------- | -------------------------------------------------------------------------------- |
| Bug           | the build fails, a sid is missing, values do not arrive, a hot update goes wrong |
| Proposal      | a new option, a framework or a library that should work without settings         |
| Documentation | wrong or missing text                                                            |

Questions about effector itself go to the [effector community](https://effector.dev/en/introduction/community/).

## Run the project

Node 22.18 or newer and npm:

```bash
npm ci --ignore-scripts
npm run build
npm test
```

One file of tests: `npx vitest run tests/hmr.test.ts`. Before a pull request run `npm run check`: types, formatting, the build, the package and all tests.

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
| `tests`       | every test runs a real Vite or Rolldown on small files, see `tests/run.ts`   |
| `docs`        | the site in English and Russian, made with VitePress                         |
| `brand`       | the logo                                                                     |

## Rules for code

- The transform only inserts text. It never prints code again, so formatting and source maps stay.
- A change of behaviour comes with a test that fails without it.
- A sid must not depend on the machine, the folder or the order of files: the server and the client are built apart.
- New dependencies need a good reason. The package has none.
- `npm run format` formats code and docs.

## Commits and pull requests

[Conventional Commits](https://www.conventionalcommits.org/) in English, by [the seven rules](https://cbea.ms/git-commit/): imperative mood, a subject up to 72 characters without a period, and a body that says what and why.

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

1. For a new option or a large change open a proposal first.
2. One topic per pull request. Open it as a draft while you work.
3. The title has the format of a commit. Pull requests are squashed, and the title becomes the commit on `main`.
4. CI must be green.

## Release

For maintainers. A release starts with a tag, and nothing gets to users without an approval on npm.

1. Raise the version in a pull request:

   ```bash
   git switch -c chore/release
   npm version patch --no-git-tag-version
   git commit -am "chore: release 0.1.1"
   ```

2. After the merge put a tag on `main`:

   ```bash
   git switch main && git pull
   git tag v0.1.1 && git push origin v0.1.1
   ```

3. [release.yml](./.github/workflows/release.yml) runs all checks, sends the package to npm and makes a draft of the GitHub release. The package waits there and cannot be installed yet.
4. Approve it on npmjs.com in Staged Packages, or with `npm stage approve <id>`. npm asks for the second factor.
5. Edit the draft and publish it. After that the tag cannot be used again.

If the run fails after the package is on npm, reject it with `npm stage reject <id>` before a new try: a version cannot be staged twice. Do not publish from a laptop: for pnpm users with `trustPolicy: no-downgrade` such a version does not install.

## License

By contributing you agree that your work is released under the [MIT license](./LICENSE).
