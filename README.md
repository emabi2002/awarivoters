# Awari Private Registration

Private field registration prototype for the Awari team. This is separate from Papua New Guinea Electoral Commission enrolment and cannot change the official roll.

## Android APK · 0.11 pilot

**[Download AwariVoters-Android.zip](https://github.com/emabi2002/awarivoters/actions/runs/52675529849/artifacts/18209765962)** · [View the verified build](https://github.com/emabi2002/awarivoters/actions/runs/52675529849)

Build 14 adds administrator account controls. In User access, choose Assign and enable, select a group and save access. Disable accounts before deleting logins. Registration permissions include Single Ward, Multiple Wards and Entire LLG permissions.

1. Sign in to GitHub. If the download does not start, open the verified build and select **AwariVoters-Android** under **Artifacts**.
2. Extract the ZIP and open **AwariVoters.apk** on your Android phone. The file ending in `.sha256` is only for verification.
3. If replacing a previous pilot, synchronise all pending work and confirm the server received it before uninstalling. Pilot signing keys change between builds. Uninstalling erases local data.

The archive expires on 13 January 2027. [Browse Android builds](https://github.com/emabi2002/awarivoters/actions/workflows/android.yml) for later versions. **Code → Download ZIP** downloads source files only.

## Deploy from GitHub to Netlify

1. In Netlify, choose **Add new site → Import an existing project → GitHub**.
2. Select `emabi2002/awarivoters` and the `main` branch.
3. Use build command `npm run build` and publish directory `dist`. The repository's `netlify.toml` supplies these values automatically.
4. Deploy the site. Netlify provides HTTPS, required for phone installation and camera capture.

## Optional Chrome installation

Open the deployed URL in Chrome on the phone. Tap **⋮ → Add to Home screen → Install**. The app appears on the home screen and launches in its own window.

First sign-in requires internet access. Registration officers can save encrypted registrations offline and sync when connectivity returns with Awari open and unlocked. Management has access to summary figures only. Administrators manage accounts and access.

## Local checks

Run `npm run build` and `npm test` from the repository root. The build writes `dist/`; Netlify publishes that directory.
