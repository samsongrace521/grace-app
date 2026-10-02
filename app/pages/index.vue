<script setup lang="ts">
const { data: places } = await useFetch("/api/places", { default: () => [] });
const { data: sheets } = await useFetch("/api/sheets", { default: () => [] });
const count = (id: string) => sheets.value.filter((s) => s.placeId === id).length;
</script>

<template>
  <ClientOnly><MapView :places="places" /><template #fallback><div class="map" /></template></ClientOnly>
  <h2>去過的地方（{{ places.length }}）</h2>
  <p v-if="!places.length" class="muted">還沒有地點。<NuxtLink to="/places/new">新增第一個地點</NuxtLink>，或丟一張照片讓系統讀取位置。</p>
  <NuxtLink v-for="p in places" :key="p.id" :to="`/places/${p.id}`" style="text-decoration:none;color:inherit">
    <div class="card"><b>{{ p.name }}</b> <span class="tag">{{ p.category }}</span>
      <div class="muted">{{ count(p.id) }} 張活動單</div></div>
  </NuxtLink>
</template>
