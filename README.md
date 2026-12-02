# Spinwise

Spinwise is an auto-DJ and mixtape platform prototype. The current `index.html` is a browser-only demo; the Supabase and Flutterwave integration scaffolding in this repository is the next step toward a production service.

## Planned stack

- **Web app:** existing responsive HTML/JavaScript interface.
- **Audio analysis:** browser Web Audio API for user-selected audio files. Analysis happens locally unless the user explicitly uploads audio.
- **Accounts and database:** Supabase Auth + Postgres with row-level security.
- **Payments:** Flutterwave checkout, with all secret keys kept in Supabase Edge Function secrets.
- **Hosting:** GitHub Pages for the static demo; a hosted backend is required for accounts and payments.

## Backend setup

1. Create a Supabase project.
2. Open the SQL editor and run `supabase/schema.sql`.
3. Install the Supabase CLI and link this repository to your project.
4. Set Edge Function secrets (never commit these values):
   - `FLW_SECRET_KEY`
   - `FLW_SECRET_HASH`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `PAYMENT_REDIRECT_URL`
   - `APP_ORIGIN`
5. Deploy `create-checkout` and `flutterwave-webhook`.
6. In Flutterwave, configure the webhook URL to your deployed `flutterwave-webhook` function and use the same secret hash.

## Payment safety

The browser must never receive the Flutterwave secret key or Supabase service-role key. A payment is not considered complete based on a browser redirect; the webhook verifies the transaction with Flutterwave before updating the account. Test in Flutterwave test mode before enabling live payments.

## Current limitations

- The existing demo uses generated placeholder metadata for its built-in sample tracks.
- Real account sign-in, cloud sync, paid-plan activation, creator payouts, and licensed music distribution are not yet switched on.
- Creator payouts need identity/KYC checks, payout-account collection, fraud controls, and a reviewed payout workflow before launch.
- Only upload or distribute audio you own or have permission to use. Music rights and platform/API terms must be resolved before public streaming or resale.

## Currency and pricing

The checkout scaffold currently uses UGX and placeholder monthly prices (UGX 19,000 for Plus and UGX 35,000 for Creator). Confirm the actual pricing, taxes, fees, refund policy, and Flutterwave account availability before going live.
