const FAST2SMS_API_KEY = process.env.FAST2SMS_API_KEY;
const FAST2SMS_URL = 'https://www.fast2sms.com/dev/bulkV2';

/**
 * Sends an SMS via Fast2SMS's "q" (Quick Transactional) route.
 * This route does not require DLT template registration, which makes
 * it usable immediately with a free Fast2SMS account (new accounts get
 * free credits) — good fit for OTP delivery in dev/personal projects.
 *
 * Returns { sent: boolean, reason?: string } instead of throwing, so a
 * flaky/misconfigured SMS provider never breaks the OTP request flow —
 * callers decide how to react (e.g. fall back to console/dev logging).
 */
async function sendSms({ mobile, message }) {
  if (!FAST2SMS_API_KEY) {
    return { sent: false, reason: 'FAST2SMS_API_KEY not configured' };
  }

  try {
    const params = new URLSearchParams({
      route: 'q',
      message,
      language: 'english',
      flash: '0',
      numbers: mobile,
    });

    const response = await fetch(`${FAST2SMS_URL}?${params.toString()}`, {
      method: 'GET',
      headers: { authorization: FAST2SMS_API_KEY },
    });

    const data = await response.json();

    if (!response.ok || data.return !== true) {
      return { sent: false, reason: data.message || `HTTP ${response.status}` };
    }

    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendSms };
