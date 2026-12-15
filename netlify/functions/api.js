exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors(), body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers: cors(), body: JSON.stringify({ok:false,error:"Method not allowed"}) };
  const endpoint = process.env.APPS_SCRIPT_URL;
  if (!endpoint) return { statusCode: 503, headers: cors(), body: JSON.stringify({ok:false,error:"APPS_SCRIPT_URL belum diatur di Netlify"}) };
  try {
    const payload = JSON.parse(event.body || "{}");
    const response = await fetch(endpoint, { method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({...payload, token:process.env.API_SECRET || ""}) });
    const data = await response.json();
    return { statusCode:200, headers:cors(), body:JSON.stringify(data) };
  } catch (e) {
    return { statusCode:502, headers:cors(), body:JSON.stringify({ok:false,error:"Gagal menghubungi Google Sheets: "+e.message}) };
  }
};
function cors(){return {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};}