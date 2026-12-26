const MONEY = /\b(upi|gpay|google ?pay|phone ?pe|paytm|bank account|ifsc|send (me )?money|transfer|loan|crypto|bitcoin|usdt|invest(ment)?|gift ?card|otp|western union|trading)\b|[\w.-]{2,}@(ok\w+|ybl|ibl|axl|paytm|upi|apl)\b/i;
const CONTACT = /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b|\b(whats ?app|telegram|snap(chat)?|insta(gram)?)\b.{0,20}\b(id|me|number|add)\b/i;
const LINK = /https?:\/\/|\bwww\.|\bt\.me\/|\bbit\.ly\//i;
const MINOR = /\b(i'?m|i am|im|my age is|age)\s*(only\s*)?(9|1[0-7])\b(?!\s*(%|km|min|days?|weeks?|months?|hours?|th|am|pm|:|minutes))|\bclass\s*(6|7|8|9|10|11|12)(th)?\s*(student|mein|me)\b/i;
const ABUSE = /\b(kill you|rape|slut|whore|randi|madarchod|bhenchod|behenchod|chutiya|send nudes?|nudes)\b/i;
// Returns a warning for the person who receives the message, or null.
export function scan(text) {
  if (MINOR.test(text)) return 'minor';
  if (MONEY.test(text)) return 'money';
  if (ABUSE.test(text)) return 'abuse';
  if (LINK.test(text)) return 'link';
  if (CONTACT.test(text)) return 'contact';
  return null;
}
// Public posts stay suggestive, never explicit: app stores do not allow sexual content in feeds.
export const explicit = t => /\b(sex|sexy|nude|naked|porn|xxx|fuck\w*|cock|dick|pussy|boobs?|tits|blow ?job|cum|horny|orgasm|threesome|bdsm|escort|paid (fun|meet)|chod\w*|lund|chut|gaand)\b/i.test(t);
