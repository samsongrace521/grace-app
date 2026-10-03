<script setup lang="ts">
import { AGE_BANDS, AGE_LABEL, type AgeBand } from "#shared/types";

const props = defineProps<{ placeId: string }>();
const emit = defineEmits<{ uploaded: [] }>();
const input = ref<HTMLInputElement>();
const busy = ref(""), err = ref("");

async function upload(e: Event) {
  const files = (e.target as HTMLInputElement).files;
  if (!files?.length) return;
  busy.value = "upload"; err.value = "";
  const fd = new FormData();
  for (const f of Array.from(files)) fd.append("files", await resizeImage(f));
  try { await $fetch(`/api/places/${props.placeId}/photos`, { method: "POST", body: fd }); emit("uploaded"); }
  catch (e: any) { err.value = e?.statusMessage ?? "上傳失敗"; }
  busy.value = "";
}
async function generate(band: AgeBand) {
  busy.value = band; err.value = "";
  try {
    const s = await $fetch<{ id: string }>("/api/generate", { method: "POST", body: { placeId: props.placeId, ageBand: band } });
    await navigateTo(`/sheets/${s.id}`);
  } catch (e: any) { err.value = e?.statusMessage ?? "生成失敗"; busy.value = ""; }
}
</script>

<template>
  <div class="row" style="margin-top:12px">
    <input ref="input" type="file" accept="image/*" multiple hidden @change="upload" />
    <button class="alt" :disabled="!!busy" @click="input?.click()">{{ busy === "upload" ? "上傳中…" : "＋ 加照片" }}</button>
  </div>
  <p><b>生成活動單：</b></p>
  <div class="row">
    <button v-for="b in AGE_BANDS" :key="b" :disabled="!!busy" @click="generate(b)">{{ busy === b ? "生成中…" : AGE_LABEL[b] }}</button>
  </div>
  <p v-if="err" class="err">{{ err }}</p>
</template>
