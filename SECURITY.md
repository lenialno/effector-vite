# Security

Fixes go to the latest published version.

Report a vulnerability in private: [open a report](https://github.com/lenialno/effector-vite/security/advisories/new) on GitHub. Do not write about it in an issue or a pull request.

Say which version it is and how to repeat it. The answer comes in the same report.

Of most interest here: values of one request that get to another user, a store with `serialize: 'ignore'` that reaches the browser, and data that runs as a script in HTML.
