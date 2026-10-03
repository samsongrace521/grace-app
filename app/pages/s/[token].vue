<script setup lang="ts">
const { data: sheet, error } = await useFetch(`/api/shared/${useRoute().params.token}`);
if (error.value) throw createError({ statusCode: 404, statusMessage: "連結無效", fatal: true });
</script>

<template><SheetView v-if="sheet" :sheet="sheet" read-only :share-token="String($route.params.token)" /></template>
