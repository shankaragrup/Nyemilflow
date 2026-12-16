exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });
  const key = process.env.TELEGRAM_SETUP_KEY;
  const supplied = String(event.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!key || supplied !== key) return json(401, { ok: false, error: 'Unauthorized' });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) return json(503, { ok: false, error: 'TELEGRAM_BOT_TOKEN atau TELEGRAM_WEBHOOK_SECRET belum diatur.' });
  const siteUrl = process.env.URL;
  if (!siteUrl) return json(503, { ok: false, error: 'URL situs Netlify tidak tersedia.' });
  try {
    const webhookUrl = `${siteUrl}/.netlify/functions/telegram`;
    const r = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: webhookUrl, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true })
    });
    const data = await r.json();
    return json(r.ok && data.ok ? 200 : 502, { ok: Boolean(r.ok && data.ok), result: data, webhookUrl });
  } catch (e) { return json(502, { ok: false, error: e.message }); }
};
function json(statusCode, body) { return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; }
