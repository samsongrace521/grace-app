# grace-app 親子尋寶

Nuxt 4 / Vue 3。記錄帶孩子出遊的地點與照片，依照片/地點由 Claude 生成各年齡層（3-5、6-8、9-12 歲）的可列印尋寶活動單；玩後回饋會餵給下一次生成；可用分享連結「傳承」給家人朋友；可排成 A4 上下兩半剪開版。

```
npm install
cp .env.example .env     # 見下方
npm run dev              # http://localhost:3000
npm test
npm run build            # then: node .output/server/index.mjs
```

## 兩種模式
- **示範模式**（`SUPABASE_URL` 未設定）：單人、無登入，資料存在本機 `data/`。
- **Supabase 模式**：帳號登入、每人資料以 Row Level Security 隔離、照片放私有儲存桶。

## 設定 Supabase（一次性）
1. Dashboard → **SQL Editor** → 貼上並執行 `supabase/migrations/0001_init.sql`。
2. **Authentication → URL Configuration**：Site URL 設為網站網址，Redirect URLs 加入 `https://<網站>/confirm`（本機：`http://localhost:3000/confirm`）。
3. 測試時可在 **Authentication → Sign In / Providers → Email** 關閉 "Confirm email"，註冊後即可登入。
4. 把 `SUPABASE_URL`、`SUPABASE_KEY` 設進部署平台（如 Vercel）的環境變數。

## Claude
`ANTHROPIC_API_KEY`（https://console.anthropic.com → Settings → API Keys）。這是機密，只放環境變數／secrets。

詞彙見 `GLOSSARY.md`，架構決策見 `docs/adr/`。
