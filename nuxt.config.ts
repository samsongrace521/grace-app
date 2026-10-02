export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  css: ["leaflet/dist/leaflet.css", "~/assets/main.css"],
  app: { head: { title: "親子尋寶活動單", htmlAttrs: { lang: "zh-Hant" }, meta: [{ name: "viewport", content: "width=device-width, initial-scale=1" }] } },
  nitro: { externals: { inline: [] } },
});
