<!-- Private reporting process for security issues. -->
# Security Policy

Damoon Customer Panel handles customer records, session cookies, and CRM credentials.
Treat this repository and any deployed instance as confidential.

## Supported versions

Only the latest code on `main` that Damoon has deployed is supported.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |
| Older unpublished snapshots | No |

## Reporting a vulnerability

Do **not** open a public GitHub issue for security problems.

Report vulnerabilities through Damoon internal channels to the engineering owner
of this repository. Include:

- A short description of the issue
- Affected routes, files, or configuration
- Steps to reproduce on a local or staging instance you are authorized to use
- Impact (data exposure, authentication bypass, privilege escalation, and similar)

Do not include production secrets, customer personal data, or live API keys in
the report if they can be redacted.

You should receive an acknowledgement from Damoon. We will assess the report,
prepare a fix, and notify relevant internal stakeholders. We do not operate a
public bug bounty for this product.

## Secrets and data handling

Never commit:

- `.env` files
- Didar API keys
- MongoDB connection strings with credentials
- Session secrets
- Customer exports or database dumps

Didar API keys belong in developer settings at runtime, not in source control.
Rotate any credential that may have been exposed.

## Preferred disclosure

Damoon prefers coordinated internal disclosure. Do not publish exploit details
until Damoon has confirmed that a fix is deployed.
