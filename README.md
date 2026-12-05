# KTV 字幕機

輸入歌名找 MV（或貼上 YouTube 網址）→ 自動抓歌名 → 搜尋有時間軸的歌詞 → 在影片上疊出 KTV 風格、逐字填色的雙行字幕。

## 功能

- **輸入歌名找 MV**：在最上面的框輸入歌名（例如「告白氣球」）按搜尋，直接列出 YouTube 上可以嵌入播放的影片，點一支就開始唱。需要一組免費的 YouTube API 金鑰，見下方〈YouTube 搜尋設定〉。
- **或貼網址**：支援 `youtu.be/…`、`youtube.com/watch?v=…`、Shorts、YouTube Music 連結。
- **自動找歌詞**：從影片標題（例如 `周杰倫 Jay Chou【告白氣球 Love Confession】Official MV`）判斷歌名與歌手，到開放歌詞庫 [LRCLIB](https://lrclib.net) 用多組關鍵字（含簡體寫法）搜尋，依「有沒有時間軸、長度是否接近影片、歌名歌手是否吻合」排序。夠有把握時自動套用，不然讓你挑。
- **KTV 字幕**：上下兩排交錯（上排靠左、下排靠右），正在唱的那句由左到右填色；間奏後換頁並顯示 ●●●● 倒數。顏色（藍／粉／金）和字體大小可調。
- **時間校正**：字幕整體提早／延後（按鈕 0.5 秒，鍵盤 `[` `]` 每次 0.1 秒），每支影片會記住。
- **簡轉繁**：資料庫裡很多歌詞是簡體，預設轉成台灣繁體顯示（可關閉）。
- **自己貼 / 對拍**：找不到或時間不對時，可以貼上 LRC 或純文字歌詞。純文字歌詞用「對拍」：邊聽邊在每句開口時按空白鍵（按住到唱完再放開，結尾也會記下來），就做出自己的時間軸，可複製成 LRC。
- **全螢幕**、點歌詞列表跳到那一句、網址帶 `?v=影片ID` 可以直接分享。

### 關於「跟著旋律」

YouTube 播放器不讓網頁讀取聲音，所以沒辦法直接分析旋律。字幕時間來自歌詞庫裡的**每句開始時間**（多半由人工對好）；一句之內的逐字填色是依字數／英文音節估算速度。歌詞若帶有逐字時間（enhanced LRC `<mm:ss.xx>`）就會照逐字時間走。想要更準可以用「對拍」自己按。

## YouTube 搜尋設定

網頁要直接搜尋 YouTube，需要 Google 的「YouTube Data API v3」金鑰。免費、不用綁信用卡，每天約可搜尋 100 次（每天下午約 3–4 點台灣時間重置）。沒有金鑰時，搜尋會改成提供「到 YouTube 搜尋」的按鈕，找到後再把網址貼回來。

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 登入 Google 帳號，左上角建立一個新專案（名字隨意，例如 `ktv`）。
2. 左側選單「API 和服務」→「程式庫」，搜尋 **YouTube Data API v3** →「啟用」。
3. 「API 和服務」→「憑證」→「建立憑證」→「API 金鑰」，複製產生的金鑰（`AIza` 開頭）。
4. 點進這把金鑰編輯（建議一定要做，避免被別人拿去用）：
   - 「應用程式限制」選 **網站**，新增 `https://samsongrace521.github.io/*`（在自己電腦測試時再加 `http://localhost:8080/*`）。
   - 「API 限制」選 **限制金鑰**，只勾 **YouTube Data API v3**。
   - 儲存。設定生效可能要等幾分鐘。
5. 把金鑰放進網站，二選一：
   - **只在自己的裝置用**：在網頁搜尋結果下方的「API 金鑰設定」貼上並儲存。金鑰只存在那台裝置的瀏覽器裡，換手機或電腦要再貼一次。
   - **所有人、所有裝置都能用**：把金鑰填進 `src/config.js` 的 `YOUTUBE_API_KEY` 並推上 GitHub。這種「瀏覽器金鑰」本來就會被看到，靠第 4 步的網站限制保護；YouTube API 不會收費，最壞情況只是當天額度被用完。

## 使用

需要用 http(s) 開啟（直接雙擊 `index.html` 時 YouTube 可能拒絕播放）：

```bash
npm start            # 等同 python3 -m http.server 8080
# 打開 http://localhost:8080/?v=bu7nU9Mhpyo
```

或放到任何靜態網站空間（GitHub Pages、Netlify、Cloudflare Pages…），不需要後端、不需要 API key。

快捷鍵：`空白` 播放／暫停、`←` `→` 跳 5 秒、`[` `]` 調字幕時間、`F` 全螢幕。

注意：有些 MV 的上傳者禁止嵌入播放，這時會顯示提示，換一個版本（例如 Lyric Video）即可。

## 開發

純 HTML/CSS/ES modules，沒有建置步驟。

```
index.html        頁面
styles.css        樣式
src/app.js        介面與流程
src/player.js     YouTube IFrame API 包裝與平滑時間
src/lyrics-api.js LRCLIB 搜尋與排序
src/youtube-search.js 用歌名搜尋 YouTube（YouTube Data API）
src/config.js     網站設定（YouTube API 金鑰）
src/search.js     網址解析、標題 → 歌名／歌手、結果評分
src/lrc.js        LRC 解析與輸出
src/timing.js     每句與逐字時間軸
src/karaoke.js    KTV 雙行字幕繪製
test/             單元測試（npm test）
```
