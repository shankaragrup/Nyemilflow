/**
 * KedaiFlow Google Sheets API
 * 1) Buat Google Spreadsheet kosong.
 * 2) Extensions > Apps Script, tempel file ini.
 * 3) Isi SPREADSHEET_ID dan API_SECRET pada Script Properties.
 * 4) Deploy > New deployment > Web app; Execute as Me, access Anyone.
 */
const TABLES = {
  ingredients:["id","name","unit","price","pack"],
  menus:["id","name","category","price","note"],
  recipes:["menuId","lines","extra","target"],
  transactions:["id","type","date","description","amount","cogs","method"]
};
function setup() {
  const ss=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID"));
  Object.keys(TABLES).forEach(name=>{
    let sh=ss.getSheetByName(name)||ss.insertSheet(name);
    if(sh.getLastRow()===0) sh.appendRow(TABLES[name]);
  });
}
function doPost(e) {
  try {
    const body=JSON.parse(e.postData.contents||"{}");
    const props=PropertiesService.getScriptProperties();
    if(body.token !== props.getProperty("API_SECRET")) throw new Error("Token API tidak valid");
    const ss=SpreadsheetApp.openById(props.getProperty("SPREADSHEET_ID"));
    Object.keys(TABLES).forEach(name=>{let sh=ss.getSheetByName(name);if(!sh){sh=ss.insertSheet(name);sh.appendRow(TABLES[name]);}});
    let data;
    if(body.action==="getAll"){
      data={};Object.keys(TABLES).forEach(name=>data[name]=readTable(ss.getSheetByName(name),TABLES[name]));
    } else if(body.action==="upsert"){
      if(!TABLES[body.table]) throw new Error("Tabel tidak dikenal");
      upsert(ss.getSheetByName(body.table),TABLES[body.table],body.row);data={saved:true};
    } else if(body.action==="delete"){
      if(!TABLES[body.table]) throw new Error("Tabel tidak dikenal");
      const sh=ss.getSheetByName(body.table),values=sh.getDataRange().getValues(),key=body.table==="recipes"?"menuId":"id",idx=TABLES[body.table].indexOf(key);
      for(let i=values.length-1;i>=1;i--) if(String(values[i][idx])===String(body.id)) sh.deleteRow(i+1);
      data={deleted:true};
    } else throw new Error("Aksi tidak dikenal");
    return output({ok:true,data});
  } catch(err) { return output({ok:false,error:err.message}); }
}
function readTable(sh,headers){
  const values=sh.getDataRange().getValues();if(values.length<2)return [];
  return values.slice(1).filter(r=>r.some(v=>v!=="")).map(r=>{
    let o={};headers.forEach((h,i)=>{let v=r[i];if(h==="date"&&v instanceof Date)v=Utilities.formatDate(v,Session.getScriptTimeZone(),"yyyy-MM-dd");if(h==="lines"&&typeof v==="string"){try{v=JSON.parse(v)}catch(e){v=[]}}o[h]=v;});return o;
  });
}
function upsert(sh,headers,row){
  if(!row)throw new Error("Data kosong");
  const key=headers.includes("id")?"id":"menuId",idx=headers.indexOf(key);
  const values=sh.getDataRange().getValues();let found=-1;
  for(let i=1;i<values.length;i++)if(String(values[i][idx])===String(row[key])){found=i+1;break;}
  const record=headers.map(h=>h==="lines"?JSON.stringify(row[h]||[]):(row[h]===undefined?"":row[h]));
  if(found>0)sh.getRange(found,1,1,headers.length).setValues([record]);else sh.appendRow(record);
}
function output(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}