# grace-app 親子尋寶

Nuxt 4 / Vue 3。

記錄帶孩子出遊的地點與照片，依照片/地點由 Claude 生成各年齡層（3-5、6-8、9-12 歲）的可列印尋寶活動單，玩後回饋會餵給下一次生成，並可用分享連結「傳承」給家人朋友。

```
npm install
cp .env.example .env.local   # 填 ANTHROPIC_API_KEY（可省略，會產出範本活動單）
npm run dev      # http://localhost:3000
npm test
npm run build    # then: node .output/server/index.mjs
```

資料目前存在本機 `data/`（JSON + 上傳照片）。詞彙見 `GLOSSARY.md`，架構決策見 `docs/adr/`。
**尚未完成：** Supabase 帳號登入／雲端儲存（分享給朋友的正式部署所需）。
