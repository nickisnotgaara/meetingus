/**
 * Sidrune AI (formerly Fluxion AI) sponsors Meetingus. This is Meetingus's own
 * partner link: sign-ups through it get $3 in API credit. It backs both the
 * launcher's sponsor card and the Fluxion provider card's "Get API key".
 * Since 2026-11-30 it is Sidrune's tracked sign-up link (Evin): affiliate code
 * `aff=4X9XFNNLNDWJ` plus the MEETINGUS_COMMUNITY promo, so Sidrune can count
 * sign-ups from Meetingus. The API itself is still served from fluxionai.world
 * (LLMHelper). The name stays FLUXION_ to match the provider id.
 */
export const FLUXION_REFERRAL_URL = 'https://global.sidrune.ai/register?aff=4X9XFNNLNDWJ&promo=MEETINGUS_COMMUNITY';

/**
 * AgentRouter's "Get API key" link on its provider card — Meetingus's own
 * referral code (`aff=9ZCx`), as Evin supplied it. Not the `aff=IPN5` code in
 * AgentRouter's docs navigation, which is someone else's.
 */
export const AGENTROUTER_REFERRAL_URL = 'https://agentrouter.org/register?aff=9ZCx';

/** heymeetingus.com/creators: a public post that reaches 5,000 views earns a month of Ultra. */
export const CREATORS_PROGRAM_URL = 'https://heymeetingus.com/creators';

/** heymeetingus.com/affiliate: a commission on sales referred within 30 days of a click. */
export const AFFILIATE_PROGRAM_URL = 'https://heymeetingus.com/affiliate';

/** Inbound address for advertising and sponsorship enquiries. */
export const SPONSORSHIP_EMAIL = 'partnerships@heymeetingus.com';

/**
 * Gmail compose, pre-addressed to SPONSORSHIP_EMAIL. Opened in the default
 * browser (open-external only allows https), so it works the same on macOS
 * and Windows whether or not a desktop mail client is configured.
 */
export const SPONSORSHIP_GMAIL_COMPOSE_URL = `https://mail.google.com/mail/?${new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: SPONSORSHIP_EMAIL,
    su: 'Sponsorship / advertising on Meetingus',
}).toString().replace(/\+/g, '%20')}`;
