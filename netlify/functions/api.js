const crypto = require("crypto");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors(), body: "" };
  if (event.httpMethod !== "POST") return json(405, { ok:false, error:"Method not allowed" });

  try {
    const payload = JSON.parse(event.body || "{}");
    const appPassword = process.env.APP_PASSWORD;
    const sessionSecret = process.env.SESSION_SECRET;
    if (!appPassword || !sessionSecret) return json(503, {ok:false,error:"Login belum dikonfigurasi. Atur APP_PASSWORD dan SESSION_SECRET di Netlify."});

    if (payload.action === "login") {
      const supplied = Buffer.from(String(payload.password || ""));
      const expected = Buffer.from(appPassword);
      if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected))
        return json(401, {ok:false,error:"Kata sandi tidak tepat."});
      const exp = Date.now() + 12 * 60 * 60 * 1000;
      const body = Buffer.from(JSON.stringify({ exp })).toString("base64url");
      const sig = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
      return json(200, {ok:true,data:{token:body+"."+sig,expiresAt:exp}});
    }

    const token = String(event.headers.authorization || event.headers.Authorization || "").replace(/^Bearer\s+/i, "");
    if (!validToken(token, sessionSecret)) return json(401, {ok:false,error:"Sesi berakhir atau belum login. Silakan login kembali."});

    const endpoint = process.env.APPS_SCRIPT_URL;
    if (!endpoint || !process.env.API_SECRET) return json(503, {ok:false,error:"APPS_SCRIPT_URL atau API_SECRET belum diatur di Netlify."});
    const response = await fetch(endpoint, {
      method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"},
      body:JSON.stringify({...payload, token:process.env.API_SECRET})
    });
    const data = await response.json();
    return json(response.ok ? 200 : response.status, data);
  } catch (e) {
    return json(502, {ok:false,error:"Gagal memproses permintaan: "+e.message});
  }
};


function validToken(token, secret) {
  try {
    const [body, signature, extra] = token.split(".");
    if (!body || !signature || extra) return false;
    const expected = crypto.createHmac("sha256", secret).update(body).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) return false;
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return Number(data.exp) > Date.now();
  } catch { return false; }
}
function json(statusCode, body) { return {statusCode,headers:cors(),body:JSON.stringify(body)}; }
function cors() { return {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"}; }
