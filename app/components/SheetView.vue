<script setup lang="ts">
import { AGE_LABEL, MISSION_LABEL, type Mission, type Sheet } from "#shared/types";

type Rating = "fun" | "ok" | "bad";
const props = defineProps<{ sheet: Sheet; readOnly?: boolean; shareToken?: string }>();

const s = ref<Sheet>(structuredClone(toRaw(props.sheet)));
const checked = ref<Record<string, boolean>>({});
const rated = ref<Record<string, Rating>>({});
const editing = ref(false);
const link = ref("");
const RATING_LABEL = { fun: "😄 好玩", ok: "😐 普通", bad: "😕 不行" } as const;

async function toggleEdit() {
  if (editing.value) {
    s.value = await $fetch<Sheet>(`/api/sheets/${s.value.id}`, { method: "PATCH", body: { title: s.value.title, intro: s.value.intro, missions: s.value.missions } });
  }
  editing.value = !editing.value;
}
async function rate(m: Mission, r: Rating) {
  rated.value[m.id] = r;
  await $fetch(`/api/sheets/${s.value.id}/feedback`, { method: "POST", body: { missionTitle: m.title, rating: r } });
}
async function share() {
  const { token } = await $fetch<{ token: string }>(`/api/sheets/${s.value.id}/share`, { method: "POST" });
  link.value = `${location.origin}/s/${token}`;
}
async function inherit() {
  const url = props.shareToken ? `/api/shared/${props.shareToken}/inherit` : `/api/sheets/${s.value.id}/inherit`;
  try {
    const copy = await $fetch<Sheet>(url, { method: "POST" });
    await navigateTo(`/sheets/${copy.id}`);
  } catch (e: any) {
    if (e?.statusCode === 401 && props.shareToken) return navigateTo({ path: "/login", query: { next: `/s/${props.shareToken}` } });
    throw e;
  }
}
const print = () => window.print();
const remove = (id: string) => (s.value.missions = s.value.missions.filter((m) => m.id !== id));
</script>

<template>
  <div class="sheet">
    <div class="noprint row" style="justify-content:flex-end">
      <button class="alt" @click="print">🖨 列印 / 存成 PDF</button>
      <button v-if="!readOnly" class="alt" @click="toggleEdit">{{ editing ? "完成編輯" : "✏️ 編輯" }}</button>
      <button v-if="!readOnly" class="alt" @click="share">🔗 分享連結</button>
      <button class="alt" @click="inherit">📋 傳承（複製到我的）</button>
    </div>
    <p v-if="link" class="noprint">唯讀連結：<input readonly :value="link" @focus="($event.target as HTMLInputElement).select()" /></p>
    <div><span class="tag">{{ AGE_LABEL[s.ageBand] }}</span></div>
    <input v-if="editing" v-model="s.title" />
    <h1 v-else>{{ s.title }}</h1>
    <textarea v-if="editing" v-model="s.intro" rows="2" />
    <p v-else>{{ s.intro }}</p>
    <div v-for="(m, i) in s.missions" :key="m.id" class="mission">
      <input v-model="checked[m.id]" type="checkbox" :aria-label="`完成 ${m.title}`" />
      <div style="flex:1">
        <template v-if="editing">
          <input v-model="m.title" />
          <textarea v-model="m.instruction" rows="2" />
          <button class="alt" @click="remove(m.id)">刪除</button>
        </template>
        <template v-else>
          <b>任務{{ i + 1 }}：{{ m.title }}</b> <span class="tag">{{ MISSION_LABEL[m.kind] }}</span>
          <div>{{ m.instruction }}</div>
        </template>
        <div v-if="!readOnly && !editing" class="noprint row muted">玩後回饋：
          <button v-for="r in (['fun', 'ok', 'bad'] as const)" :key="r" :class="{ alt: rated[m.id] !== r }" @click="rate(m, r)">{{ RATING_LABEL[r] }}</button>
        </div>
      </div>
    </div>
    <p v-if="s.parentId" class="muted noprint">這張活動單傳承自另一張活動單。</p>
  </div>
</template>
