import { onBeforeUnmount } from "vue";
import { getFileInfo, getSlidesCalcSlideIndex } from "shared-vuejs/editor";
import { saveDexie } from "shared-vuejs/api/dbutils";
import { genPlayerUrl } from "shared-vuejs/api/play";
import { flushPendingTextSave } from "shared-vuejs/api/updateText";
import { showError } from "shared-vuejs/api/utils";
import { piniaInfo } from "@/lib/common/store";

export function usePresentationPreview() {
  let preview: Window | null = null;
  let pending = false;
  let disposed = false;

  onBeforeUnmount(() => {
    disposed = true;
    if (pending) preview?.close();
  });

  return async function startPresentationPreview() {
    if (pending && preview && !preview.closed) {
      preview.focus();
      return;
    }
    if (pending) return;
    const fileId = getFileInfo()?.id;
    if (!fileId) return;
    const slideIndex = Math.max(1, getSlidesCalcSlideIndex());
    piniaInfo().setCurPopup("");

    // Reserve the window while the toolbar click still has user activation.
    if (!preview || preview.closed) {
      const { availWidth, availHeight, availLeft, availTop } = window.screen as Screen & {
        availLeft?: number;
        availTop?: number;
      };
      const features = [
        "popup", "location=yes", "resizable=yes",
        `width=${availWidth}`, `height=${availHeight}`,
        `left=${availLeft ?? 0}`, `top=${availTop ?? 0}`,
      ].join(",");
      preview = window.open("about:blank", "_blank", features);
      if (!preview) {
        showError("The browser blocked the presentation preview window.");
        return;
      }
      preview.opener = null;
      preview.document.title = "Presentation preview";
      preview.document.body.textContent = "Loading presentation…";
    }

    const target = preview;
    target.focus();
    pending = true;
    try {
      await flushPendingTextSave();
      await saveDexie();
      if (disposed || target.closed) return;
      if (getFileInfo()?.id !== fileId) {
        target.close();
        return;
      }
      const url = new URL(genPlayerUrl({ slideIndex, layoutType: "slide" }), window.location.href);
      url.searchParams.set("previewWindow", "1");
      target.location.replace(url.href);
    } catch (cause) {
      target.close();
      if (!disposed) showError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      pending = false;
    }
  };
}
