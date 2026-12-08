<template>
  <div class="list" @dragover.self="allowDrop" @drop.self="dropSlides($event, {})">
    <template v-for="(thumb, index) in thumbList" :key="thumb.id">
      <button type="button" v-for="section in sectionHeaders.get(index)" :key="section.id"
        class="section-header" :class="{ 'section-drop': overSection === section.id }"
        :aria-expanded="!collapsedSections.has(section.id)" @click="toggleSection(section.id)"
        @mouseup.right.stop @contextmenu.prevent.stop="openSectionMenu($event, section.id)"
        @keydown.shift.f10.prevent.stop="openSectionMenu($event, section.id)"
        @keydown.context-menu.prevent.stop="openSectionMenu($event, section.id)"
        @dragover.stop="showSectionDrop($event, section.id)"
        @dragleave.self="overSection = ''"
        @drop.stop="dropSlides($event, { sectionId: section.id })">
        <span class="section-caret" aria-hidden="true">{{ collapsedSections.has(section.id) ? '▸' : '▾' }}</span>
        {{ section.name }}
      </button>
      <div
        class="thumbRow"
        :style="{
          height: genThumbHeight(thumb) + 10 + 'px',
        }"
        :class="[
          {
            thumbActive: isActive(thumb),
          },
          { thumbCurrent: thumb.id == piniaSlides().slideId },
          {
            thumbMultiSelected: piniaSlides().multiSelected?.includes(thumb.id),
          },
          {
            thumbHidden: thumb.hidden,
          },
          handleDropClasses(thumb),
        ]"
        :data-slideid="thumb.id"
        :data-thumb-index="index"
        :hidden="collapsedSections.has(thumb.sectionId)"
        :draggable="!getSlidesMasterView()"
        @dragstart.self="pickupElem($event, thumb)"
        @dragover.stop="showDropPlace($event, thumb)"
        @drop.stop="dropSlides($event, { slideId: thumb.id, after: isAfter($event) })"
        @dragend="dragEndClear"
      >
        <div
          class="list__elem"
          :class="{
            'list__elem--is-dragged': dragedElem && thumb.id === dragedElem.id,
          }"
          v-if="getSlidesMasterView() || (+index >= +start && +index <= +end)"
          :key="index"
        >
          <div class="btn-drag" v-if="!getSlidesMasterView()">
            <span>{{ thumb.order }}</span>
          </div>
          <img
            :id="`thumb-${thumb.id}`"
            :src="`${genThumbUrl(thumb.id)}`"
            draggable="false"
            :style="{
              width: genThumbWidth(thumb) + 'px',
              height: genThumbHeight(thumb) + 'px',
              left: thumb.master ? 0 : '30px',
              cursor: 'pointer',
              opacity: thumb.show == 0 ? 0.5 : 1,
            }"
            @mousedown.stop="(e) => onMouseDown(e, thumb.id)"
            @click="selectAfterClick($event, thumb.id)"
            :title="thumb.title"
          />
          <span
            v-if="thumb.show == 0"
            class="thumbStop"
            :style="{ left: thumb.master ? '10px' : '40px' }"
            role="img"
            aria-label="Hidden slide"
            title="Hidden slide"
          >
            <Prohibited24Filled aria-hidden="true" />
          </span>
          <div class="slideTitle">
            {{
              thumb.id == getSlidesSlideId()
                ? getSlideInfo()?.title
                : thumb.title
            }}
          </div>
          <!-- <NButton
            secondary
            class="thumbMenu"
            v-if="isActive(thumb)"
            :onClick="
              (e) => {
                toggleTaskPane('formatslide');
              }
            "
            :disabled="!!piniaInfo().useGrid"
          >
            <template #icon>
              <NIcon size="24"><DocumentSettings16Regular /></NIcon>
            </template>
          </NButton> -->
          <div class="thumbMenu">
            <ToolbarItem
              quaternary
              :icon="StarHalf24Filled"
              :color="thumb.transition?.ef ? 'green' : '#cdcdcd'"
              tooltip="Transition"
              :size="18"
              button-size="small"
              :onClick="() => selectTransition(thumb.id)"
            />
            <ToolbarItem
              quaternary
              :icon="CursorClick20Regular"
              :color="thumb.transition?.advClick ? 'green' : '#cdcdcd'"
              tooltip="Advance"
              :size="22"
              button-size="small"
              :onClick="() => selectTransition(thumb.id)"
            />
          </div>
          <!-- <NIcon
            size="20"
            class="thumbMenu"
            v-if="thumb.transition"
            @click="toggleTaskPane('transition')"
            ><Lightning
          /></NIcon> -->
        </div>
      </div>
    </template>
    <button type="button" v-for="section in sectionHeaders.get(thumbList.length)" :key="section.id"
      class="section-header" :class="{ 'section-drop': overSection === section.id }"
      :aria-expanded="!collapsedSections.has(section.id)" @click="toggleSection(section.id)"
      @mouseup.right.stop @contextmenu.prevent.stop="openSectionMenu($event, section.id)"
      @keydown.shift.f10.prevent.stop="openSectionMenu($event, section.id)"
      @keydown.context-menu.prevent.stop="openSectionMenu($event, section.id)"
      @dragover.stop="showSectionDrop($event, section.id)"
      @dragleave.self="overSection = ''"
      @drop.stop="dropSlides($event, { sectionId: section.id })">
      <span class="section-caret" aria-hidden="true">{{ collapsedSections.has(section.id) ? '▸' : '▾' }}</span>
      {{ section.name }}
    </button>
    <NDropdown v-if="sectionMenu" trigger="manual" placement="bottom-start" :show="true"
      :x="sectionMenu.x" :y="sectionMenu.y"
      :options="sectionMenuOptions" @select="selectSectionCommand" @clickoutside="sectionMenu = null"
      @update:show="show => { if (!show) sectionMenu = null; }" />
    <NModal :show="!!renamingSection" preset="card" :title="translate('Rename Section')"
      style="width: min(420px, calc(100vw - 24px))" @update:show="show => { if (!show) renamingSection = null; }">
      <form class="section-rename" @submit.prevent="applySectionName" @keydown.esc.prevent="renamingSection = null" @keydown.stop @keyup.stop @paste.stop>
        <NInput v-model:value="sectionName" autofocus :aria-label="translate('Section name')" />
        <div class="section-actions">
          <NButton @click="renamingSection = null">{{ translate('Cancel') }}</NButton>
          <NButton attr-type="submit" type="primary" :disabled="!sectionName.trim()">{{ translate('Rename') }}</NButton>
        </div>
      </form>
    </NModal>
  </div>
