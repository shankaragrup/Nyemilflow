const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL;
const API_SECRET = process.env.API_SECRET;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ALLOWED_CHAT_IDS = new Set(
  String(process.env.TELEGRAM_ALLOWED_CHAT_ID || '')
    .split(/[\s,;]+/)
    .map(id => id.trim())
    .filter(Boolean)
);
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });
  if (!BOT_TOKEN || !APPS_SCRIPT_URL || !API_SECRET || !WEBHOOK_SECRET)
    return json(503, { ok: false, error: 'Konfigurasi bot belum lengkap.' });
  const incomingSecret = event.headers['x-telegram-bot-api-secret-token'] || event.headers['X-Telegram-Bot-Api-Secret-Token'];
  if (incomingSecret !== WEBHOOK_SECRET) return json(401, { ok: false, error: 'Unauthorized' });

  try {
    const update = JSON.parse(event.body || '{}');
    if (update.callback_query) {
      const chatId = String(update.callback_query.message?.chat?.id || '');
      const actorId = String(update.callback_query.from?.id || '');
      await answerCallback(update.callback_query.id);
      if (!isAllowed(actorId) || !isAllowed(chatId)) return json(200, { ok: true });
      await handleCallback(chatId, update.callback_query.data || '');
      return json(200, { ok: true });
    }
    const message = update.message;
    if (!message?.text) return json(200, { ok: true });
    const chatId = String(message.chat.id);
    const text = message.text.trim();

    if (ALLOWED_CHAT_IDS.size === 0) {
      await sendMessage(chatId, `Bot sudah menerima pesan. Chat ID Anda: ${chatId}\n\nAdmin: masukkan satu atau beberapa Chat ID yang diizinkan ke Environment Variable TELEGRAM_ALLOWED_CHAT_ID di Netlify, pisahkan dengan koma, lalu deploy ulang.`);
      return json(200, { ok: true });
    }
    if (!isAllowed(chatId)) {
      await sendMessage(chatId, 'Maaf, akun Telegram ini tidak diizinkan menggunakan Nyemilflow.');
      return json(200, { ok: true });
    }

    if (/^\/start(?:@\w+)?$/i.test(text) || /^\/help(?:@\w+)?$/i.test(text)) {
      await sendMessage(chatId, 'Halo! Saya Nyemilflow Assistant.\n\nPerintah yang tersedia:\n/bahan Nama bahan 1 L harga 20000\n/hpp 60%: Susu UHT 100 ml, Gula 20 gr\n/harga 4800 60%\n\nContoh input bahan:\n/bahan Susu UHT 1 L harga 20000\n\nSatuan didukung: gr, kg, ml, L, pcs, dus, karton, pack, botol, sachet, cup.');
    } else if (/^\/bahan(?:@\w+)?\s+/i.test(text)) {
      const item = parseIngredient(text.replace(/^\/bahan(?:@\w+)?\s*/i, ''));
      if (!item) {
        await sendMessage(chatId, 'Format belum terbaca. Contoh:\n/bahan Susu UHT 1 L harga 20000\n\nGunakan nama bahan, isi kemasan + satuan, lalu harga beli.');
      } else {
        const callback = encodeIngredient(item);
        if (Buffer.byteLength(callback, 'utf8') > 64) {
          await sendMessage(chatId, 'Nama atau detail bahan terlalu panjang untuk tombol konfirmasi. Coba singkat nama bahan, lalu kirim ulang.');
        } else {
          await sendMessage(chatId, `Periksa data bahan baku:\n\nNama: ${item.name}\nIsi: ${item.pack} ${item.unit}\nHarga beli: ${rupiah(item.price)}\nHarga per ${item.unit}: ${rupiah(item.price / item.pack)}\n\nSimpan ke database Nyemilflow?`, {
            reply_markup: { inline_keyboard: [[{ text: 'Simpan bahan', callback_data: callback }, { text: 'Batal', callback_data: 'cancel' }]] }
          });
        }
      }
    } else if (/^\/hpp(?:@\w+)?\s+/i.test(text)) {
      const request = parseHpp(text.replace(/^\/hpp(?:@\w+)?\s*/i, ''));
      if (!request) {
        await sendMessage(chatId, 'Format HPP belum terbaca. Contoh:\n/hpp 60%: Susu UHT 100 ml, Gula 20 gr\n\nPersentase adalah target margin kotor.');
      } else {
        const data = await getAll();
        const result = calculateHpp(request, data.ingredients || []);
        if (result.error) await sendMessage(chatId, result.error);
        else await sendMessage(chatId, formatHpp(result));
      }
    } else if (/^\/harga(?:@\w+)?\s+/i.test(text)) {
      const m = text.match(/([\d.,]+)\s+(\d{1,2})\s*%?/);
      if (!m) await sendMessage(chatId, 'Format: /harga 4800 60%\nArtinya HPP Rp4.800 dengan target margin 60%.');
      else {
        const cost = number(m[1]); const margin = Number(m[2]);
        if (!(cost > 0) || margin <= 0 || margin >= 95) await sendMessage(chatId, 'Masukkan HPP lebih dari 0 dan margin antara 1–94%.');
        else {
          const price = Math.ceil((cost / (1 - margin / 100)) / 500) * 500;
          await sendMessage(chatId, `Rekomendasi harga jual\n\nHPP: ${rupiah(cost)}\nTarget margin: ${margin}%\nHarga jual: ${rupiah(price)}\nLaba kotor: ${rupiah(price - cost)}\nMargin aktual: ${((price - cost) / price * 100).toFixed(1)}%`);
        }
      }
    } else {
      await sendMessage(chatId, 'Saya belum mengenali perintah itu. Ketik /help untuk melihat contoh penggunaan.');
    }
    return json(200, { ok: true });
  } catch (error) {
    console.error('Telegram handler error:', error);
    return json(200, { ok: true });
  }
};

