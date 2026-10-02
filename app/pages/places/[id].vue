<script setup lang="ts">
import { AGE_LABEL } from "#shared/types";

const id = useRoute().params.id as string;
const { data, refresh, error } = await useFetch(`/api/places/${id}`);
if (error.value) throw createError({ statusCode: 404, statusMessage: "找不到地點", fatal: true });
const sourceLabel = { ai: "AI 生成", inherited: "傳承自他人", template: "範本", manual: "手動" } as const;
</script>

<template>
  <template v-if="data">
    <h2>{{ data.place.name }} <span class="tag">{{ data.place.category }}</span></h2>
    <p v-if="data.place.notes">{{ data.place.notes }}</p>
    <div class="card">
      <b>照片（{{ data.photos.length }}）</b>
      <div class="photos"><img v-for="p in data.photos" :key="p.id" :src="`/api/photos/${p.file}`" alt="" /></div>
      <PlaceActions :place-id="id" @uploaded="refresh()" />
    </div>
    <h3>活動單 <NuxtLink v-if="data.sheets.length" class="btn alt noprint" :to="`/print/${data.place.id}`">🖨 排成 A4 剪開版</NuxtLink></h3>
    <p v-if="!data.sheets.length" class="muted">還沒有活動單，選一個年齡層來生成。</p>
    <NuxtLink v-for="s in data.sheets" :key="s.id" :to="`/sheets/${s.id}`" style="text-decoration:none;color:inherit">
      <div class="card"><b>{{ s.title }}</b> <span class="tag">{{ AGE_LABEL[s.ageBand] }}</span>
        <div class="muted">{{ s.missions.length }} 項任務 · {{ sourceLabel[s.source] }}</div></div>
    </NuxtLink>
  </template>
</template>