</template>

<script setup lang="ts">
import { updateFile, getSelectEditingTextObject, getSlidesMasterView, getSlidesMultiSelected, getSlidesSlideId, getFileInfo, getSlideInfo, setInfoCurMode, setSlidesMultiSelected } from "shared-vuejs/editor";

import { isWordDocument } from "shared-vuejs/api/save-document";
import { wordMasterId } from "shared-vuejs/api/master";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { NButton, NDropdown, NInput, NModal } from "naive-ui";
import { translate } from "@/lib/i18n";
import {
  piniaInfo,
  piniaResize,
  piniaSlides,
} from "@/lib/common/store";
import { genThumbUrl, saveDexie, saveThumb } from "shared-vuejs/api/dbutils";

import { gid } from "shared-vuejs/api/utility";
import {
  activeSlideHeight,
  activeSlideWidth,
  selectSlide,
} from "shared-vuejs/api/slide";
import ToolbarItem from "../Toolbars/ToolbarItem.vue";
import { CursorClick20Regular, StarHalf24Filled, Prohibited24Filled } from "@vicons/fluent";
import { deselectAll } from "shared-vuejs/api/handle";
import { sectionAssignments, sectionHeaderPositions, moveSlidesToSection, renameSlideSection, removeSlideSection } from "./slideSections.mjs";
import { showError } from "shared-vuejs/api/utils";


const props = defineProps({
  start: {
    type: Number,
    default: 0,
  },
  end: {
    type: Number,
    default: 10,
  },
});

const emit = defineEmits<{ visibilityChange: [] }>();
const collapsedSections = ref(new Set<string>());
let sectionsFileId: string | undefined;

