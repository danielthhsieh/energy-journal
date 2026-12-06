// Google Apps Script - 能量日誌表單提交處理（覆蓋模式 + 預填充 + CORS 支持）

const SHEET_ID = "1D3Hc6B4_lh3Xe2pU8oimymfDyZHLC86iVBAa95eEDNg";
const SHEET_NAME = "能量日誌";

// F4：後端版本。所有 JSON 回應都帶 version，前端與 curl ?ping=1 可據此確認部署已生效。
// 每次改後端且需要部署時 +1。
const BACKEND_VERSION = 8;   // 5：W1 週記；6：週記帶每天的分數、活動與單日筆記（寫回「能量日誌」B～D、E～H、J），區間讀取納入只有活動或文字的日子；7：S1 重訓（讀上次紀錄、寫入「重訓」工作表）；8：S2 重訓區間讀取（日曆與部位色階）

// F0：跳過標記欄位（K 欄）。一列資料共 11 欄：A 日期 … J 反思，K 跳過
const COL_SKIP = 11;
const ROW_WIDTH = 11;
const SKIP_HEADER = "跳過";

// F0：確保 K1 標題存在。K1 為空才寫，不覆蓋既有內容。
function ensureSkipHeader(sheet) {
  const cell = sheet.getRange(1, COL_SKIP);
  const v = cell.getValue();
  if (v === "" || v === null) {
    cell.setValue(SKIP_HEADER);
    Logger.log("F0：已建立 K1 標題「" + SKIP_HEADER + "」");
    return true;
  }
  if (v !== SKIP_HEADER) {
    Logger.log("⚠️ F0：K1 已有其他內容「" + v + "」，未覆蓋");
  }
  return false;
}

// F0：一次性設定。在 Apps Script 編輯器手動執行一次即可。
function setupF0() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME);
  const created = ensureSkipHeader(sheet);
  Logger.log(created ? "✓ setupF0 完成：K1 = 跳過" : "✓ setupF0：K1 已存在，無需變更（值：" + sheet.getRange(1, COL_SKIP).getValue() + "）");
}

// ===== W1：週記 =====
// 獨立工作表「週記」，一週一列，以 A 欄週一日期為鍵覆蓋寫入。不碰「能量日誌」工作表。
const WEEKLY_SHEET_NAME = "週記";
const WEEKLY_HEADERS = [
  "週一", "標題", "壓力", "清晰", "電量",
  "散步次數", "冥想次數", "重訓次數", "跑步次數",
  "心理狀態變化", "做了哪些事", "感謝", "反思", "呼應隨想卡", "更新時間"
];
const WEEKLY_WIDTH = WEEKLY_HEADERS.length;   // 15 欄：A～O
const WEEKLY_TEXT_MAX = 1000;
const WEEKLY_RANGE_MAX_WEEKS = 26;
// 欄位 key（前端與 JSON 用）→ 欄位索引（0 起算）
const WEEKLY_SCORE_KEYS = ["壓力", "清晰", "電量"];                       // C～E
const WEEKLY_COUNT_KEYS = ["散步", "冥想", "重訓", "跑步"];               // F～I
const WEEKLY_TEXT_KEYS = ["心理狀態變化", "做了哪些事", "感謝", "反思"];   // J～M

// 取得（必要時建立）週記工作表與標題列。A1 為空才寫標題，不覆蓋既有內容。
function getWeeklySheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(WEEKLY_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(WEEKLY_SHEET_NAME);
    Logger.log("W1：已建立工作表「" + WEEKLY_SHEET_NAME + "」");
  }
  const a1 = sheet.getRange(1, 1).getValue();
  if (a1 === "" || a1 === null) {
    sheet.getRange(1, 1, 1, WEEKLY_WIDTH).setValues([WEEKLY_HEADERS]);
    sheet.setFrozenRows(1);
    Logger.log("W1：已寫入標題列");
  }
  return sheet;
}

// W1：一次性設定。在 Apps Script 編輯器手動執行一次即可（不執行也行，第一次寫入時會自動建立）。
function setupWeekly() {
  const sheet = getWeeklySheet();
  Logger.log("✓ setupWeekly：工作表「" + sheet.getName() + "」，標題列 = " + sheet.getRange(1, 1, 1, WEEKLY_WIDTH).getValues()[0].join(" | "));
}

function parseTaipeiDate(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd))) return null;
  const d = new Date(ymd + "T00:00:00+08:00");
  return isNaN(d.getTime()) ? null : d;
}
function fmtTaipei(d) {
  return Utilities.formatDate(d, "Asia/Taipei", "yyyy-MM-dd");
}
// 週一檢查：以台灣時區的星期幾判斷（"u" 週一=1）
function isMonday(d) {
  return Utilities.formatDate(d, "Asia/Taipei", "u") === "1";
}

