<script setup lang="ts">
import { AGE_LABEL, type Sheet } from "#shared/types";
const props = defineProps<{ sheet: Sheet }>();
const role = computed(() => ({ preschool: "小小探險家", lower: "小嚮導", upper: "高年級實習生" })[props.sheet.ageBand]);
</script>

<template>
  <section class="half">
    <h2>{{ sheet.title }} <span class="tag">{{ AGE_LABEL[sheet.ageBand] }}</span></h2>
    <div class="name">{{ role }}姓名：<span /></div>
    <p class="intro">{{ sheet.intro }}</p>
    <div class="missions" :class="{ one: sheet.missions.length <= 4 }">
      <div v-for="(m, i) in sheet.missions" :key="m.id" class="m">
        <div class="box" />
        <div><b>{{ i + 1 }}. {{ m.title }}</b><br />{{ m.instruction }}</div>
      </div>
    </div>
  </section>
</template>