function isAllowed(chatId) { return ALLOWED_CHAT_IDS.has(String(chatId)); }
function parseIngredient(s) {
  // Example: Susu UHT 1 L harga 20000 | Susu UHT 1000 ml Rp 20.000
  const m = s.match(/^(.+?)\s+([\d.,]+)\s*(gr|g|gram|kg|ml|mililiter|l|liter|pcs|pc|dus|karton|pack|botol|sachet|cup)\s+(?:harga\s*)?(?:rp\s*)?([\d.,]+)$/i);
  if (!m) return null;
  const name = m[1].trim().slice(0, 40);
  const pack = number(m[2]);
  let unit = normalizeUnit(m[3]);
  const price = number(m[4]);
  if (!name || pack <= 0 || price <= 0) return null;
  if (unit === 'L') { unit = 'ml'; return { name, pack: pack * 1000, unit, price }; }
  if (unit === 'kg') { unit = 'gr'; return { name, pack: pack * 1000, unit, price }; }
  return { name, pack, unit, price };
}
function parseHpp(s) {
  let margin = 60;
  const head = s.match(/^(\d{1,2})\s*%\s*:\s*/);
  if (head) { margin = Number(head[1]); s = s.slice(head[0].length); }
  if (margin < 1 || margin > 94) return null;
  const lines = s.split(/[,;\n]+/).map(part => {
    const m = part.trim().match(/^(.+?)\s+([\d.,]+)\s*(gr|g|gram|kg|ml|mililiter|l|liter|pcs|pc|dus|karton|pack|botol|sachet|cup)$/i);
    return m ? { name: m[1].trim(), qty: number(m[2]), unit: normalizeUnit(m[3]) } : null;
  });
  if (!lines.length || lines.some(x => !x || !(x.qty > 0))) return null;
  return { margin, lines };
}
function calculateHpp(request, ingredients) {
  let total = 0; const details = [];
  for (const line of request.lines) {
    const ing = ingredients.find(x => String(x.name || '').toLowerCase() === line.name.toLowerCase());
    if (!ing) return { error: `Bahan “${line.name}” belum ditemukan di database. Tambahkan dahulu dengan perintah /bahan.` };
    const factorInput = unitFactor(line.unit), factorStored = unitFactor(normalizeUnit(ing.unit));
    if (!factorInput || !factorStored || factorInput.group !== factorStored.group) return { error: `Satuan ${line.unit} untuk ${line.name} tidak cocok dengan satuan database (${ing.unit}).` };
    const qtyStored = line.qty * factorInput.factor / factorStored.factor;
    const cost = Number(ing.price) / Number(ing.pack || 1) * qtyStored;
    total += cost; details.push({ name: ing.name, qty: line.qty, unit: line.unit, cost });
  }
  const price = Math.ceil((total / (1 - request.margin / 100)) / 500) * 500;
  return { total, price, margin: request.margin, profit: price - total, actualMargin: (price - total) / price * 100, details };
}
function unitFactor(unit) {
  const u = normalizeUnit(unit);
  if (u === 'gr') return { group: 'weight', factor: 1 };
  if (u === 'kg') return { group: 'weight', factor: 1000 };
  if (u === 'ml') return { group: 'volume', factor: 1 };
  if (u === 'L') return { group: 'volume', factor: 1000 };
  if (['pcs','dus','karton','pack','botol','sachet','cup'].includes(u)) return { group: u, factor: 1 };
  return null;
}
function normalizeUnit(u) {
  const x = String(u || '').toLowerCase().trim();
  return ({g:'gr',gram:'gr',kg:'kg',ml:'ml',mililiter:'ml',l:'L',liter:'L',pc:'pcs',pcs:'pcs'})[x] || x;
}
function encodeIngredient(x) { return `save|${encodeURIComponent(x.name)}|${x.pack}|${x.unit}|${x.price}`; }
async function handleCallback(chatId, data) {
  if (data === 'cancel') return sendMessage(chatId, 'Input bahan dibatalkan. Tidak ada data yang disimpan.');
  const p = data.split('|');
  if (p[0] !== 'save' || p.length !== 5) return sendMessage(chatId, 'Konfirmasi tidak dikenali. Silakan ulangi input bahan.');
  const item = { id: `tg${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`, name: decodeURIComponent(p[1]), pack: Number(p[2]), unit: p[3], price: Number(p[4]) };
  if (!item.name || !(item.pack > 0) || !(item.price > 0)) return sendMessage(chatId, 'Data tidak valid. Silakan ulangi.');
  const all = await getAll();
  const duplicate = (all.ingredients || []).find(x => String(x.name).toLowerCase() === item.name.toLowerCase());
  if (duplicate) return sendMessage(chatId, `Bahan “${item.name}” sudah ada di database. Agar tidak membuat duplikasi, perbarui datanya melalui webapps terlebih dahulu.`);
  await appsScript({ action: 'upsert', table: 'ingredients', row: item });
  await sendMessage(chatId, `Berhasil disimpan ke Google Sheets!\n\n${item.name}\n${item.pack} ${item.unit}\n${rupiah(item.price)}\n\nBahan sudah tersedia untuk perhitungan HPP.`);
}
async function getAll() { return appsScript({ action: 'getAll' }); }
async function appsScript(payload) {
  const response = await fetch(APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...payload, token: API_SECRET }) });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || 'Google Sheets API gagal');
  return data.data;
}
async function sendMessage(chatId, text, extra = {}) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text, ...extra }) });
  if (!response.ok) throw new Error('Telegram sendMessage gagal');
}
async function answerCallback(id) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callback_query_id: id }) });
}
function number(v) {
  let s = String(v).trim().replace(/[^\d,.-]/g, '');
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s) || 0;
}
function rupiah(v) { return 'Rp' + Math.round(v).toLocaleString('id-ID'); }
function json(statusCode, body) { return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }; }
function formatHpp(r) {
  return `Rincian HPP per porsi\n\n${r.details.map(x => `• ${x.name}: ${x.qty} ${x.unit} = ${rupiah(x.cost)}`).join('\n')}\n\nTotal HPP: ${rupiah(r.total)}\nTarget margin: ${r.margin}%\nRekomendasi harga jual: ${rupiah(r.price)}\nLaba kotor: ${rupiah(r.profit)}\nMargin aktual: ${r.actualMargin.toFixed(1)}%\n\nHarga dibulatkan ke atas kelipatan Rp500. Belum termasuk biaya tambahan lain/pajak.`;
}