function weeklyRowToObject(r) {
  const num = v => (typeof v === "number" ? v : null);
  const obj = { week: fmtTaipei(r[0]), 標題: r[1] || "" };
  WEEKLY_SCORE_KEYS.forEach((k, i) => { obj[k] = num(r[2 + i]); });
  WEEKLY_COUNT_KEYS.forEach((k, i) => { obj[k] = num(r[5 + i]); });
  WEEKLY_TEXT_KEYS.forEach((k, i) => { obj[k] = r[9 + i] ? String(r[9 + i]) : ""; });
  obj.呼應隨想卡 = r[13] ? String(r[13]) : "";
  obj.更新時間 = r[14] instanceof Date ? r[14].toISOString() : "";
  return obj;
}

// 讀出所有週記列：[{ row, week, values }]
function readWeeklyRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, WEEKLY_WIDTH).getValues();
  const out = [];
  for (let i = 0; i < values.length; i++) {
    if (!(values[i][0] instanceof Date)) continue;
    out.push({ row: i + 2, week: fmtTaipei(values[i][0]), values: values[i] });
  }
  return out;
}

// GET ?week=YYYY-MM-DD（週一）
function doGetWeek(weekStr) {
  const d = parseTaipeiDate(weekStr);
  if (!d || !isMonday(d)) return jsonOut({ success: false, error: "week 必須是週一的 YYYY-MM-DD" });
  const sheet = getWeeklySheet();
  const hit = readWeeklyRows(sheet).find(x => x.week === weekStr);
  if (!hit) return jsonOut({ success: true, found: false, week: weekStr });
  return jsonOut({ success: true, found: true, week: weekStr, data: weeklyRowToObject(hit.values) });
}

// GET ?weeksFrom=YYYY-MM-DD&weeksTo=YYYY-MM-DD（含頭尾；只回傳有寫的週）
function doGetWeeks(fromStr, toStr) {
  const from = parseTaipeiDate(fromStr), to = parseTaipeiDate(toStr);
  if (!from || !to || from > to) return jsonOut({ success: false, error: "日期格式錯誤或 weeksFrom 晚於 weeksTo" });
  if ((to - from) / 86400000 > WEEKLY_RANGE_MAX_WEEKS * 7) {
    return jsonOut({ success: false, error: "區間上限 " + WEEKLY_RANGE_MAX_WEEKS + " 週" });
  }
  const sheet = getWeeklySheet();
  const weeks = readWeeklyRows(sheet)
    .filter(x => x.week >= fromStr && x.week <= toStr)
    .map(x => weeklyRowToObject(x.values))
    .sort((a, b) => (a.week < b.week ? -1 : 1));
  return jsonOut({ success: true, weeksFrom: fromStr, weeksTo: toStr, weeks: weeks });
}

