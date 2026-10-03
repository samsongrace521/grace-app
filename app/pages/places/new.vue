<script setup lang="ts">
const name = ref(""), category = ref("自然"), notes = ref(""), msg = ref(""), busy = ref(false);
const pos = ref<{ lat: number; lng: number } | null>(null);
const files = ref<File[]>([]);

async function onFiles(e: Event) {
  files.value = Array.from((e.target as HTMLInputElement).files ?? []);
  if (pos.value) return;
  const exifr = (await import("exifr")).default;
  for (const f of files.value) {
    const gps = await exifr.gps(f).catch(() => null);
    if (gps) { pos.value = { lat: gps.latitude, lng: gps.longitude }; msg.value = "已從照片讀取到拍攝位置，可再點地圖微調"; return; }
  }
  if (files.value.length) msg.value = "照片沒有位置資訊，請在地圖上點選地點";
}

async function submit() {
  if (!pos.value) { msg.value = "請先在地圖上點選地點，或上傳含位置的照片"; return; }
  busy.value = true;
  try {
    const place = await $fetch<{ id: string }>("/api/places", { method: "POST", body: { name: name.value, category: category.value, notes: notes.value, ...pos.value } });
    if (files.value.length) {
      const fd = new FormData();
      for (const f of files.value) fd.append("files", await resizeImage(f));
      await $fetch(`/api/places/${place.id}/photos`, { method: "POST", body: fd });
    }
    await navigateTo(`/places/${place.id}`);
  } catch (e: any) { msg.value = e?.statusMessage ?? "失敗"; busy.value = false; }
}
</script>

<template>
  <form @submit.prevent="submit">
    <h2>新增地點</h2>
    <label>照片（可多張；有 GPS 會自動定位）</label>
    <input type="file" accept="image/*" multiple @change="onFiles" />
    <label>地圖（點一下選位置）</label>
    <ClientOnly><MapView :picked="pos" @pick="pos = $event" /></ClientOnly>
    <label>名稱</label><input v-model="name" required placeholder="例：國立歷史博物館" />
    <label>類型</label>
    <select v-model="category"><option v-for="c in ['自然','步道','博物館','公園','動物園','其他']" :key="c">{{ c }}</option></select>
    <label>備註（給 AI 的提示：看得到什麼、孩子狀況）</label>
    <textarea v-model="notes" rows="3" />
    <p :class="msg ? 'err' : 'muted'">{{ msg }}</p>
    <button :disabled="busy">{{ busy ? "儲存中…" : "儲存地點" }}</button>
  </form>
</template>
