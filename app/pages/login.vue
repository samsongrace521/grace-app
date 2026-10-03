<script setup lang="ts">
const demo = useRuntimeConfig().public.demo;
const supabase = useSupabaseClient();
const user = useSupabaseUser();
const route = useRoute();
const email = ref(""), password = ref(""), mode = ref<"in" | "up">("in"), msg = ref(""), busy = ref(false);

// only same-site relative paths, so ?next= can't bounce people to another site
const next = computed(() => {
  const n = String(route.query.next ?? "");
  return n.startsWith("/") && !n.startsWith("//") ? n : "/";
});
if (demo || user.value) await navigateTo(next.value);
watch(user, (u) => { if (u) navigateTo(next.value); });

async function submit() {
  busy.value = true; msg.value = "";
  const creds = { email: email.value, password: password.value };
  const { data, error } = mode.value === "in"
    ? await supabase.auth.signInWithPassword(creds)
    : await supabase.auth.signUp({ ...creds, options: { emailRedirectTo: `${location.origin}/confirm` } });
  busy.value = false;
  if (error) { msg.value = error.message; return; }
  if (mode.value === "up" && !data.session) msg.value = "註冊成功！請到信箱點確認連結，再回來登入。";
}
</script>

<template>
  <form class="card" style="max-width:420px;margin:24px auto" @submit.prevent="submit">
    <h2>{{ mode === "in" ? "登入" : "註冊" }}</h2>
    <label>Email</label><input v-model="email" type="email" required autocomplete="email" />
    <label>密碼（至少 6 碼）</label>
    <input v-model="password" type="password" required minlength="6" :autocomplete="mode === 'in' ? 'current-password' : 'new-password'" />
    <p :class="msg.includes('成功') ? 'muted' : 'err'">{{ msg }}</p>
    <div class="row">
      <button :disabled="busy">{{ mode === "in" ? "登入" : "註冊" }}</button>
      <button type="button" class="alt" @click="mode = mode === 'in' ? 'up' : 'in'">{{ mode === "in" ? "還沒有帳號？註冊" : "已有帳號？登入" }}</button>
    </div>
  </form>
</template>