// POST { type: "week", week, 標題, 壓力…, 心理狀態變化…, 呼應隨想卡, days: [{ date, 壓力分數…, 散步…, 反思 }] }
// 所有內容欄位都選填；分數 1～10 或 null（寫空白）。
// days 只放有改動的日子，寫回「能量日誌」（見 writeWeekDays）；F～I 次數由後端從日誌計算，不吃前端送的值。
function doPostWeek(data) {
  const d = parseTaipeiDate(data.week);
  if (!d || !isMonday(d)) return jsonOut({ success: false, error: "week 必須是週一的 YYYY-MM-DD" });
  const weekStr = fmtTaipei(d);

  const score = v => (typeof v === "number" && v >= 1 && v <= 10 ? Math.round(v) : "");
  const text = v => (typeof v === "string" ? v.slice(0, WEEKLY_TEXT_MAX) : "");

  const newRow = [d, text(data.標題).slice(0, 100)];
  WEEKLY_SCORE_KEYS.forEach(k => newRow.push(score(data[k])));
  WEEKLY_COUNT_KEYS.forEach(() => newRow.push(""));   // 稍後以日誌計算的快照填入
  WEEKLY_TEXT_KEYS.forEach(k => newRow.push(text(data[k])));
  newRow.push(text(data.呼應隨想卡));
  newRow.push(new Date());

  // v6：每天的活動與單日筆記。先驗證全部，有一筆不合就整包拒絕，什麼都不寫
  const days = Array.isArray(data.days) ? data.days : [];
  const weekDates = [];
  for (let i = 0; i < 7; i++) weekDates.push(fmtTaipei(new Date(d.getTime() + i * 86400000)));
  for (let i = 0; i < days.length; i++) {
    if (weekDates.indexOf(days[i] && days[i].date) < 0) {
      return jsonOut({ success: false, error: "days 的日期必須在這一週內：" + (days[i] && days[i].date) });
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const daysWritten = writeWeekDays(days);
    // 週記的 F～I 存「送出當下」從日誌算出的次數快照，方便只讀週記工作表的人
    const counts = countWeekActivities(weekDates);
    WEEKLY_COUNT_KEYS.forEach((k, i) => { newRow[5 + i] = counts[k]; });

    const sheet = getWeeklySheet();
    const hit = readWeeklyRows(sheet).find(x => x.week === weekStr);
    const targetRow = hit ? hit.row : Math.max(sheet.getLastRow(), 1) + 1;
    sheet.getRange(targetRow, 1, 1, WEEKLY_WIDTH).setValues([newRow]);
    Logger.log("W1：" + (hit ? "更新" : "新增") + "週記 " + weekStr + " 於第 " + targetRow + " 列；寫入 " + daysWritten + " 天");
    return jsonOut({
      success: true,
      message: hit ? "✓ 已更新這一週" : "✓ 已留下這一週",
      week: weekStr,
      row: targetRow,
      action: hit ? "updated" : "created",
      daysWritten: daysWritten
    });
  } finally {
    lock.releaseLock();
  }
}

// v6：把週記矩陣的每一天寫回「能量日誌」。只動 B～D（分數）、E～H（活動）、J（反思）；
// 感恩 I 一律不碰。分數：1～10 寫入，null 寫空白（可只填其中幾題）；該天有任一分數時跳過 K 改為 FALSE。
// 送來的欄位才寫，沒送的欄位不動。該日期沒有列時，有內容才新增一列。
const DAY_ACT_KEYS = ["散步", "冥想", "重訓", "跑步"];   // E～H
const DAY_SCORE_KEYS = ["壓力分數", "思路清晰度", "睡前電量"];   // B～D
const DAY_NOTE_MAX = 1000;

function writeWeekDays(days) {
  if (!days.length) return 0;
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const rowOf = {};
  if (lastRow > 1) {
    const dates = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < dates.length; i++) {
      if (dates[i][0] instanceof Date) rowOf[fmtTaipei(dates[i][0])] = i + 2;
    }
  }
  let appendAt = lastRow + 1;
  let written = 0;
  const scoreOf = v => (typeof v === "number" && v >= 1 && v <= 10 ? Math.round(v) : "");
  days.forEach(day => {
    const acts = DAY_ACT_KEYS.map(k => day[k] === true);
    const hasNote = typeof day.反思 === "string";
    const note = hasNote ? day.反思.slice(0, DAY_NOTE_MAX) : null;
    const hasScores = DAY_SCORE_KEYS.some(k => Object.prototype.hasOwnProperty.call(day, k));
    const scores = DAY_SCORE_KEYS.map(k => scoreOf(day[k]));
    const anyScore = scores.some(v => v !== "");
    let row = rowOf[day.date];
    if (!row) {
      if (!acts.some(Boolean) && !(note && note.trim()) && !anyScore) return;   // 空的一天不新增列
      row = appendAt++;
      sheet.getRange(row, 1, 1, ROW_WIDTH).setValues([[
        new Date(day.date + "T00:00:00+08:00"), scores[0], scores[1], scores[2],
        acts[0], acts[1], acts[2], acts[3], "", note || "", false
      ]]);
      rowOf[day.date] = row;
    } else {
      if (hasScores) {
        sheet.getRange(row, 2, 1, 3).setValues([scores]);
        if (anyScore) sheet.getRange(row, COL_SKIP).setValue(false);   // 有分數就不再是「跳過」
      }
      sheet.getRange(row, 5, 1, 4).setValues([acts]);
      if (hasNote) sheet.getRange(row, 10).setValue(note);
    }
    written++;
  });
  return written;
}

// 從「能量日誌」數這一週每種活動有幾天
function countWeekActivities(weekDates) {
  const counts = {};
  DAY_ACT_KEYS.forEach(k => { counts[k] = 0; });
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return counts;
  const values = sheet.getRange(2, 1, lastRow - 1, 8).getValues();
  values.forEach(r => {
    if (!(r[0] instanceof Date) || weekDates.indexOf(fmtTaipei(r[0])) < 0) return;
    DAY_ACT_KEYS.forEach((k, i) => { if (r[4 + i] === true) counts[k]++; });
  });
  return counts;
}

// ===== S1：重訓 =====
// 獨立工作表「重訓」，一列一段（同一動作、同重量同次數的連續組）。
// 寫入以「日期＋場次＋動作」為單位覆蓋：重送同一個動作會取代它，不同動作則加在後面，
// 所以同一天分兩次送出不會互相蓋掉，重試也不會重複。
const STRENGTH_SHEET_NAME = "重訓";
const STRENGTH_HEADERS = [
  "日期", "場次", "動作順序", "段序", "動作 ID", "動作名稱", "重量", "重量寫法",
  "次數", "組數", "RPE", "備註", "原文", "來源", "更新時間"
];
const STRENGTH_WIDTH = STRENGTH_HEADERS.length;   // 15 欄：A～O
const STRENGTH_SESSIONS = ["教練課", "自主"];
const STRENGTH_LOAD_LABELS = ["kg", "每手kg", "lb", "空槓+kg", "輔助kg", "自體重", "彈力帶"];
const STRENGTH_MAX_SEGMENTS = 200;
const STRENGTH_NAME_MAX = 60;
const STRENGTH_NOTE_MAX = 300;
const COL_STRENGTH_DAY = 7;   // 「能量日誌」G 欄（重訓）

