// Without SUPABASE_URL the app runs in single-user demo mode on a local JSON file store.
const demo = !process.env.SUPABASE_URL;

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  modules: ["@nuxtjs/supabase"],
  css: ["leaflet/dist/leaflet.css", "~/assets/main.css"],
  runtimeConfig: { public: { demo } },
  supabase: {
    url: process.env.SUPABASE_URL ?? "http://demo.invalid",
    key: process.env.SUPABASE_KEY ?? "demo",
    redirect: !demo,
    redirectOptions: { login: "/login", callback: "/confirm", exclude: ["/s/*", "/login", "/confirm"], saveRedirectToCookie: true },
    types: false,
  },
  app: { head: { title: "親子尋寶活動單", htmlAttrs: { lang: "zh-Hant" }, meta: [{ name: "viewport", content: "width=device-width, initial-scale=1" }] } },
});
