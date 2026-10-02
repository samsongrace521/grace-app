<script setup lang="ts">
const { data: sheet, error } = await useFetch(`/api/sheets/${useRoute().params.id}`);
if (error.value) throw createError({ statusCode: 404, statusMessage: "找不到活動單", fatal: true });
const { data: detail } = await useFetch(() => `/api/places/${sheet.value?.placeId}`, { immediate: !!sheet.value });
</script>

<template>
  <template v-if="sheet">
    <p v-if="detail" class="noprint"><NuxtLink :to="`/places/${detail.place.id}`">← {{ detail.place.name }}</NuxtLink></p>
    <SheetView :sheet="sheet" />
  </template>
</template>
