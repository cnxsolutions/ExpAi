# Store Submission Checklist (LivrAI)

## Required before upload
- Create a public privacy policy URL and add it in App Store Connect and Google Play Console.
- Complete Apple App Privacy and Google Play Data safety forms according to real collected data.
- Prepare reviewer demo account (email/password) and reviewer steps.
- Prepare final store listing: title, short description, long description, screenshots, support email, marketing URL.

## Build commands
- `npx eas login`
- `npx eas build -p android --profile production`
- `npx eas build -p ios --profile production`
- `npx eas submit -p android --profile production`
- `npx eas submit -p ios --profile production`

## Versioning
- Keep `expo.version` in sync with releases.
- Android `versionCode` and iOS `buildNumber` are auto-incremented by EAS production profile.

## Permission justification used by app
- Camera: scan and proof photo.
- Photos: optional upload from gallery.
- Location (foreground): proof geolocation at delivery time.