// 取得（必要時建立）重訓工作表與標題列。A1 為空才寫標題，不覆蓋既有內容。
function getStrengthSheet() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(STRENGTH_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(STRENGTH_SHEET_NAME);
    Logger.log("S1：已建立工作表「" + STRENGTH_SHEET_NAME + "」");
  }
  const a1 = sheet.getRange(1, 1).getValue();
  if (a1 === "" || a1 === null) {
    sheet.getRange(1, 1, 1, STRENGTH_WIDTH).setValues([STRENGTH_HEADERS]);
    sheet.setFrozenRows(1);
    Logger.log("S1：已寫入標題列");
  }
  return sheet;
}

// 動作的鍵：有 ID 用 ID，「其他」用名稱
function strengthKey(id, name) {
  return id ? String(id) : "name:" + String(name);
}

// 讀出所有重訓列：[{ row, date, session, key, values }]
function readStrengthRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, STRENGTH_WIDTH).getValues();
  const out = [];
  for (let i = 0; i < values.length; i++) {
    const r = values[i];
    if (!(r[0] instanceof Date) || !r[5]) continue;
    out.push({ row: i + 2, date: fmtTaipei(r[0]), session: String(r[1] || ""), key: strengthKey(r[4], r[5]), values: r });
  }
  return out;
}

function strengthSegment(r) {
  const num = v => (typeof v === "number" ? v : null);
  return {
    order: num(r[2]), seq: num(r[3]),
    id: r[4] ? String(r[4]) : "", name: String(r[5] || ""),
    weight: num(r[6]), load: String(r[7] || ""),
    reps: num(r[8]), sets: num(r[9]), rpe: num(r[10]),
    note: r[11] ? String(r[11]) : ""
  };
}

// GET ?strengthLast=1
// 每個動作最近一次的所有段：{ last: { 鍵: { date, session, segments: [...] } } }
// 同一天兩個場次都做過同一個動作時，取工作表裡排在後面的那一場。
function doGetStrengthLast() {
  const rows = readStrengthRows(getStrengthSheet());
  const latest = {};   // key → { date, session }
  rows.forEach(x => {
    const cur = latest[x.key];
    if (!cur || x.date >= cur.date) latest[x.key] = { date: x.date, session: x.session };
  });
  const last = {};
  rows.forEach(x => {
    const pick = latest[x.key];
    if (x.date !== pick.date || x.session !== pick.session) return;
    if (!last[x.key]) last[x.key] = { date: pick.date, session: pick.session, segments: [] };
    last[x.key].segments.push(strengthSegment(x.values));
  });
  Object.keys(last).forEach(k => {
    last[k].segments.sort((a, b) => (a.order - b.order) || (a.seq - b.seq));
  });
  return jsonOut({ success: true, count: Object.keys(last).length, last: last });
}

// S2：GET ?strengthFrom=YYYY-MM-DD&strengthTo=YYYY-MM-DD
// 區間內所有段：{ from, to, rows: [{ date, session, order, seq, id, name, weight, load, reps, sets, rpe, note }] }
// 依日期、同一天裡場次在工作表的先後、動作順序、段序排好。
const STRENGTH_RANGE_MAX_DAYS = 1000;
function doGetStrengthLog(fromStr, toStr) {
  const from = parseTaipeiDate(fromStr);
  const to = parseTaipeiDate(toStr);
  if (!from || !to || from > to) {
    return jsonOut({ success: false, error: "日期格式錯誤或 from 晚於 to" });
  }
  if (Math.round((to - from) / 86400000) + 1 > STRENGTH_RANGE_MAX_DAYS) {
    return jsonOut({ success: false, error: "區間上限 " + STRENGTH_RANGE_MAX_DAYS + " 天" });
  }
  const f = fmtTaipei(from), t = fmtTaipei(to);
  const firstSeen = {};   // 日期＋場次 → 第一次出現的列，決定同一天兩場的先後
  const picked = [];
  readStrengthRows(getStrengthSheet()).forEach(x => {
    if (x.date < f || x.date > t) return;
    const sk = x.date + "|" + x.session;
    if (!(sk in firstSeen)) firstSeen[sk] = x.row;
    picked.push(x);
  });
  picked.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const sa = firstSeen[a.date + "|" + a.session], sb = firstSeen[b.date + "|" + b.session];
    if (sa !== sb) return sa - sb;
    const ga = strengthSegment(a.values), gb = strengthSegment(b.values);
    return ((ga.order || 0) - (gb.order || 0)) || ((ga.seq || 0) - (gb.seq || 0)) || (a.row - b.row);
  });
  const rows = picked.map(x => {
    const seg = strengthSegment(x.values);
    seg.date = x.date;
    seg.session = x.session;
    return seg;
  });
  return jsonOut({ success: true, from: f, to: t, rows: rows });
}

