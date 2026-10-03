<script setup lang="ts">
// Landing page for Supabase email-confirmation links.
const user = useSupabaseUser();
watch(user, (u) => { if (u) navigateTo("/"); }, { immediate: true });
</script>

<template><p class="muted">確認中…</p></template>
