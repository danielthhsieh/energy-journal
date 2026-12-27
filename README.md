# 能量日誌 Energy Journal

一個簡潔優雅的個人晚間反思記錄工具，幫助你追蹤日常心理狀態、活動習慣和感恩時刻。

![Status](https://img.shields.io/badge/status-active-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

---

## ✨ 功能特色

### 📊 心理狀態追蹤
- **壓力分數** (1-10)：記錄一天的壓力程度
- **思路清晰度** (1-10)：評估思維的清晰度
- **睡前電量** (1-10)：入睡前的精力狀態

### 🏃 活動紀錄
- ✓ 散步
- ✓ 冥想
- ✓ 重訓
- ✓ 跑步

### 💭 反思與感恩
- **感恩日誌**：記錄今天值得感謝的事（100 字以內）
- **反思**：記錄觀察和想法（300 字以內，與週記的單日筆記共用）

### 📝 週記（W1，預設分頁）
- 一週寫一篇：這週的心理狀態（主欄）、做了什麼、感謝與反思，加上選填的整週分數
- 「這週的每一天」矩陣：每天的活動點一下勾選、✎ 留單日筆記，另一個矩陣填每天的壓力／清晰／電量（可只填幾天）；寫回「能量日誌」那一天的 B～D、E～H、J，和日誌分頁共用（後端 version 6）
- 可寫本週與往前 3 週
- 「存成隨想卡」以 `obsidian://new` 在 PKV `0-Inbox/隨想靈感和筆記` 開一張 L0 卡（格式同 2026-10-04 週記卡）；「複製 Markdown」為備援
- 草稿自動存在這台裝置，送出成功後清掉；整週的部分寫進同一份 Sheet 的「週記」工作表，F～I 為送出當下的活動次數快照
- 規格見 [docs/spec-w1-weekly-journal.md](docs/spec-w1-weekly-journal.md)

### 🏋️ 重訓（S1）
- 底部選單列「重訓」分頁：組間單手點選動作，打開時已帶入上次的重量與次數；每做完一組按一下「記一組」，也可以先選「一次記幾組」，做完好幾組再一起記
- 已記的組以表格列出，每一組的重量與次數都能直接改
- 重量寫法依器材：一般 kg、啞鈴每手、磅、Smith 空槓＋加重、輔助機台（越小越重）、自體重、彈力帶
- 每一組先存在這台裝置，網路斷了也不會不見；送出時連續相同的組合併成一段，寫進同一份 Sheet 的「重訓」工作表，並把「能量日誌」那天的重訓勾起來（後端 version 7）
- 教練課的紙本課表：目前在 Claude Code 對話裡丟照片辨識後寫入
- 規格見 [docs/spec-s1-strength-log.md](docs/spec-s1-strength-log.md)

### 🗓️ 重訓查看（S2）
- 重訓分頁上方切換「記錄｜查看」
- 月曆：有紀錄的日子上淡色，點一天列出那天每一場、每個動作的每一段（重量 · 次數 × 組數 · RPE）與備註
- 每週練到的部位：一週一張人體圖（正面＋背面），練到的肌群依量上色、引線標出肌群名稱，練得越多顏色越深；上肢的量 ×2 再比。下面附上肢／下肢／核心色塊、八週對照表，以及那週每個肌群是哪些動作、幾組
- 每個動作的主要／輔助肌群寫在 `EXERCISES`；量 ＝ 換算重量 × 次數 × 組數（自體重、彈力帶、輔助機台用體重 65kg 換算，常數 `BODY_KG`）
- 後端 version 8 新增 `?strengthFrom=&strengthTo=` 區間讀取
- 規格見 [docs/spec-s2-strength-view.md](docs/spec-s2-strength-view.md)

### 📈 週回顧（F1）
- 頁面底部選單列切換「週記／日誌／補登／回顧／重訓」五個分頁（跟著內容排在最底部，不固定）；回顧顯示最近 8 週三個分數的週趨勢（有週記分數用週記，否則用日誌週平均），Y 軸固定 1 到 10，單色、無互動
- 沒有週記分數的週，至少 2 天日誌分數才畫點；最近 8 週不足 2 週有點時只留一行留白文字
- 下方回聲一則 7 到 56 天前的日誌反思／感恩或週記文字，同一天內不換
- 後端提供 `?from=YYYY-MM-DD&to=YYYY-MM-DD` 區間端點，只回傳有分數或跳過的列（上限 60 天）

### 📅 補登（F2）
- 「補登」分頁列出今天與往前 6 天，點一天即回到日誌分頁填寫該日；不標示哪些天有沒有資料
- 非今天時標題顯示該日期與「回到今天」，送出成功後自動回到今天
- 後端不需改動

### ✅ 寫入結果驗證（F4）
- 送出改為可讀回應：後端回 `success:true` 且日期一致才算成功，否則顯示原因、保留表單、按一次重試即可
- 載入失敗時封鎖送出並提供重試，避免用預設值覆蓋既有紀錄
- 後端所有回應帶 `version`，`?ping=1` 可確認部署已生效

### 🔘 跳過標記（F0）
- 「今天不記分數，只留個記號」：分數三欄留空、活動照填，`跳過` 欄寫入 TRUE
- 讓「刻意不記」與「忘了記」在資料上分得開；設計判準見 [docs/prd-directions-2026-09.md](docs/prd-directions-2026-09.md)

### 🎨 設計亮點
- 夜色底的個人品牌視覺：D 標誌、三條線三顆子（壓力、清晰、電量）
- Dango，住在 D 裡的小狗（原創角色）：打開時從標誌走出來坐下；在日誌分頁坐在分數卡片上，跟著滑桿換表情；送出成功時出現在完成畫面。只畫圖，不影響送出的資料；系統設定「減少動態」時不走動
- 響應式設計，支持手機和桌面
- 實時字數統計
- 流暢的用戶交互動畫
- 自動檢測並更新同一日期的記錄

---

## 🛠️ 技術棧

- **前端**：HTML5 + CSS3 + Vanilla JavaScript（由 Claude Design 生成）
- **後端**：Google Apps Script
- **數據存儲**：Google Sheets
- **主題字型**：
  - Noto Serif TC（介面與數字，夜色底用明體）
  - LXGW WenKai TC（自己寫下的文字）

---

## 🚀 快速開始

### 前置需求
- Google 帳號
- GitHub 帳號（可選，用於部署）

### 安裝步驟

#### 1. 準備 Google Sheets

1. 建立新的 Google Sheet
2. 創建名為「能量日誌」的工作表
3. 添加以下欄位名稱（第一列）：
   ```
   日期 | 壓力分數 | 思路清晰度 | 睡前電量 | 散步 | 冥想 | 重訓 | 跑步 | 輕量感恩 | 反思 | 跳過
   ```
   （`跳過` 在 K 欄。若忘了加，後端第一次寫入時會自動補上標題，或在 Apps Script 編輯器執行一次 `setupF0()`）
4. 記下 Sheet ID（URL 中的那串長 ID）

#### 2. 設置 Google Apps Script

1. 開啟 [Google Apps Script](https://script.google.com)
2. 新建專案
3. 將 `backend/energy-journal.gs` 的代碼複製貼上
4. 修改常數：
   ```javascript
   const SHEET_ID = "你的 Sheet ID";
   const SHEET_NAME = "能量日誌";
   ```
5. 點「部署」→「新增部署」
   - 類型：**網路應用**
   - 執行身分：**你的帳號**
   - 誰可以存取：**任何人** ✅
6. 複製部署 URL（長這樣）：
   （每次更新後端程式碼都要「管理部署 → 編輯 → 新版本」，只存檔不會更新 URL 背後的版本；用 `?ping=1` 確認 `version` 已變）
   ```
   https://script.google.com/macros/s/[ID]/exec
   ```

#### 3. 更新 HTML 檔案

在 `index.html` 中找到這一行：
```javascript
const SCRIPT_URL = 'https://script.google.com/macros/s/...';
```

改成你的部署 URL

#### 4. 部署到 GitHub Pages（可選）

```bash
git add index.html
git commit -m "Update Google Apps Script URL"
git push origin main
```

然後訪問 `https://你的GitHub用戶名.github.io/能量日誌/`

---

## 📖 使用方法

### 基本流程
1. **打開表單**：在瀏覽器中開啟 `index.html`
2. **調整滑桿**：設定壓力分數、思路清晰度、睡前電量
3. **選擇活動**：勾選今天進行的活動
4. **輸入文字**：記錄感恩和反思
5. **提交**：點擊「完成今晚的紀錄 ✨」按鈕

### 自動功能
- ✅ 日期自動填充（當天日期）
- ✅ 同日期覆蓋：如果重複提交同一日期，會更新該記錄而不是新增
- ✅ 實時字數顯示：感恩和反思欄自動計數

---

## 📁 檔案結構

```
.
├── index.html                       # 主要前端表單
├── backend/
│   └── energy-journal.gs            # Google Apps Script 後端代碼（部署時複製到 Apps Script 編輯器）
├── docs/
│   ├── prd-directions-2026-09.md    # PRD 方向：問題陳述、設計判準、功能候選、階段規劃
│   ├── spec-f0-skip-marker.md       # F0 規格：跳過標記
│   ├── spec-f1-weekly-review.md     # F1 規格：週回顧
│   ├── spec-f2-backfill.md          # F2 規格：補登
│   └── spec-f4-write-verification.md # F4 規格：寫入結果驗證
└── README.md
```

---

## 🔧 故障排除

### 問題：提交時出現「紀錄失敗」

**原因可能是：**

1. **Google Apps Script 未部署**
   - 檢查「部署」→「管理部署」是否有網路應用部署
   - 確認執行身分和存取權限正確

2. **CORS 錯誤（跨域被阻擋）**
   - 打開瀏覽器開發者工具（F12）→「Console」
   - 查看是否有「CORS policy」的錯誤
   - 確保 Google Apps Script 包含 `doOptions()` 函數

3. **Sheet ID 不正確**
   - 檢查 `energy-journal.gs` 中的 `SHEET_ID` 常數
   - 確保工作表名稱是「能量日誌」

4. **網路連線問題**
   - 刷新頁面重試
   - 檢查網際網路連線

### 問題：字型加載緩慢

檔案大小為 3.5MB（主要是繁體中文 webfont）

**解決方案：**
- 參考 `optimization-plan.md` 的優化方案
- 或在 Claude Design 中重新設計，選擇更輕量的字型

---

## 📊 數據隱私

- 所有資料存儲在你的個人 Google Sheets
- 無第三方服務追蹤
- 完全由你控制
- 只要你的 Google Apps Script 部署設為「任何人」，表單就可以提交；但 Google Sheet 的存取權只有你有

---

## 💡 自訂與擴展

### 添加新欄位

1. 在 Google Sheet 中添加新欄
2. 在 `index.html` 中添加新的 HTML 元素
3. 在 `energy-journal.gs` 的 `newData` 陣列中添加新字段

### 修改主題

編輯 `index.html` 最上方 `:root` 的顏色變數：

| 變數 | 用在哪裡 |
|---|---|
| `--bg`、`--card` | 底色與區塊 |
| `--text`、`--text-muted` | 主要文字與次要文字 |
| `--accent`（樹葉） | 身體與能量的資料：滑桿、子、部位色階 |
| `--leaf-soft`（淺樹葉） | 鋪成一整塊、上面放夜字的地方：當下的訓練動作、日曆 |
| `--sun`（日光） | 每個畫面唯一的主要按鈕，以及目前的分頁 |

### 添加新活動按鈕

1. 在 HTML 中複製一個活動按鈕並修改文本
2. 在 JavaScript 中添加對應的 state 和 toggle 邏輯
3. 在 Google Sheet 中添加新欄位

---

## 🐛 已知限制

- 檔案大小：3.5MB（主要是繁體中文字型）
  - 見 `optimization-plan.md` 瞭解優化選項
- 單一工作表：目前只支持一個「能量日誌」工作表
- 時區固定：Asia/Taipei（可在代碼中修改）

---

## 📝 更新日誌

### v1.0 (2024)
- ✅ 基礎功能完成
- ✅ Google Sheets 集成
- ✅ CORS 支持
- ✅ 深色/淺色主題

---

## 🙏 致謝

- UI/UX 設計：Claude Design
- 後端邏輯：Google Apps Script
- 字型：Google Fonts（Noto Serif TC、LXGW WenKai TC）

---

## 📄 許可證

MIT License - 自由使用、修改和分發

---

## 🤝 貢獻

歡迎提交 Issue 和 Pull Request！

---

## 📧 聯絡方式

有問題或建議？歡迎提出 GitHub Issue。

---

**祝你每晚都有美好的反思時刻！✨**
