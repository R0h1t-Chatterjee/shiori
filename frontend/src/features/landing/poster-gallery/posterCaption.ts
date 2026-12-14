export interface CaptionElements {
  caption: HTMLElement;
  box: HTMLElement;
  text: HTMLElement;
  toggle: HTMLButtonElement;
  title: HTMLElement;
}

/** Caption-only observer: no gallery transforms, recentering or character-frame measurements. */
export function createPosterCaption(
  el: CaptionElements,
  synopsis: string,
  reduced: boolean,
  finishTyping: () => void,
  movieTitle = "",
) {
  const measureText = document.createElement("span");
  measureText.className = "poster-description-measure";
  measureText.setAttribute("aria-hidden", "true");
  measureText.textContent = synopsis;
  el.box.append(measureText);
  const measureTitle = document.createElement("span");
  measureTitle.className = "poster-title-measure";
  measureTitle.setAttribute("aria-hidden", "true");
  measureTitle.textContent = movieTitle;
  el.caption.append(measureTitle);
  let expanded = false, frame = 0, target = 0, dead = false;
  let animation: Animation | undefined;
  el.caption.dataset.expanded = "false";
  el.toggle.setAttribute("aria-expanded", "false");
  el.toggle.textContent = "Read more";
  el.toggle.hidden = true;

  const measure = () => {
    frame = 0;
    if (dead) return;
    // The full-text mirror shares the actual caption width and font, not guessed character counts.
    const full = measureText.offsetHeight;
    const height = el.text.offsetHeight;
    const lineHeight = parseFloat(getComputedStyle(el.text).lineHeight) || 17;
    const titleWidth = el.title.offsetWidth;
    if (titleWidth > 0 && measureTitle.style.width !== `${titleWidth}px`)
      measureTitle.style.width = `${titleWidth}px`;
    const titleLine = parseFloat(getComputedStyle(el.title).lineHeight) || 17;
    el.toggle.hidden = full <= lineHeight * 5 + 1 && measureTitle.offsetHeight <= titleLine * 2 + 1;
    const boxStyle = getComputedStyle(el.box);
    const next = Math.ceil(height + (parseFloat(boxStyle.paddingTop) || 0) + (parseFloat(boxStyle.paddingBottom) || 0));
    if (next === target) return;
    const from = animation ? el.box.offsetHeight : target || next;
    target = next;
    animation?.cancel();
    animation = undefined;
    // ResizeObserver fires on a new wrapped line, not on every typed character.
    if (!expanded && !reduced && el.box.animate && Math.abs(from - next) > 1) {
      animation = el.box.animate([{ height: `${from}px` }, { height: `${next}px` }], {
        duration: 160, easing: "ease-out",
      });
      const current = animation;
      current.onfinish = () => { if (animation === current) animation = undefined; };
    }
  };
  const schedule = () => { if (!frame && !dead) frame = requestAnimationFrame(measure); };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  observer?.observe(el.text);
  observer?.observe(measureText);
  observer?.observe(measureTitle);
  observer?.observe(el.title);
  const toggle = () => {
    expanded = !expanded;
    animation?.cancel();
    finishTyping();
    el.caption.dataset.expanded = String(expanded);
    el.toggle.setAttribute("aria-expanded", String(expanded));
    el.toggle.textContent = expanded ? "Show less" : "Read more";
    // Keep the control in place and keyboard focus stable while revealing the complete synopsis.
    el.caption.scrollTop = 0;
    schedule();
  };
  el.toggle.addEventListener("click", toggle);
  measure();
  return {
    refresh: schedule,
    destroy() {
      dead = true;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      animation?.cancel();
      el.toggle.removeEventListener("click", toggle);
      measureText.remove();
      measureTitle.remove();
      delete el.caption.dataset.expanded;
      el.toggle.hidden = true;
    },
  };
}
