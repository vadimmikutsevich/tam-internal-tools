const events = Object.freeze({
  PHASE: "phase",
  PAGE_STARTED: "page.started",
  PAGE_LOADED: "page.loaded",
  PAGE_SAVED: "page.saved",
  PAGE_CREATED: "page.created",
  PAGE_COMPLETED: "page.completed",
  PAGE_SKIPPED: "page.skipped",
  PAGE_FAILED: "page.failed",
  IMAGES: "images",
  IMAGES_FINISHED: "images.finished",
});
module.exports = { events };