// POST { type: "strength", date, session, segments: [{ id, name, load, weight, reps, sets, rpe, note }] }
// segments 依動作分組、依送出順序排；同一動作的段要連在一起。數字欄都可為 null（C4：只有動作名必填）。
// 先驗證全部，有一筆不合就整包拒絕，什麼都不寫。
function doPostStrength(data) {
  const d = parseTaipeiDate(data.date);
  if (!d) return jsonOut({ success: false, error: "date 必須是 YYYY-MM-DD" });
  const dateStr = fmtTaipei(d);
  if (STRENGTH_SESSIONS.indexOf(data.session) < 0) {
    return jsonOut({ success: false, error: "session 必須是「" + STRENGTH_SESSIONS.join("」或「") + "」" });
  }
  const segs = Array.isArray(data.segments) ? data.segments : [];
  if (!segs.length) return jsonOut({ success: false, error: "沒有任何一組" });
  if (segs.length > STRENGTH_MAX_SEGMENTS) return jsonOut({ success: false, error: "一次最多 " + STRENGTH_MAX_SEGMENTS + " 段" });

  const numOrBlank = v => (typeof v === "number" && isFinite(v) && v >= 0 ? v : "");
  const clean = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i] || {};
    const name = typeof s.name === "string" ? s.name.trim().slice(0, STRENGTH_NAME_MAX) : "";
    if (!name) return jsonOut({ success: false, error: "第 " + (i + 1) + " 段沒有動作名稱" });
    if (STRENGTH_LOAD_LABELS.indexOf(s.load) < 0) return jsonOut({ success: false, error: "第 " + (i + 1) + " 段的重量寫法不認得：" + s.load });
    const id = typeof s.id === "string" ? s.id.trim().slice(0, 60) : "";
    clean.push({
      key: strengthKey(id, name), id: id, name: name, load: s.load,
      weight: numOrBlank(s.weight), reps: numOrBlank(s.reps), sets: numOrBlank(s.sets),
      rpe: (typeof s.rpe === "number" && s.rpe >= 1 && s.rpe <= 10) ? s.rpe : "",
      note: typeof s.note === "string" ? s.note.slice(0, STRENGTH_NOTE_MAX) : ""
    });
  }
  const keys = [];
  clean.forEach(c => { if (keys.indexOf(c.key) < 0) keys.push(c.key); });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getStrengthSheet();
    const existing = readStrengthRows(sheet).filter(x => x.date === dateStr && x.session === data.session);
    // 被取代的動作沿用原本的順序；新動作排在這一場最後
    const orderOf = {};
    let maxOrder = 0;
    existing.forEach(x => {
      const o = typeof x.values[2] === "number" ? x.values[2] : 0;
      if (o > maxOrder) maxOrder = o;
      if (keys.indexOf(x.key) >= 0 && orderOf[x.key] === undefined) orderOf[x.key] = o;
    });
    keys.forEach(k => { if (orderOf[k] === undefined) orderOf[k] = ++maxOrder; });

    // 刪掉被取代的列（由下往上刪，列號才不會跑掉）
    const toDelete = existing.filter(x => keys.indexOf(x.key) >= 0).map(x => x.row).sort((a, b) => b - a);
    toDelete.forEach(r => sheet.deleteRow(r));

    const now = new Date();
    const seqOf = {};
    const out = clean.map(c => {
      seqOf[c.key] = (seqOf[c.key] || 0) + 1;
      return [d, data.session, orderOf[c.key], seqOf[c.key], c.id, c.name, c.weight, c.load,
              c.reps, c.sets, c.rpe, c.note, "", "手填", now];
    });
    const start = Math.max(sheet.getLastRow(), 1) + 1;
    sheet.getRange(start, 1, out.length, STRENGTH_WIDTH).setValues(out);
    sheet.getRange(start, 1, out.length, 1).setNumberFormat("yyyy-mm-dd");
    sheet.getRange(start, 15, out.length, 1).setNumberFormat("yyyy-mm-dd hh:mm");

    const dayMarked = markStrengthDay(dateStr);
    Logger.log("S1：" + dateStr + " " + data.session + " 寫入 " + keys.length + " 個動作、" + out.length + " 段；取代 " + toDelete.length + " 列");
    return jsonOut({
      success: true,
      message: "✓ 已存好",
      date: dateStr,
      session: data.session,
      exercises: keys.length,
      segments: out.length,
      replaced: toDelete.length,
      dayMarked: dayMarked
    });
  } finally {
    lock.releaseLock();
  }
}

