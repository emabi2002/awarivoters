# Awari Private Registration

Private field registration prototype for the Awari team. This is separate from Papua New Guinea Electoral Commission enrolment and cannot change the official roll.

## Android APK · 0.14 pilot

**[Download AwariVoters-Android.zip](https://github.com/emabi2002/awarivoters/actions/runs/53222144679/artifacts/18433829863)** · [View the verified build](https://github.com/emabi2002/awarivoters/actions/runs/53222144679)

Version 0.14 adds a full-width desktop layout and district and LLG candidate maps for administrators and management. In User access, choose Assign and enable, select a group and save access. Disable accounts before deleting logins. Registration permissions include Single Ward, Multiple Wards and Entire LLG permissions.

1. Sign in to GitHub. If the download does not start, open the verified build and select **AwariVoters-Android** under **Artifacts**.
2. Extract the ZIP and open **AwariVoters.apk** on your Android phone. The file ending in `.sha256` is only for verification.
3. If replacing a previous pilot, synchronise all pending work and confirm the server received it before uninstalling. Pilot signing keys change between builds. Uninstalling erases local data.

The archive expires on 16 January 2027. [Browse Android builds](https://github.com/emabi2002/awarivoters/actions/workflows/android.yml) for later versions. **Code → Download ZIP** downloads source files only.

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

## Election history

The 2022 snapshot stores 118 seat returns from Terence Wood (2025), [PNG Election Results Database](https://pngelections.devpolicy.org/datasets/), ANU. This research dataset is distinct from the 921 [PNGEC provisional reports](https://results.pngec.picl.co.uk/). The report levels overlap. Never sum the different levels or ballot types. A candidate entry is one contest, not necessarily a unique individual.

Seat arrays contain name, party, first preferences, final tally when reported, elected flag and reported first-preference rank. Local arrays contain name, party and first preferences. The app computes shares against the same return's first preferences. Flagged totals and missing ward returns are not zeros. The history panel requires a connection. Registration aggregates are fetched separately and do not measure voting intention. Name matching does not resolve changes to boundaries.

### Geographic detail

Select 2022 Results, then select a province on the map or in the list. Choose a provincial candidate to compare local first-preference shares. For Open ballots choose the district first. Select a district to show its LLGs. A list-only result has no verified polygon match. Unavailable values are not zero. ANU seat data and PNGEC preliminary reports may differ.

The 96 district shapes are simplified from the ANU CartoGIS [PNG electorate map](https://pngelections.devpolicy.org/electorate-maps/) (Open Electorate Boundary 2023 view), for indicative use. The 293 matched LLG outlines are simplified from [PNG National Statistics Office via OCHA](https://services6.arcgis.com/C0HVLQJI37vYnazu/ArcGIS/rest/services/PNG_adm3_pop/FeatureServer/0). These layers differ in age and administrative boundaries and are not official boundary determinations.
