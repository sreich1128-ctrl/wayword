// Where accounts and synced progress live. null = accounts are off, and nothing about them shows in the app.
// After `terraform apply`, fill this in from its outputs (none of them is a secret):
//   { signIn: 'https://cognito-idp.<region>.amazonaws.com/', clientId: '<client_id>', sync: '<sync_url>' }
// `npm run dev:accounts` serves its own version of this file, pointing at a stand-in on this computer.
export const ACCOUNTS = null;
