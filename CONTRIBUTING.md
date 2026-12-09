<!-- Contribution workflow for repository changes. -->
# Contributing

Thank you for your interest in Damoon Customer Panel.

This repository is **proprietary software owned exclusively by Damoon Company**.
It is not free software and is not open to public contributions.

## Who may contribute

Only Damoon employees and contractors who have been granted repository access may
propose changes. Unsolicited pull requests from the public will be closed.

If Damoon has authorized you to contribute:

1. Discuss the change with the Damoon engineering team before starting large work.
2. Create a branch from `main` using a short, descriptive name.
3. Keep commits focused. Use a complete message with a relevant emoji, for example:
   - `✨ feat: add purchase request filters`
   - `🐛 fix: keep customer grid columns in sync with the detail modal`
   - `📄 docs: update environment variable notes`
4. Do not commit secrets. Never add `.env`, Didar API keys, session secrets,
   passwords, or customer data.
5. Run `npm run typecheck` before opening a pull request.
6. Fill in the pull request template and request review from a Damoon maintainer.

## Development setup

```bash
git clone https://github.com/ahmadreza-log/damoon-customer-panel.git
cd damoon-customer-panel
npm install
copy .env.example .env
```

On macOS or Linux, use `cp .env.example .env` instead of `copy`.

Edit `.env` with local MongoDB and developer credentials, then:

```bash
npm run dev
```

The app listens on [http://localhost:3000](http://localhost:3000) by default.

## Coding guidelines

- TypeScript is required for application code.
- Keep Express routes, MongoDB models, and client bundles in their current layout.
- Do not log or render Didar API keys.
- Prefer small, reviewable pull requests.
- UI copy in the product may be Persian; repository GitHub files must stay English.

## Security

See [SECURITY.md](SECURITY.md). Report vulnerabilities privately. Do not open a
public issue that includes exploit details or secrets.

## License

By submitting a change, you assign copyright in that contribution to Damoon
Company. See [LICENSE](LICENSE).
