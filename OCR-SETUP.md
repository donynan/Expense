# Bill OCR and Gemini setup

## Test local OCR without a Gemini key

- **Web:** Run `npm run dev`, choose a receipt image, and use **Extract bill details**. Web OCR uses Tesseract.js and does not need Azure credentials.
- **Android:** Expo Go does not include the native ML Kit module. Build and install this project's EAS preview APK to test on-device OCR:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --profile preview --platform android
```

The `preview` profile already creates an internally distributed APK. Install it from the build link EAS provides; do not open it in Expo Go. The native ML Kit package is autolinked during the EAS native build. No Gemini key is needed for this local OCR test.

## Configure Gemini bill extraction

1. Create a Gemini API key in Google AI Studio.
2. Add it to the ignored `.env.local` file:

```dotenv
EXPO_PUBLIC_BILL_AI_API_URL=http://localhost:3001
GEMINI_API_KEY=<your-gemini-api-key>
BILL_AI_API_HOST=127.0.0.1
BILL_AI_API_PORT=3001
BILL_AI_ALLOWED_ORIGINS=http://localhost:8081,http://127.0.0.1:8081
```

Do not put the Gemini key in an `EXPO_PUBLIC_` variable or in the mobile app. The local API reads it from `.env.local` and sends it to Gemini. `.env.local` is git-ignored.

3. Restart `npm run dev` so the API reloads `.env.local`. In Add Line Item, choose a PDF or image and tap **Extract with Gemini**. The app fills the fields for review; it does not save the line item automatically.

## Testing Gemini from a physical Android device

On the phone, `localhost` refers to the phone, not the computer running the API. For a temporary test on a trusted private Wi-Fi network:

1. Find the computer's private IPv4 address with `ipconfig`.
2. Set `EXPO_PUBLIC_BILL_AI_API_URL=http://<computer-ip>:3001` and `BILL_AI_API_HOST=0.0.0.0` in `.env.local`.
3. Allow port `3001` through Windows Firewall for the private network only, then restart the API and app.

Do not expose this unauthenticated development API to the public internet. For remote EAS preview testing, deploy the API behind HTTPS and appropriate access controls, then set `EXPO_PUBLIC_BILL_AI_API_URL` in the EAS `preview` environment before building:

```powershell
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_BILL_AI_API_URL --value https://<your-protected-api-host> --visibility plaintext
npx eas-cli@latest build --profile preview --platform android
```

The Gemini key belongs in the API host's server-side secret settings, never in EAS `EXPO_PUBLIC_` variables. Local `.env.local` values are not a substitute for configuring a remote preview build's API URL.

## Expected behavior

- **Extract bill details:** on-device ML Kit OCR in the Android preview APK; local Tesseract OCR on web.
- **Extract with Gemini:** reads PDF and common image formats (JPEG, PNG, WebP, HEIC, HEIF, GIF, and BMP) through Gemini's multimodal bill extraction model.
- In Expo Go, on-device OCR is unavailable. Use the web local-OCR route or install the EAS preview APK; Gemini extraction still requires a configured, reachable API.
- Local total parsing recognizes common total labels, Indian and decimal-separator formats, and some OCR character confusions. Check the filled amount against the bill; if OCR cannot find it, the form identifies `total` as not detected.

Gemini setup reference: [Google AI Studio](https://aistudio.google.com/app/apikey).
