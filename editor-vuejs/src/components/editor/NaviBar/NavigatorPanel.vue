<template>
  <div
    :style="{
      width: '100%',
    }"
  >
    <div
      class="navi"
      @scroll="onScroll"
      :style="{ height: height + 'px' }"
      ref="navi"
      @mouseup="showSlideContextMenu"
    >
      <ThumbTable :start="start" :end="end" @visibility-change="refreshThumbRange" />
    </div>
  </div>
</template>
<script setup lang="ts">
import { getSlidesMasterView } from "shared-vuejs/editor";

// import { hideActiveMenu } from "shared-vuejs/api/layout";
import { nextTick, ref } from "vue";
import ThumbTable from "./ThumbTable.vue";
import { useDebounceFn } from "@vueuse/core";
import {
  showSlideContextMenu,
} from "@/lib/main/contextmenu";

const start = ref(0);
const end = ref(10);

const navi = ref();

defineProps({
  height: Number,
});

// function showContextMenu(e) {
//   if (e.button == 2) {
//      setTimeout(() => {
//       piniaInfo().curPopupXY = { x: e.pageX, y: e.pageY + 10 };
//       piniaInfo().curPopupId = "popover-slide-options";
//     }, 100);
//   }
// }

const onScroll = useDebounceFn(() => updateThumbRange(), 100);

async function refreshThumbRange() {
  await nextTick();
  updateThumbRange();
}

function updateThumbRange() {
  const panel = navi.value as HTMLElement | undefined;
  if (getSlidesMasterView() || !panel) return;
  const rows = panel.querySelectorAll<HTMLElement>(".thumbRow:not([hidden])");
  if (!rows.length) return;
  // Section headings have variable heights, so use the rendered row offsets.
  function rowAt(offset: number) {
    let first = 0;
    let last = rows.length;
    while (first < last) {
      const middle = (first + last) >>> 1;
      const row = rows[middle];
      if (row.offsetTop + row.offsetHeight <= offset) first = middle + 1;
      else last = middle;
    }
    return first;
  }
  const first = Math.max(0, rowAt(panel.scrollTop) - 15);
  const last = Math.min(rows.length - 1, rowAt(panel.scrollTop + panel.clientHeight) + 15);
  start.value = Number(rows[first].dataset.thumbIndex);
  end.value = Number(rows[last].dataset.thumbIndex);
}
</script>
<style scoped>
.navi {
  width: 100%;
  height: 100%;
  overflow-y: scroll;
  top: 0;
  position: absolute;
  background-color: #efefef;
  color: black;
  /* border-left: 1px solid #ccc; */
  /* Hide scrollbar track, show only thumb */
  scrollbar-color: rgba(0,0,0,0.4) transparent; /* thumb and track */
}

/* WebKit scrollbar styling */
.navi::-webkit-scrollbar {
  width: 25px;
  height: 20px;
}
.navi::-webkit-scrollbar-track {
  background: transparent;
}
.navi::-webkit-scrollbar-thumb {
  background-color: rgba(0,0,0,0.4);
  border-radius: 4px;
  width: 12px;
  border: 4px solid transparent; /* creates space around thumb */
}
</style>