function toggleSection(id: string) {
  if (collapsedSections.value.has(id)) collapsedSections.value.delete(id);
  else collapsedSections.value.add(id);
  emit("visibilityChange");
}

const thumbList = ref([] as any);
const dragedElem = ref(null as any);
const overElem = ref<{ id: string; after: boolean }>();
const overSection = ref("");
const sections = ref<{ id: string; name: string }[]>([]);
type SectionTarget = { id: string; fileId: string };
const sectionMenu = ref<(SectionTarget & { x: number; y: number }) | null>(null);
const renamingSection = ref<SectionTarget | null>(null);
const sectionName = ref("");
const sectionMenuOptions = computed(() => [
  { label: translate("Rename Section"), key: "rename" },
  { label: translate("Remove Section"), key: "remove" },
]);

function openSectionMenu(event: MouseEvent | KeyboardEvent, id: string) {
  const fileId = getFileInfo()?.id;
  if (!fileId || getSlidesMasterView() || piniaInfo().useGrid) return;
  piniaInfo().setCurPopup("");
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = "clientX" in event ? event.clientX : rect.left;
  const y = "clientY" in event ? event.clientY : rect.bottom;
  sectionMenu.value = { id, fileId, x, y };
}

function selectSectionCommand(command: string) {
  const target = sectionMenu.value;
  sectionMenu.value = null;
  const file = getFileInfo();
  if (!target || file?.id !== target.fileId) return;
  const section = file.slideSections?.find(section => section.id === target.id);
  if (!section) return;
  if (command === "rename") {
    sectionName.value = section.name;
    renamingSection.value = target;
  } else if (command === "remove") {
    void saveSectionChange(removeSlideSection(file.slides, file.slideSections, target.id));
  }
}

function applySectionName() {
  const target = renamingSection.value;
  const file = getFileInfo();
  if (!target || file?.id !== target.fileId || !sectionName.value.trim()) return;
  renamingSection.value = null;
  void saveSectionChange(renameSlideSection(file.slides, file.slideSections ?? [], target.id, sectionName.value));
}

async function saveSectionChange(patch: ReturnType<typeof renameSlideSection>) {
  if (!patch || getSlidesMasterView() || piniaInfo().useGrid) return;
  updateFile(patch);
  try {
    await saveDexie({ skipGenerateThumb: true });
  } catch (cause) {
    showError(cause instanceof Error ? cause.message : String(cause));
  }
}

const sectionHeaders = computed(() => {
  const positions = sectionHeaderPositions(thumbList.value, sections.value);
  const headers = new Map<number, typeof sections.value>();
  for (const section of sections.value) {
    const position = positions.get(section.id)!;
    if (!headers.has(position)) headers.set(position, []);
    headers.get(position)!.push(section);
  }
  return headers;
});

let observer;

// const deleting = ref(false);

// const queueThumb = ref({});

const observerOptions = {
  root: document.querySelector(".navi"),
  rootMargin: "0px",
  threshold: 0.3,
};

const cbThumbInViewport = (entries) => {
  // console.log(entries)
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      const sldId = entry.target.dataset?.slideid;
      if (sldId) {
        entry.target.timeoutThumb = setTimeout(() => {
          const thumbImg = gid("thumb-" + sldId);
          if (!thumbImg || thumbImg?.naturalWidth <= 8) {
            // queueThumb.value[sldId] = true;
            void saveThumb(sldId).catch(error => console.warn("Could not render slide thumbnail", sldId, error));
            entry.target.timeoutThumb = undefined;
          }
        }, 1);
      }
    } else {
      if (entry.target.timeoutThumb) {
        clearTimeout(entry.target.timeoutThumb);
        entry.target.timeoutThumb = undefined;
      }
    }
  });
};

onMounted(() => {
  observeThumbInViewport();
});

function observeThumbInViewport() {
  if (!observer) {
    setTimeout(() => {
      if (!observer) {
        const rows = document.querySelectorAll(".thumbRow");
        if (rows.length > 0) {
          observer = new IntersectionObserver(
            cbThumbInViewport,
            observerOptions,
          );
          rows.forEach((row) => observer.observe(row));
        }
      }
    }, 2000);
  }
}

