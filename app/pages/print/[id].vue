<script setup lang="ts">
import type { Sheet } from "#shared/types";

const route = useRoute();
const { data } = await useFetch(`/api/places/${route.params.id}`);
if (!data.value) throw createError({ statusCode: 404, statusMessage: "找不到地點", fatal: true });
const sheets = computed(() => data.value!.sheets);
// default: youngest on top, oldest on bottom, like the original passport
const order = { preschool: 0, lower: 1, upper: 2 } as const;
const sorted = [...sheets.value].sort((a, b) => order[a.ageBand] - order[b.ageBand]);
const top = ref<string>((route.query.top as string) ?? sorted[0]?.id ?? "");
const bottom = ref<string>((route.query.bottom as string) ?? sorted.at(-1)?.id ?? "");
const find = (id: string): Sheet | undefined => sheets.value.find((s) => s.id === id);
const print = () => window.print();
</script>

<template>
  <div v-if="data">
    <div class="noprint card">
      <p><NuxtLink :to="`/places/${data.place.id}`">← {{ data.place.name }}</NuxtLink>　A4 一張紙：上半＋下半，列印後沿虛線剪開。</p>
      <p v-if="sheets.length < 2" class="err">這個地點至少需要 2 張活動單才能排成上下兩半（上半、下半也可選同一張）。</p>
      <div class="row">
        <label>上半 <select v-model="top"><option v-for="s in sheets" :key="s.id" :value="s.id">{{ s.title }}</option></select></label>
        <label>下半 <select v-model="bottom"><option v-for="s in sheets" :key="s.id" :value="s.id">{{ s.title }}</option></select></label>
        <button @click="print">🖨 列印 / 存成 PDF</button>
      </div>
    </div>
    <div class="a4">
      <PrintHalf v-if="find(top)" :sheet="find(top)!" class="top" />
      <div class="cut">✂ 家長請沿此線剪開 ✂</div>
      <PrintHalf v-if="find(bottom)" :sheet="find(bottom)!" class="bottom" />
    </div>
  </div>
</template>
