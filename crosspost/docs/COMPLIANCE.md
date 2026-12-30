# Before you launch

Checked on 30 December 2026. This isn't legal advice.

## Approvals to request
- **Google OAuth verification.** The app asks for sensitive YouTube permissions. Until it's verified, only test users you add can connect reliably.
- **YouTube API audit.** Ask for it early. Uploads from unaudited projects can be locked to private. The same process covers extra quota.
- **Meta App Review** and business verification, for posting to Pages and Instagram accounts that aren't yours.
- **Razorpay** account activation with Subscriptions enabled.

## Limits that shape the business
- The default YouTube quota is 100 searches and 100 uploads a day **for the whole app**, plus 10,000 units for everything else. Results are shared between customers for 24 hours to stretch this.
- Changing the `QUOTA_*` settings doesn't raise Google's limit. Change them only after Google approves more.
- YouTube doesn't provide search volume. The app doesn't show or invent it.

## Calculated figures
YouTube's developer policies restrict new metrics made from its data. "Vs usual" and "When your uploads did best" are calculated this way. They're labelled as ours and are **off in live mode**. Ask Google for permission in your audit before setting `DERIVED_METRICS=1`.
Source: https://developers.google.com/youtube/terms/developer-policies

## Already built in
- Copies of YouTube data expire within a day. Policy allows up to 30 days for most of it.
- Disconnecting revokes Google access and deletes stored data.
- The privacy and terms pages link to YouTube's terms, Google's privacy policy and the page for removing access. Have a lawyer review both.
- The app doesn't copy vidIQ's name, logo, design or text. Keep it that way in your marketing.