// const emptyPng =
//   "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAH0lEQVQoU2NkYGAwZkAFZ5G5jPRRgOYEVDeB3EBjBQBOZwTVugIGyAAAAABJRU5ErkJggg==";
function genThumbWidth(thumb) {
  const THUMBWIDTH = piniaResize().THUMBWIDTH;
  return thumb.master ? THUMBWIDTH + 30 : THUMBWIDTH;
}
function genThumbHeight(thumb) {
  return (genThumbWidth(thumb) * thumb.height) / thumb.width;
}

function isActive(thumb) {
  return thumb.id == getSlidesSlideId();
}
async function updateThumbList() {
  const _thumbList = [] as any;
  let sldType = "slides";
  if (getSlidesMasterView()) {
    sldType = "layouts";
  }

  const file = getFileInfo();
  if (sectionsFileId !== file?.id) {
    sectionsFileId = file?.id;
    collapsedSections.value.clear();
  }
  sections.value = sldType === "slides" ? file?.slideSections ?? [] : [];
  const entries = file?.[sldType] ?? [];
  const slides = sections.value.length ? sectionAssignments(entries, sections.value) : entries;
  // const fileId = getFileInfo().id;

  for (let i = 0; i < slides?.length; i++) {
    const sldInfo = slides[i]; //await db[sldType].get([fileId, sldId]);

    if (sldInfo) {
      _thumbList.push({
        id: sldInfo.id,
        parentid: sldInfo.parentid,
        sectionId: sldInfo.sectionId,
        width: activeSlideWidth(),
        height: activeSlideHeight(),
        order: i + 1,
        transition: sldInfo.transition,
        show: sldInfo.show ?? 1,
        hidden: sldInfo.hidden,
        title: sldInfo.title,
      });
    }
  }
  if (getSlidesMasterView()) {
    if (isWordDocument(getFileInfo(), [getSlideInfo()])) {
      thumbList.value = _thumbList.filter(thumb => thumb.id === wordMasterId()).map(thumb => ({ ...thumb, master: true }));
      scrollToSlide();
      observeThumbInViewport();
      return;
    }
    const masters = _thumbList.filter((mst) => !mst.parentid);
    let layouts: any = [];
    masters.forEach((mst) => {
      mst.master = true;
      layouts.push(mst);
      const _layouts = _thumbList.filter((layout) => layout.parentid == mst.id);
      layouts = [...layouts, ..._layouts];
    });
    thumbList.value = layouts;
  } else {
    thumbList.value = _thumbList;
    emit("visibilityChange");
  }
  // nextTick(updateThumbs);
  scrollToSlide();
  // watchLazyLoad();
  observeThumbInViewport();
}

updateThumbList();

watch([() => piniaSlides().slideId, () => piniaSlides().sldState, () => piniaSlides()], () => {
  if (
    (piniaSlides().masterView &&
      getFileInfo().layouts?.length !== thumbList.value.length) ||
    (!piniaSlides().masterView &&
      getFileInfo().slides?.length !== thumbList.value.length)
  ) {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }
  updateThumbList();
});

watch(() => piniaInfo().useGrid, () => {
  if (observer) {
    observer.disconnect();
    observer = null;
  } 
  updateThumbList();
})

// watch(
//   [() => getFileInfo().layouts, () => getFileInfo().slides],
//   () => {
//     updateThumbList();
//   },
// );

// watch(
//   [
//     () => getSlidesMasterView(),
//     () => piniaInfo().useGrid,
//     () => getSlideInfo()?.transition?.tr,
//     () => getSlideInfo()?.hidden,
//   ],
//   () => {
//     if (observer) {
//       observer.disconnect();
//       observer = null;
//     }
//     updateThumbList();
//   },
// );

function scrollToSlide() {
  setTimeout(() => {
    const el: any = document.querySelector(".thumbActive:not([hidden])");
    if (el) {
      const navi: any = document.querySelector(".navi");
      if (!navi) return;
      const elTop = el.offsetTop - navi.scrollTop;
      if (elTop > navi.offsetHeight - 40 || elTop < navi.offsetTop - 40) {
        navi.scrollTop = el.offsetTop - 40;
      }
    }
  }, 100);
}

