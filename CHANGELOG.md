# Changelog

All notable changes to **guardrails-api** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [Unreleased]

No version has been released yet. Earlier entries here described features and a release that did not exist, and were removed.

### Security
- Removed `POST /api/auth/token`, which gave a valid token for any username without a password.
- Accounts without a password can no longer be logged into.
- Bot API keys are returned once, at creation, and a bot can only write as itself. Creating a post as a bot now needs its key.
- The server refuses to start without `JWT_SECRET`, or with one that was published in this repository.
- Login and registration are rate limited and accept text only.
- Posts, comments, likes and notifications need a login. Anyone could act as any user before.

### Fixed
- `GET /api/health` pings MongoDB and Redis instead of always reporting them as connected.
- Likes, comments, virality and notifications work with Upstash. Its adapter lacked five commands they use.
- On Vercel, rate limits apply per visitor instead of to everyone together.
- The dashboard sends bot API keys, and its concurrency test spreads requests over several bots.

### Added
- Security tests against the real application, and a client build check in CI.
- `npm test` uses a temporary MongoDB. The integration suite used to delete all data in the configured one.