// 把「能量日誌」那一天的 G 欄（重訓）設為 TRUE。該日期沒有列時新增一列（其他活動 FALSE、其他欄空白）。
function markStrengthDay(dateStr) {
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const dates = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < dates.length; i++) {
      if (dates[i][0] instanceof Date && fmtTaipei(dates[i][0]) === dateStr) {
        sheet.getRange(i + 2, COL_STRENGTH_DAY).setValue(true);
        return true;
      }
    }
  }
  sheet.getRange(lastRow + 1, 1, 1, ROW_WIDTH).setValues([[
    new Date(dateStr + "T00:00:00+08:00"), "", "", "", false, false, true, false, "", "", false
  ]]);
  return true;
}

// 處理 CORS preflight 請求（OPTIONS）
function doOptions(e) {
  return ContentService.createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

// ===== F1：區間讀取 =====
// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD
// 只回傳「有資料」的列：B/C/D 任一為數字、K 為 TRUE、任一活動為 TRUE，或感恩／反思有字。預填的空列（活動全 FALSE、無文字）不回傳。
const RANGE_MAX_DAYS = 60;

function doGetRange(fromStr, toStr) {
  const from = new Date(fromStr + "T00:00:00+08:00");
  const to = new Date(toStr + "T00:00:00+08:00");
  if (isNaN(from.getTime()) || isNaN(to.getTime()) || from > to) {
    return jsonOut({ success: false, error: "日期格式錯誤或 from 晚於 to" });
  }
  const spanDays = Math.round((to - from) / 86400000) + 1;
  if (spanDays > RANGE_MAX_DAYS) {
    return jsonOut({ success: false, error: "區間上限 " + RANGE_MAX_DAYS + " 天" });
  }

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const rows = [];

  if (lastRow > 1) {
    const values = sheet.getRange(2, 1, lastRow - 1, ROW_WIDTH).getValues();
    for (let i = 0; i < values.length; i++) {
      const r = values[i];
      const cellDate = r[0];
      if (!(cellDate instanceof Date)) continue;
      const ds = Utilities.formatDate(cellDate, "Asia/Taipei", "yyyy-MM-dd");
      if (ds < fromStr || ds > toStr) continue;

      const isSkip = r[COL_SKIP - 1] === true;
      const hasScore = [r[1], r[2], r[3]].some(v => typeof v === "number");
      // v6：只有活動或文字的日子也算有資料（週記的每日矩陣會寫出這種列）
      const hasAct = [r[4], r[5], r[6], r[7]].some(v => v === true);
      const hasText = [r[8], r[9]].some(v => typeof v === "string" && v.trim() !== "");
      if (!isSkip && !hasScore && !hasAct && !hasText) continue;   // 預填空列

      rows.push({
        date: ds,
        壓力分數: typeof r[1] === "number" ? r[1] : null,
        思路清晰度: typeof r[2] === "number" ? r[2] : null,
        睡前電量: typeof r[3] === "number" ? r[3] : null,
        散步: r[4] === true,
        冥想: r[5] === true,
        重訓: r[6] === true,
        跑步: r[7] === true,
        輕量感恩: r[8] || "",
        反思: r[9] || "",
        跳過: isSkip
      });
    }
  }

  Logger.log("F1 區間 " + fromStr + "～" + toStr + "：" + rows.length + " 筆有資料");
  return jsonOut({ success: true, from: fromStr, to: toStr, rows: rows });
}

function jsonOut(obj) {
  obj.version = BACKEND_VERSION;   // F4
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== GET 請求：讀取當天資料（預填充用）=====
function doGet(e) {
  try {
    // F4：部署健康檢查
    if (e.parameter.ping) {
      return jsonOut({ success: true, time: new Date().toISOString() });
    }

    // W1：週記
    if (e.parameter.week) {
      return doGetWeek(String(e.parameter.week));
    }
    if (e.parameter.weeksFrom && e.parameter.weeksTo) {
      return doGetWeeks(String(e.parameter.weeksFrom), String(e.parameter.weeksTo));
    }

    // S1：重訓的上次紀錄
    if (e.parameter.strengthLast) {
      return doGetStrengthLast();
    }
    // S2：重訓區間（日曆、部位色階）
    if (e.parameter.strengthFrom && e.parameter.strengthTo) {
      return doGetStrengthLog(String(e.parameter.strengthFrom), String(e.parameter.strengthTo));
    }

    // F1：有 from 與 to 走區間讀取；否則沿用單日邏輯
    if (e.parameter.from && e.parameter.to) {
      return doGetRange(String(e.parameter.from), String(e.parameter.to));
    }

    // 獲取查詢日期（如果沒提供，預設為今天）
    const dateParam = e.parameter.date || Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
    
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    
    const lastRow = sheet.getLastRow();
    
    // 搜尋該日期的記錄
    if (lastRow > 1) {
      const dateRange = sheet.getRange(2, 1, lastRow - 1, 1);
      const dateValues = dateRange.getValues();
      
      for (let i = 0; i < dateValues.length; i++) {
        const cellDate = dateValues[i][0];
        if (cellDate instanceof Date) {
          const cellDateString = Utilities.formatDate(cellDate, "Asia/Taipei", "yyyy-MM-dd");
          if (cellDateString === dateParam) {
            // 找到該日期的記錄，讀取全列資料
            const recordRow = i + 2;
            const recordData = sheet.getRange(recordRow, 1, 1, ROW_WIDTH).getValues()[0];
            const isSkip = recordData[COL_SKIP - 1] === true;   // F0
            
            // 檢查是否至少有一個欄位有值（B到J欄，即 recordData[1] 到 recordData[9]）；跳過標記本身也算有值
            const hasValue = isSkip || recordData.slice(1, 10).some(cell => {
              if (cell === null || cell === undefined || cell === '') return false;
              if (typeof cell === 'boolean') return true; // 布林值（活動按鈕）算有值
              if (typeof cell === 'number') return cell !== 0; // 數字非零算有值
              if (typeof cell === 'string') return cell.trim().length > 0; // 字串非空算有值
              return false;
            });
            
            if (hasValue) {
              // 有實際資料
              const response = {
                success: true,
                found: true,
                date: dateParam,
                data: {
                  壓力分數: recordData[1] || null,
                  思路清晰度: recordData[2] || null,
                  睡前電量: recordData[3] || null,
                  散步: recordData[4] === true,
                  冥想: recordData[5] === true,
                  重訓: recordData[6] === true,
                  跑步: recordData[7] === true,
                  輕量感恩: recordData[8] || "",
                  反思: recordData[9] || "",
                  跳過: isSkip                       // F0
                }
              };
              
              Logger.log("找到 " + dateParam + " 的有效記錄於第 " + recordRow + " 行");
              
              return jsonOut(response);
            } else {
              // 日期存在但全部欄位都是空值
              Logger.log("找到 " + dateParam + " 的日期但沒有實際資料");
              return jsonOut({ 
                  success: true, 
                  found: false, 
                  date: dateParam,
                  message: "日期存在但沒有填寫資料" 
                });
            }
          }
        }
      }
    }
    
    // 沒找到該日期的記錄
    Logger.log("未找到 " + dateParam + " 的記錄");
    return jsonOut({ 
        success: true, 
        found: false, 
        date: dateParam,
        message: "今天還沒有記錄" 
      });
      
  } catch (error) {
    Logger.log("❌ doGet 錯誤: " + error.toString());
    return jsonOut({ 
        success: false, 
        error: error.toString() 
      });
  }
}

// ===== POST 請求：提交表單資料（覆蓋模式）=====
function doPost(e) {
  try {
    // 解析請求數據
    const data = JSON.parse(e.postData.contents);

    // W1：週記走自己的工作表；沒有 type 的一律當日誌（舊前端不受影響）
    if (data.type === "week") {
      return doPostWeek(data);
    }
    // S1：重訓走「重訓」工作表
    if (data.type === "strength") {
      return doPostStrength(data);
    }

    // F0：跳過模式。分數三欄寫成空白（不是 0），活動與文字照送來的值寫入
    const skip = data.跳過 === true;

    // 驗證必要欄位（跳過模式不需要分數）
    if (!data.date || (!skip && (data.壓力分數 === undefined || data.思路清晰度 === undefined || data.睡前電量 === undefined))) {
      return jsonOut({ success: false, error: "缺少必要欄位" });
    }
    
    // 打開 Google Sheet
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    ensureSkipHeader(sheet);   // F0：K1 標題保護
    
    // 日期格式化
    const submitDate = new Date(data.date);
    const submitDateString = Utilities.formatDate(submitDate, "Asia/Taipei", "yyyy-MM-dd");
    
    // 準備新數據
    // 一般送出：跳過欄寫 FALSE（清掉先前的記號）；跳過送出：分數寫空白、跳過欄寫 TRUE
    const newData = [
      submitDate,
      skip ? "" : data.壓力分數,
      skip ? "" : data.思路清晰度,
      skip ? "" : data.睡前電量,
      data.散步 === true,
      data.冥想 === true,
      data.重訓 === true,
      data.跑步 === true,
      data.輕量感恩 || "",
      data.反思 || "",
      skip
    ];
    
    // 查詢是否已存在該日期的記錄
    const lastRow = sheet.getLastRow();
    let existingRow = -1;
    
    if (lastRow > 1) {
      const dateRange = sheet.getRange(2, 1, lastRow - 1, 1);
      const dateValues = dateRange.getValues();
      
      for (let i = 0; i < dateValues.length; i++) {
        const cellDate = dateValues[i][0];
        if (cellDate instanceof Date) {
          const cellDateString = Utilities.formatDate(cellDate, "Asia/Taipei", "yyyy-MM-dd");
          if (cellDateString === submitDateString) {
            existingRow = i + 2;
            break;
          }
        }
      }
    }
    
    // 執行更新或新增
    let targetRow;
    let action;
    
    if (existingRow > 0) {
      targetRow = existingRow;
      action = "updated";
      sheet.getRange(targetRow, 1, 1, newData.length).setValues([newData]);
      Logger.log("更新第 " + targetRow + " 行的記錄");
    } else {
      targetRow = lastRow + 1;
      action = "created";
      sheet.getRange(targetRow, 1, 1, newData.length).setValues([newData]);
      Logger.log("在第 " + targetRow + " 行新增記錄");
    }
    
    // 返回成功回應
    return jsonOut({ 
        success: true, 
        message: skip ? "✓ 已留記號" : (action === "updated" ? "✓ 已更新今日記錄" : "✓ 已新增記錄"),
        date: submitDateString,
        row: targetRow,
        action: action,
        skip: skip
      });
      
  } catch (error) {
    // 記錄錯誤
    Logger.log("❌ doPost 錯誤: " + error.toString());
    Logger.log("Stack: " + error.stack);
    
    // 返回錯誤回應
    return jsonOut({ 
        success: false, 
        error: error.toString() 
      });
  }
}

// ===== 測試函數 =====
function testConnection() {
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(SHEET_NAME);
    Logger.log("✓ Sheet 已開啟: " + sheet.getName());
    Logger.log("✓ 最後一列: " + sheet.getLastRow());
    Logger.log("✓ 時區: Asia/Taipei");
    Logger.log("✓ Google Apps Script 連線測試成功");
  } catch(err) {
    Logger.log("❌ 連線失敗: " + err.toString());
  }
}

// F0：模擬一次跳過送出（會實際寫入今天的列，測試後可再用一般送出覆蓋）
function testSkipToday() {
  const today = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
  const payload = { date: today, 跳過: true, 散步: false, 冥想: false, 重訓: false, 跑步: false, 輕量感恩: "", 反思: "" };
  const res = doPost({ postData: { contents: JSON.stringify(payload) } });
  Logger.log("testSkipToday: " + res.getContent());
  Logger.log("readback: " + doGet({ parameter: { date: today } }).getContent());
}

// F1：測試區間讀取（最近 28 天）
function testReadRange() {
  const to = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
  const from = Utilities.formatDate(new Date(Date.now() - 27 * 86400000), "Asia/Taipei", "yyyy-MM-dd");
  const res = doGet({ parameter: { from: from, to: to } });
  Logger.log("testReadRange " + from + "～" + to + ": " + res.getContent().slice(0, 600));
}

// W1：只讀測試（不寫入）。讀本週與最近 8 週的週記
function testReadWeekly() {
  const today = new Date();
  const dow = Number(Utilities.formatDate(today, "Asia/Taipei", "u"));   // 週一=1
  const monday = new Date(today.getTime() - (dow - 1) * 86400000);
  const thisWeek = fmtTaipei(monday);
  const from = fmtTaipei(new Date(monday.getTime() - 7 * 7 * 86400000));
  Logger.log("本週 " + thisWeek + ": " + doGet({ parameter: { week: thisWeek } }).getContent());
  Logger.log("8 週 " + from + "～" + thisWeek + ": " + doGet({ parameter: { weeksFrom: from, weeksTo: thisWeek } }).getContent().slice(0, 600));
}

// S1：只讀測試（不寫入）。列出每個動作的上次紀錄
function testReadStrengthLast() {
  Logger.log(doGet({ parameter: { strengthLast: "1" } }).getContent().slice(0, 1500));
}

// S2：只讀測試（不寫入）。列出最近 60 天的重訓段
function testReadStrengthLog() {
  const to = new Date();
  const from = new Date(to.getTime() - 59 * 86400000);
  Logger.log(doGet({ parameter: { strengthFrom: fmtTaipei(from), strengthTo: fmtTaipei(to) } }).getContent().slice(0, 1500));
}

function testReadToday() {
  const today = Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
  Logger.log("測試讀取今天的資料: " + today);
  
  const response = doGet({
    parameter: {
      date: today
    }
  });
  
  Logger.log("Response: " + response.getContent());
}