function selectThumb(e: MouseEvent, id: string) {
  setInfoCurMode("slide");
  if (e.ctrlKey /*|| (e.shiftKey && getSlidesMasterView())*/) {
    setSlidesMultiSelected([...getSlidesMultiSelected(), id]);
  } else if (e.shiftKey) {
    let sldType = "slides";
    if (getSlidesMasterView()) {
      sldType = "layouts";
    }
    const curIdx = thumbList.value.findIndex(
      (t) => t.id == getSlidesSlideId(),
    );
    const selectedIdx = thumbList.value.findIndex((t) => t.id == id); //getFileInfo()[sldType].indexOf(id);
    let small = curIdx,
      big = selectedIdx;
    if (curIdx > selectedIdx) {
      small = selectedIdx;
      big = curIdx;
    }
    for (let i = small; i <= big; i++) {
      setSlidesMultiSelected([
        ...getSlidesMultiSelected(),
        thumbList.value[i].id,
      ]);
    }
  } else {
    let waiting = 0;
    if (getSelectEditingTextObject()) {
      // delay so that it save
      waiting = 100;
    }
    deselectAll();
    setTimeout(() => selectSlide(id), waiting);
  }
}

async function selectTransition(id) {
  await selectSlide(id);
  await nextTick();
  piniaInfo().toolbarTab = "transition";
  if (piniaInfo().currentTaskPane === "transition") {
    piniaInfo().currentTaskPane = "";
  }
}

function handleDropClasses(item: any) {
  if (overElem.value?.id === item.id) {
    return overElem.value?.after ? "drop-place drop-place--after" : "drop-place drop-place--before";
  }
}

function dragEndClear() {
  dragedElem.value = null;
  overElem.value = undefined;
  overSection.value = "";
}

function pickupElem(event: DragEvent, thumb: any) {
  const transfer = event.dataTransfer;
  if (thumb.master || !transfer) return;
  transfer.effectAllowed = "move";
  transfer.setData("text/plain", thumb.id);
  const row = event.currentTarget as HTMLElement;
  const img = row.querySelector("img");
  if (img) {
    const bounds = img.getBoundingClientRect();
    transfer.setDragImage(img, Math.max(0, event.clientX - bounds.left), Math.max(0, event.clientY - bounds.top));
  }
  dragedElem.value = { id: thumb.id, fileId: getFileInfo()?.id };
}

function isAfter(event: DragEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return event.clientY >= rect.top + rect.height / 2;
}

function allowDrop(event: DragEvent) {
  if (!dragedElem.value) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
}

function showDropPlace(event: DragEvent, thumb: any) {
  if (!dragedElem.value || dragedElem.value.id === thumb.id) return;
  allowDrop(event);
  overSection.value = "";
  overElem.value = { id: thumb.id, after: isAfter(event) };
}

function showSectionDrop(event: DragEvent, sectionId: string) {
  if (!dragedElem.value) return;
  allowDrop(event);
  overElem.value = undefined;
  overSection.value = sectionId;
}

async function dropSlides(event: DragEvent, target: { sectionId?: string; slideId?: string; after?: boolean }) {
  const drag = dragedElem.value;
  const file = getFileInfo();
  if (!drag || !file || file.id !== drag.fileId || getSlidesMasterView()) return;
  event.preventDefault();
  dragEndClear();
  const selected = getSlidesMultiSelected() ?? [];
  const ids = selected.includes(drag.id) ? selected : [drag.id];
  const slides = moveSlidesToSection(file.slides, file.slideSections ?? [], ids, target);
  if (!slides) return;
  updateFile({ slides });
  try {
    await saveDexie({ skipGenerateThumb: true });
  } catch (cause) {
    showError(cause instanceof Error ? cause.message : String(cause));
  }
}

function onMouseDown(e, id) {
  if (e.button === 0 && !e.shiftKey && !e.ctrlKey && getSlidesMultiSelected()?.includes(id)) return;
  if (
    (!getSlidesMultiSelected()?.includes(id) &&
      getSlidesSlideId() !== id) ||
    (e.which == 1 && !e.shiftKey)
  ) {
    selectThumb(e, id);
  }
  // if (e.button == 2) {
  //   useDebounceFn(() => showContextMenu(e), 300);
  // }
}

