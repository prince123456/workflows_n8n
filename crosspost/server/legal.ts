import { config } from './config.ts'
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
/** Starting text that covers what the YouTube API policies ask for. Have a lawyer review it before launch. */
export function legalPage(kind: 'privacy' | 'terms') {
  const co = esc(config.company), contact = config.support ? `<a href="mailto:${esc(config.support)}">${esc(config.support)}</a>` : 'the support address shown in the app'
  const body = kind === 'terms' ? `<h1>Terms of service</h1>
<p>${co} gives creators research, writing and publishing tools. By using features that work with YouTube, you agree to the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</p>
<h2>Your content</h2><p>You keep ownership of what you upload. You allow us to store it and send it to the accounts you choose. You must have the rights to everything you publish.</p>
<h2>Plans and credits</h2><p>Paid plans renew monthly until you cancel. When you cancel, the plan stays active until the end of the paid period. Unused credits don’t carry over.</p>
<h2>Fair use</h2><p>Don’t use the service for spam, to break a platform’s rules, or to access an account that isn’t yours.</p>
<h2>Estimates</h2><p>Scores and suggestions are guidance, not a promise of views or income.</p><h2>Contact</h2><p>Write to ${contact}.</p>`
  : `<h1>Privacy policy</h1>
<p>${co} uses YouTube API Services. Google’s own policy is the <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.</p>
<h2>What we collect</h2><p>Your name and email from Google sign-in. If you connect accounts, we also use access tokens, channel statistics, video details and comments. We store the videos, drafts and ideas you add.</p>
<h2>How we use it</h2><p>To show your analytics, publish where you ask and run your account. Text you send to an AI tool goes to our AI provider to produce the answer. Payments are handled by Razorpay. We don’t sell your data.</p>
<h2>How long we keep it</h2><p>Copies of YouTube data are refreshed or deleted within a day. Published video files are deleted after about 7 days. Access tokens are encrypted.</p>
<h2>Cookies</h2><p>We use one cookie to keep you signed in and a short-lived one while you connect an account.</p>
<h2>Your choices</h2><p>Disconnecting an account in Settings revokes our Google access and deletes its stored data. Deleting your account removes everything. You can also remove access on <a href="https://security.google.com/settings/security/permissions">Google’s security settings page</a>.</p><h2>Contact</h2><p>Write to ${contact}.</p>`
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${kind === 'terms' ? 'Terms' : 'Privacy'}: ${co}</title><style>body{font:17px/1.6 system-ui;max-width:42rem;margin:3rem auto;padding:0 1.25rem;color:#12302c}a{color:#0e4d45}h2{margin-top:2rem;font-size:1.15rem}</style>${body}<p><a href="/">Back to the app</a></p></html>`
}
