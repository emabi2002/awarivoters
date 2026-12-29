# Awari Private Registration

Private field registration prototype for the Awari team. This is separate from Papua New Guinea Electoral Commission enrolment and cannot change the official roll.

## Deploy from GitHub to Netlify

1. In Netlify, choose **Add new site → Import an existing project → GitHub**.
2. Select `emabi2002/awarivoters` and the `main` branch.
3. Use build command `npm run build` and publish directory `dist`. The repository's `netlify.toml` supplies these values automatically.
4. Deploy the site. Netlify provides HTTPS, required for phone installation and camera capture.

## Install on Android

Open the deployed URL in Chrome on the phone. Tap **⋮ → Add to Home screen → Install**. The app appears on the home screen and launches in its own window.

Sign-in, records and syncing need a network connection to the configured Supabase project. Local encrypted drafts can be prepared while offline after an online sign-in and passphrase unlock. A forgotten draft passphrase cannot be recovered. The first prototype is limited to the existing administrator account; no fingerprint or iris capture is enabled.

## Local checks

Run `npm run build` and `npm test` from the repository root. The build writes `dist/`; Netlify publishes that directory.