function selectAfterClick(event: MouseEvent, id: string) {
  if (!event.shiftKey && !event.ctrlKey && getSlidesMultiSelected()?.includes(id)) selectThumb(event, id);
}

// function showContextMenu(e) {
//   piniaInfo().curPopupXY = { x: e.pageX, y: e.pageY + 10 };
//   piniaInfo().curPopupId = "popover-slide-options";
// }
</script>

<style scoped>
.section-rename { display: grid; gap: 12px; }
.section-actions { display: flex; justify-content: flex-end; gap: 8px; }
.section-header {
  display: block;
  width: 100%;
  box-sizing: border-box;
  cursor: pointer;
  text-align: start;
  border: 0;
  min-height: 30px;
  padding: 6px 8px;
  border-bottom: 1px solid #bdc6d3;
  background: #e1e8f2;
  color: #243653;
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.section-caret { margin-inline-end: 4px; pointer-events: none; }
.section-header.section-drop {
  background: #bed7ff;
  box-shadow: inset 0 0 0 2px #245ba5;
}

.thumbStop {
  position: absolute;
  top: 10px;
  z-index: 10;
  display: flex;
  width: 20px;
  height: 20px;
  padding: 2px;
  box-sizing: border-box;
  color: #d03050;
  border-radius: 3px;
  pointer-events: none;
}

.slideTitle {
  position: absolute;
  z-index: 10;
  bottom: 10px;
  left: 38px;
  background-color: white;
  font-size: 10px;
  padding: 2px;
  border: 1px solid #888;
  border-radius: 3px;
  max-width: 100px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.slideTitle:empty {
  display: none;
}

.thumbRow {
  position: relative;
}
@media screen and (max-width: 600px) {
  .thumbRow {
    max-width: 160px;
  }
}
.thumbActive .list__elem img {
  outline: 2px solid red;
}

.thumbHidden {
  opacity: 0.2;
}

.thumbMultiSelected .list__elem img {
  outline: 2px solid rgb(225, 150, 10);
}
.list {
  text-align: initial;
  margin: 10px 5px 5px 5px;
  padding-bottom: 100px;
}
.list__elem {
  padding: 5px 5px 0px 5px;
  transition: all 0.3s ease;
  position: relative;
}
.list__elem img {
  border: 1px solid #ccc;
  position: relative;
  left: 20px;
  background: white;
}
.list__elem--is-dragged {
  opacity: 0;
  border: 1px dashed skyblue;
  cursor: none;
}

.list__elem--is-dragged .btn-drag {
  display: none;
}
.drop-place {
  position: relative;
  transition: all 0.3s ease;
}
/*.drop-place--before {
  padding-top: 0px;
}
.drop-place--after {
  padding-bottom: 0px;
}*/
.drop-place--before:before,
.drop-place--after:after {
  position: absolute;
  top: 0px;
  left: 25px;
  text-align: center;
  content: "";
  width: calc(100% - 25px);
  height: 0;
  padding: 0;
  opacity: 0.5;
  outline: 1px solid red;
}

.drop-place--after:after {
  top: 100%;
}
.btn-drag {
  /* color: black; */
  border-radius: 50%;
  border: none;
  position: absolute;
  width: 18px;
  height: 18px;
  left: 5px;
  top: 10px;
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 11px;
  font-weight: bold;
  display: flex;
  flex-direction: column;
}

.slideMenu {
  position: absolute;
  height: 22px;
  left: 30px;
  top: 0px;
  background-color: white;
  box-shadow: 1px 1px 1px rgba(0, 0, 0, 0.6);
  border-radius: 3px;
}

.menu-enter-active,
.memu-leave-active {
  transition: opacity 0.5s;
}
.menu-enter-from,
.menu-leave-to {
  opacity: 0;
}

.slide-leave-active {
  transition: opacity 0.5s;
}

.slide-enter-active {
  transition: none;
}

.slide-enter-from {
  opacity: 1;
}

.slide-leave-to {
  opacity: 0;
}

.thumbMenu {
  position: absolute;
  top: 30px;
  left: -5px;
  padding: 0px;
}
</style>
