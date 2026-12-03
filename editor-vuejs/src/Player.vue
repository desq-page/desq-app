<script setup>
import { useUrlSearchParams } from "@vueuse/core";
import { onMounted, onUnmounted, ref } from "vue";
import { setupDB } from "shared-vuejs/api/db";
import { createSinglePresentationHtml } from "shared-vuejs/api/presentation-export";

const params = useUrlSearchParams();
const source = ref("");
const error = ref("");
const frame = ref();
let closed = false;
function exitPresentation() {
  if (window.parent !== window) {
    window.parent.postMessage({ cmd: "exitPresentation" }, "*");
  } else if (params.previewWindow === "1") {
    window.close();
  }
}
const relay = event => {
  if (event.source === frame.value?.contentWindow && event.data?.cmd === "exitPresentation") {
    exitPresentation();
    return;
  }
  if (window.parent === window) return;
  if (event.source === frame.value?.contentWindow && Number.isInteger(event.data?.slideIndex)) {
    window.parent.postMessage({ slideIndex: event.data.slideIndex }, "*");
  } else if (event.source === frame.value?.contentWindow && event.data?.scriptVariables) {
    window.parent.postMessage({ scriptVariables: event.data.scriptVariables }, "*");
  } else if (event.source === window.parent && ["moveForward", "moveBackward", "gotoSlide", "getVars"].includes(event.data?.cmd)) {
    frame.value?.contentWindow.postMessage(event.data, "*");
  }
};
function focusPreview() {
  if (params.previewWindow === "1" && window.parent === window) frame.value?.focus();
}
const exitOnEscape = event => {
  if (event.key === "Escape") exitPresentation();
};
onMounted(async () => {
  window.addEventListener("message", relay);
  window.addEventListener("keydown", exitOnEscape);
  try {
    await setupDB();
    const html = await createSinglePresentationHtml(params.fileId, {
      baseUrl: import.meta.env.BASE_URL,
      initialSlide: Number(params.slideIndex) || 1,
      transitionProgress: typeof params.transPct === "string" ? params.transPct : undefined,
      layoutType: params.layoutType || "",
    });
    if (!closed) source.value = URL.createObjectURL(html);
  } catch (cause) {
    if (!closed) error.value = cause.message;
  }
});
onUnmounted(() => {
  closed = true;
  window.removeEventListener("message", relay);
  window.removeEventListener("keydown", exitOnEscape);
  if (source.value) URL.revokeObjectURL(source.value);
});
</script>

<template>
  <iframe v-if="source" ref="frame" :src="source" @load="focusPreview" sandbox="allow-scripts" allowfullscreen
    title="Presentation preview" style="position:fixed;inset:0;width:100%;height:100%;border:0" />
  <p v-else-if="error" role="status">{{ error }}</p>
  <div v-else class="player-loading" role="status" aria-label="Loading presentation">
    <img class="player-spinner" src="/images/loading.svg" alt="" aria-hidden="true">
  </div>
</template>

<style scoped>
.player-loading {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
}

.player-spinner {
  width: 72px;
  height: 72px;
}
</style>
