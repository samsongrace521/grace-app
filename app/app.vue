<script setup lang="ts">
const demo = useRuntimeConfig().public.demo;
const user = useSupabaseUser();
const supabase = useSupabaseClient();
async function logout() { await supabase.auth.signOut(); await navigateTo("/login"); }
</script>

<template>
  <header class="top">
    <NuxtLink to="/">🧭 親子尋寶</NuxtLink>
    <NuxtLink to="/places/new">＋ 新增地點</NuxtLink>
    <span style="flex:1" />
    <template v-if="!demo && user">
      <span class="muted" style="color:#fff">{{ user.email }}</span>
      <a href="#" @click.prevent="logout">登出</a>
    </template>
  </header>
  <main><NuxtPage /></main>
</template>
