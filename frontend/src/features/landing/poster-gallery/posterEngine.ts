import {
  arcTransform,
  clamp,
  frameEase,
  gestureIntent,
  itemIndex,
  POSTER_GALLERY,
  pinnedOffset,
  poolShape,
  rebaseOffset,
  throwStep,
  type Point,
} from "./posterPhysics";
import type { PosterArtwork } from "./posterArtwork";
import { createPosterCaption } from "./posterCaption";

export interface PosterElements {
  root: HTMLElement;
  stage: HTMLElement;
  grid: HTMLElement;
  spot: HTMLElement;
  focus: HTMLElement;
  focusImage: HTMLImageElement;
  close: HTMLButtonElement;
  dim: HTMLElement;
  title: HTMLElement;
  year: HTMLElement;
  description: HTMLElement;
  caret: HTMLElement;
  accessible: HTMLElement;
  entry: HTMLButtonElement;
  caption: HTMLElement;
  descriptionBox: HTMLElement;
  expand: HTMLButtonElement;
}
interface Cell {
  button: HTMLButtonElement;
  image: HTMLImageElement;
  key: string;
  item: PosterArtwork | null;
  x: number;
  y: number;
  size: number;
}

/** Reference DOM/CSS engine, adapted to scoped, pooled, accessible hero use.
 * No React updates, DOM queries or image assignments in ordinary motion frames.
 */
export function createPosterEngine(
  el: PosterElements,
  items: PosterArtwork[],
  options: {
    suspended: boolean;
    forceFallback: boolean;
  },
) {
  let dead = false,
    raf = 0,
    last = 0,
    inView = false;
  let pageVisible = !document.hidden,
    suspended = options.suspended;
  let width = 1,
    height = 1,
    baseSize = POSTER_GALLERY.cellSize as number;
  let size = baseSize,
    targetSize = baseSize;
  let offset: Point = { x: 0, y: 0 },
    target: Point = { ...offset };
  let velocity: Point = { x: 0, y: 0 },
    mouse: Point = { x: 0, y: 0 },
    mouseTarget: Point = { ...mouse };
  let press: null | {
    id: number;
    x: number;
    y: number;
    start: Point;
    last: Point;
    time: number;
    touch: boolean;
    drag: boolean;
    held: boolean;
    cell: Cell | undefined;
  } = null;
  let focused: null | { item: PosterArtwork; key: string; origin: Cell } =
    null;
  let returning = false,
    focusReady = false;
  let throwing = false;
  let tilt: Point = { x: 0, y: 0 },
    tiltTarget: Point = { x: 0, y: 0 };
  let spotlight: Point = { x: 0, y: 0 },
    spotDirty = true;
  let layoutDirty = true,
    selectedKey = "",
    suppressClick = false;
  const cells: Cell[] = [],
    timers = new Set<number>(), typingTimers = new Set<number>();
  let renderedWindow = "",
    slots: Cell[] = [];
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarse = window.matchMedia("(pointer: coarse), (max-width: 767px)");
  const fallback = () =>
    motion.matches || coarse.matches || options.forceFallback;
  const animate = () => !motion.matches && !options.forceFallback;
  const available = () => !dead && !suspended && inView && pageVisible;
  const later = (callback: () => void, delay: number, typing = false) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      typingTimers.delete(id);
      if (!dead) callback();
    }, delay);
    timers.add(id);
    if (typing) typingTimers.add(id);
    return id;
  };
  let pressTimer = 0;
  let caption: ReturnType<typeof createPosterCaption> | undefined;
  let captionCompleted = false;
  const cancelPressTimer = () => {
    clearTimeout(pressTimer);
    timers.delete(pressTimer);
    pressTimer = 0;
  };
  const stopTyping = () => {
    typingTimers.forEach((id) => { clearTimeout(id); timers.delete(id); });
    typingTimers.clear();
    el.caret.hidden = true;
  };
  const stopTimers = () => {
    stopTyping();
    timers.forEach(clearTimeout);
    timers.clear();
  };
  const wake = () => {
    if (!available() || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  function addCell(): Cell {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "poster-cell";
    button.tabIndex = -1;
    const image = document.createElement("img");
    image.alt = "";
    image.draggable = false;
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      button.dataset.failed = "true";
      image.removeAttribute("src");
    });
    const reserve = document.createElement("span");
    reserve.className = "poster-metadata-reserve";
    reserve.setAttribute("aria-hidden", "true");
    button.append(image, reserve);
    el.grid.append(button);
    const cell: Cell = {
      button,
      image,
      key: "",
      item: null,
      x: 0,
      y: 0,
      size: 0,
    };
    cells.push(cell);
    return cell;
  }
  function render() {
    const shape = poolShape(width, height, size);
    const startX = Math.floor((-offset.x - mouse.x) / size) - 2;
    const startY = Math.floor((-offset.y - mouse.y) / size) - 2;
    const count = shape.columns * shape.rows;
    const nextWindow = `${startX}:${startY}:${shape.columns}:${shape.rows}`;
    if (nextWindow !== renderedWindow) {
      const keys = Array.from(
        { length: count },
        (_, index) =>
          `${startX + (index % shape.columns)}:${startY + Math.floor(index / shape.columns)}`,
      );
      const needed = new Set(keys),
        existing = new Map(cells.map((cell) => [cell.key, cell]));
      const free = cells.filter((cell) => !needed.has(cell.key));
      slots = keys.map((key) => existing.get(key) ?? free.pop() ?? addCell());
      const used = new Set(slots);
      cells.forEach((cell) => {
        if (!used.has(cell)) {
          cell.button.hidden = true;
          cell.button.inert = true;
          cell.button.tabIndex = -1;
        }
      });
      renderedWindow = nextWindow;
    }
    for (let index = 0; index < count; index++) {
      const cell = slots[index]!;
      const x = startX + (index % shape.columns),
        y = startY + Math.floor(index / shape.columns);
      const key = `${x}:${y}`,
        item = items[itemIndex(x, y, items.length)];
      const left = x * size + offset.x + mouse.x,
        top = y * size + offset.y + mouse.y;
      const arc = arcTransform(
        left + size / 2,
        width,
        fallback() ? 0 : POSTER_GALLERY.arcAmount,
      );
      cell.button.hidden = false;
      cell.x = x;
      cell.y = y;
      cell.key = key;
      if (item && cell.item?.id !== item.id) {
        cell.item = item;
        cell.button.setAttribute(
          "aria-label",
          `${item.title}${item.year ? ` (${item.year})` : ""} · focus artwork`,
        );
        cell.button.dataset.failed = String(!item.src);
        if (item.src) cell.image.src = item.src;
        else cell.image.removeAttribute("src");
      }
      const visible =
        left + size > 0 && left < width && top + size > 0 && top < height;
      cell.button.inert = !visible || !!focused || returning;
      cell.button.tabIndex =
        visible && key === selectedKey && !focused ? 0 : -1;
      if (cell.size !== size) {
        cell.button.style.width = cell.button.style.height = `${size}px`;
        cell.size = size;
      }
      cell.button.style.opacity = String(arc.opacity);
      cell.button.style.transform = `translate3d(${left}px,${top}px,${arc.z}px) rotateY(${arc.yaw}deg) scale(${arc.scale})`;
    }
    el.root.dataset.cells = String(count);
  }
  function typewriter(item: PosterArtwork) {
    stopTyping();
    const parts = [
      { el: el.title, text: item.title, speed: 60 },
      { el: el.year, text: item.year, speed: 45 },
      { el: el.description, text: item.description, speed: 22 },
    ];
    parts.forEach((part) => {
      part.el.textContent = "";
    });
    if (!animate()) {
      parts.forEach((part) => {
        part.el.textContent = part.text;
      });
      return;
    }
    el.caret.hidden = false;
    let part = 0,
      character = 0;
    const next = () => {
      if (!focused || returning) return;
      const current = parts[part];
      if (!current) {
        later(() => {
          el.caret.hidden = true;
        }, 400, true);
        return;
      }
      if (character < current.text.length) {
        current.el.textContent += current.text[character++];
        later(next, current.speed + Math.random() * 20, true);
      } else {
        part++;
        character = 0;
        later(next, 180, true);
      }
    };
    next();
  }
  function openFocus(cell: Cell) {
    if (!available() || focused || returning || !cell.item) return;
    velocity = { x: 0, y: 0 };
    throwing = false;
    press = null;
    cancelPressTimer();
    const stage = el.stage.getBoundingClientRect(),
      rect = cell.button.getBoundingClientRect();
    const finalWidth = Math.min(
      size * 1.5,
      width * (fallback() ? 0.8 : 0.45),
      (height - 64) / 1.25,
    );
    focused = { item: { ...cell.item }, key: cell.key, origin: cell };
    captionCompleted = false;
    focusReady = false;
    tilt = { x: 0, y: 0 };
    tiltTarget = { ...tilt };
    el.focusImage.removeAttribute("src");
    el.focus.dataset.failed = String(!cell.item.src);
    if (cell.item.src) el.focusImage.src = cell.item.src;
    el.focus.setAttribute(
      "aria-label",
      `${cell.item.title}${cell.item.year ? ` (${cell.item.year})` : ""}`,
    );
    el.accessible.textContent =
      cell.item.description || "No synopsis is available for this movie.";
    el.title.textContent =
      el.year.textContent =
      el.description.textContent =
        "";
    el.focus.hidden = false;
    el.focus.inert = false;
    el.focus.style.cssText = `width:${finalWidth}px;height:${finalWidth * 1.25}px;left:${rect.left - stage.left + rect.width / 2}px;top:${rect.top - stage.top + rect.height / 2}px;transform:translate(-50%,-50%) scale(${rect.width / finalWidth});opacity:0;transition:none`;
    void el.focus.offsetWidth;
    el.root.dataset.focused = "true";
    el.grid.inert = true;
    el.focus.style.transition = animate()
      ? "left 550ms cubic-bezier(.22,1,.36,1),top 550ms cubic-bezier(.22,1,.36,1),transform 600ms cubic-bezier(.34,1.25,.64,1),opacity 300ms ease"
      : "none";
    el.focus.style.left = `${width / 2}px`;
    el.focus.style.top = `${height / 2}px`;
    el.focus.style.transform = "translate(-50%,-50%) scale(1)";
    el.focus.style.opacity = "1";
    caption?.destroy();
    caption = createPosterCaption({ caption: el.caption, box: el.descriptionBox, text: el.description, toggle: el.expand, title: el.title }, focused.item.description, !animate(), () => {
      stopTyping();
      captionCompleted = true;
      if (!focused) return;
      el.title.textContent = focused.item.title;
      el.year.textContent = focused.item.year;
      el.description.textContent = focused.item.description;
    }, focused.item.title);
    el.close.focus({ preventScroll: true });
    later(
      () => {
        if (!focused || returning) return;
        focusReady = true;
        if (!captionCompleted) typewriter(focused.item);
        wake();
      },
      animate() ? POSTER_GALLERY.focusMovement : 0,
    );
    layoutDirty = true;
    wake();
  }
  function closeFocus(immediate = false, restore = true) {
    if (!focused || (returning && !immediate)) return;
    const snapshot = focused;
    returning = true;
    focusReady = false;
    stopTimers();
    caption?.destroy();
    caption = undefined;
    el.root.dataset.returning = "true";
    el.root.dataset.focused = "false";
    el.focus.inert = true;
    const matching = cells.find(
      (cell) => cell.key === snapshot.key && cell.item?.id === snapshot.item.id,
    );
    const stage = el.stage.getBoundingClientRect(),
      rect = matching?.button.getBoundingClientRect();
    const finalWidth = parseFloat(el.focus.style.width);
    el.focus.style.left = `${rect ? rect.left - stage.left + rect.width / 2 : width / 2}px`;
    el.focus.style.top = `${rect ? rect.top - stage.top + rect.height / 2 : height / 2}px`;
    el.focus.style.transform = `translate(-50%,-50%) scale(${rect ? rect.width / finalWidth : 0.3})`;
    el.focus.style.opacity = "0";
    const finish = () => {
      el.focus.hidden = true;
      el.grid.inert = false;
      focused = null;
      returning = false;
      delete el.root.dataset.returning;
      layoutDirty = true;
      render();
      if (restore && available()) {
        const targetCell = cells.find(
          (cell) => cell.item?.id === snapshot.item.id && !cell.button.inert,
        );
        (matching && !matching.button.inert
          ? matching.button
          : (targetCell?.button ?? el.entry)
        ).focus({ preventScroll: true });
      }
      wake();
    };
    if (immediate || !animate()) finish();
    else later(finish, POSTER_GALLERY.focusTransform);
  }
  function tick(now: number) {
    raf = 0;
    if (!available()) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let moving = false;
    if (!focused && !returning) {
      const ease = animate() ? frameEase(0.15, dt) : 1;
      size += (targetSize - size) * ease;
      offset.x += (target.x - offset.x) * ease;
      offset.y += (target.y - offset.y) * ease;
      const motionStep = throwStep(
        throwing && !press ? velocity : { x: 0, y: 0 },
        dt,
      );
      if (throwing && motionStep.settled) throwing = false;
      if (!press) velocity = motionStep.velocity;
      offset.x += motionStep.delta.x;
      target.x += motionStep.delta.x;
      offset.y += motionStep.delta.y;
      target.y += motionStep.delta.y;
      const pa = fallback() || press ? { x: 0, y: 0 } : mouseTarget;
      const paEase = animate() ? frameEase(POSTER_GALLERY.parallaxEase, dt) : 1;
      mouse.x += (pa.x - mouse.x) * paEase;
      mouse.y += (pa.y - mouse.y) * paEase;
      moving =
        Math.abs(targetSize - size) > 0.05 ||
        Math.hypot(target.x - offset.x, target.y - offset.y) > 0.1 ||
        !motionStep.settled ||
        Math.hypot(pa.x - mouse.x, pa.y - mouse.y) > 0.05;
      if (!moving && !press) {
        size = targetSize;
        offset = { ...target };
        mouse = { ...pa };
      }
      if (!press && Math.abs(size - baseSize) < 0.05) {
        const normalized = rebaseOffset(offset, target, size, items.length);
        const sx = Math.round((offset.x - normalized.offset.x) / size),
          sy = Math.round((offset.y - normalized.offset.y) / size);
        if (sx || sy) {
          cells.forEach((cell) => {
            const oldKey = cell.key;
            cell.x += sx;
            cell.y += sy;
            cell.key = `${cell.x}:${cell.y}`;
            if (selectedKey === oldKey) selectedKey = cell.key;
          });
          renderedWindow = "";
          layoutDirty = true;
        }
        offset = normalized.offset;
        target = normalized.target;
      }
      if (moving || layoutDirty || press) render();
    } else if (focusReady && !returning && !fallback()) {
      const ease = frameEase(0.14, dt);
      tilt.x += (tiltTarget.x - tilt.x) * ease;
      tilt.y += (tiltTarget.y - tilt.y) * ease;
      el.focus.style.transform = `translate(-50%,-50%) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(1)`;
      moving = Math.hypot(tiltTarget.x - tilt.x, tiltTarget.y - tilt.y) > 0.02;
    }
    if (spotDirty) {
      el.spot.style.setProperty("--mx", `${spotlight.x}px`);
      el.spot.style.setProperty("--my", `${spotlight.y}px`);
      spotDirty = false;
    }
    layoutDirty = false;
    if (moving) raf = requestAnimationFrame(tick);
  }
  function point(event: PointerEvent) {
    const rect = el.stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function down(event: PointerEvent) {
    if (
      !available() ||
      focused ||
      returning ||
      !event.isPrimary ||
      event.button !== 0 ||
      press
    )
      return;
    const p = point(event),
      cell = cells.find((cell) => cell.button.contains(event.target as Node));
    velocity = { x: 0, y: 0 };
    throwing = false;
    press = {
      id: event.pointerId,
      x: p.x,
      y: p.y,
      start: { ...offset },
      last: p,
      time: performance.now(),
      touch: event.pointerType === "touch",
      drag: false,
      held: false,
      cell,
    };
    suppressClick = false;
    if (!fallback()) {
      el.stage.setPointerCapture(event.pointerId);
      pressTimer = later(() => {
        if (!press || press.drag) return;
        press.held = true;
        targetSize = baseSize * POSTER_GALLERY.zoomValue;
        target = pinnedOffset(
          size,
          targetSize,
          { x: width / 2, y: height / 2 },
          offset,
        );
        wake();
      }, POSTER_GALLERY.pressZoomDelay);
    }
  }
  function move(event: PointerEvent) {
    if (!available()) return;
    const p = point(event);
    if (event.pointerType === "mouse") {
      spotlight = p;
      spotDirty = true;
    }
    if (focused) {
      if (focusReady && !fallback()) {
        // Stationary target, not the already tilted bounding box.
        const w = parseFloat(el.focus.style.width),
          h = parseFloat(el.focus.style.height);
        tiltTarget = {
          x: -clamp((p.y - height / 2) / (h / 2), -1.4, 1.4) * 10,
          y: clamp((p.x - width / 2) / (w / 2), -1.4, 1.4) * 10,
        };
      }
      wake();
      return;
    }
    if (!press) {
      if (
        !fallback() &&
        event.pointerType === "mouse" &&
        !el.grid.contains(document.activeElement)
      )
        mouseTarget = {
          x: (width / 2 - p.x) * POSTER_GALLERY.parallaxStrength,
          y: (height / 2 - p.y) * POSTER_GALLERY.parallaxStrength,
        };
      wake();
      return;
    }
    if (event.pointerId !== press.id) return;
    const dx = p.x - press.x,
      dy = p.y - press.y;
    const intent = gestureIntent(dx, dy, press.touch);
    if (intent === "scroll" && !press.drag) {
      cancel(true);
      suppressClick = true;
      return;
    }
    if (intent === "drag" && !press.drag) {
      press.drag = true;
      cancelPressTimer();
      if (el.grid.contains(document.activeElement))
        el.entry.focus({ preventScroll: true });
      press.start = { ...offset };
      el.stage.setPointerCapture(event.pointerId);
      el.root.dataset.dragging = "true";
    }
    const now = performance.now(),
      dt = Math.max(0.001, (now - press.time) / 1000);
    velocity.x =
      clamp(
        (p.x - press.last.x) / dt,
        -POSTER_GALLERY.throwMaxSpeed,
        POSTER_GALLERY.throwMaxSpeed,
      ) *
        0.6 +
      velocity.x * 0.4;
    velocity.y =
      clamp(
        (p.y - press.last.y) / dt,
        -POSTER_GALLERY.throwMaxSpeed,
        POSTER_GALLERY.throwMaxSpeed,
      ) *
        0.6 +
      velocity.y * 0.4;
    press.last = p;
    press.time = now;
    if (press.drag) {
      offset = {
        x: press.start.x + dx,
        y: press.start.y + (press.touch ? 0 : dy),
      };
      target = { ...offset };
      layoutDirty = true;
    }
    wake();
  }
  function end(event: PointerEvent) {
    if (!press || event.pointerId !== press.id) return;
    const snapshot = press;
    const elapsed = performance.now() - press.time;
    if (
      !snapshot.drag ||
      elapsed > 100 ||
      motion.matches ||
      options.forceFallback ||
      Math.hypot(velocity.x, velocity.y) < POSTER_GALLERY.throwMinSpeed
    )
      velocity = { x: 0, y: 0 };
    if (snapshot.touch) velocity.y = 0;
    throwing =
      snapshot.drag &&
      Math.hypot(velocity.x, velocity.y) >= POSTER_GALLERY.throwMinSpeed;
    press = null;
    cancelPressTimer();
    if (el.stage.hasPointerCapture(event.pointerId))
      el.stage.releasePointerCapture(event.pointerId);
    el.root.dataset.dragging = "false";
    target = pinnedOffset(
      size,
      baseSize,
      { x: width / 2, y: height / 2 },
      offset,
    );
    targetSize = baseSize;
    mouseTarget = { x: 0, y: 0 };
    suppressClick = true;
    layoutDirty = true;
    if (!snapshot.drag && !snapshot.held && snapshot.cell)
      openFocus(snapshot.cell);
    wake();
  }
  function cancel(restoreZoom = true) {
    const id = press?.id;
    press = null;
    cancelPressTimer();
    velocity = { x: 0, y: 0 };
    throwing = false;
    if (id !== undefined && el.stage.hasPointerCapture(id))
      el.stage.releasePointerCapture(id);
    el.root.dataset.dragging = "false";
    if (restoreZoom) {
      target = pinnedOffset(
        size,
        baseSize,
        { x: width / 2, y: height / 2 },
        offset,
      );
      targetSize = baseSize;
    }
    mouseTarget = { x: 0, y: 0 };
    layoutDirty = true;
    wake();
  }
  const click = (event: MouseEvent) => {
    if (event.detail > 0 && suppressClick) {
      event.preventDefault();
      suppressClick = false;
      return;
    }
    if (event.detail !== 0 || !available()) return;
    const cell = cells.find((cell) =>
      cell.button.contains(event.target as Node),
    );
    if (cell) openFocus(cell);
  };
  const keydown = (event: KeyboardEvent) => {
    if (suspended) return;
    if (event.key === "Escape" && focused && !returning) {
      event.preventDefault();
      event.stopPropagation();
      closeFocus();
      return;
    }
    const cell = cells.find((cell) => cell.button === event.target);
    if (
      !cell ||
      !["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)
    )
      return;
    event.preventDefault();
    cancel();
    const x =
      cell.x +
      (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0);
    const y =
      cell.y +
      (event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0);
    selectedKey = `${x}:${y}`;
    offset = target = {
      x: width / 2 - (x + 0.5) * size,
      y: height / 2 - (y + 0.5) * size,
    };
    render();
    cells
      .find((cell) => cell.key === selectedKey)
      ?.button.focus({ preventScroll: true });
  };
  const leave = () => {
    mouseTarget = { x: 0, y: 0 };
    tiltTarget = { x: 0, y: 0 };
    wake();
  };
  const focusError = () => {
    el.focus.dataset.failed = "true";
    el.focusImage.removeAttribute("src");
  };
  const dismiss = () => closeFocus();
  const browse = () => {
    cancel(false);
    mouseTarget = { ...mouse };
    target = { ...offset };
    targetSize = size;
    const candidates = cells.filter(
      (cell) => !cell.button.inert && !cell.button.hidden,
    );
    const cell = candidates.sort(
      (a, b) =>
        Math.hypot(
          a.x * size + offset.x - width / 2,
          a.y * size + offset.y - height / 2,
        ) -
        Math.hypot(
          b.x * size + offset.x - width / 2,
          b.y * size + offset.y - height / 2,
        ),
    )[0];
    if (cell) {
      selectedKey = cell.key;
      render();
      cell.button.focus({ preventScroll: true });
    }
  };
  const measure = () => {
    if (el.grid.contains(document.activeElement))
      el.entry.focus({ preventScroll: true });
    const rect = el.stage.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    // Above ordinary desktop widths only, enlarge cells to keep the 600-node budget.
    baseSize = Math.max(
      POSTER_GALLERY.cellSize,
      width / (26 * POSTER_GALLERY.zoomValue),
      height / (16 * POSTER_GALLERY.zoomValue),
    );
    size = targetSize = baseSize;
    spotlight = { x: width / 2, y: height / 2 };
    spotDirty = true;
    if (focused) closeFocus(true, false);
    cancel();
    render();
    wake();
  };
  const pause = () => {
    if (!available()) {
      cancel();
      cancelAnimationFrame(raf);
      raf = 0;
      if (focused) closeFocus(true, false);
      stopTimers();
    } else wake();
  };
  const visibility = () => {
    pageVisible = !document.hidden;
    pause();
  };
  const preference = () => {
    cancel();
    mouse = mouseTarget = { x: 0, y: 0 };
    tilt = tiltTarget = { x: 0, y: 0 };
    if (focused) closeFocus(true);
    measure();
    pause();
  };
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(([entry]) => {
          inView = !!entry?.isIntersecting;
          pause();
        });
  observer?.observe(el.root);
  if (!observer) inView = true;
  const resize =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  resize?.observe(el.stage);
  if (!resize) window.addEventListener("resize", measure);
  el.stage.addEventListener("pointerdown", down);
  el.root.addEventListener("pointermove", move);
  el.stage.addEventListener("pointerup", end);
  const cancelled = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.id) return;
    suppressClick = true;
    cancel();
  };
  el.stage.addEventListener("pointercancel", cancelled);
  el.stage.addEventListener("lostpointercapture", cancelled);
  el.stage.addEventListener("pointerleave", leave);
  el.grid.addEventListener("click", click);
  el.root.addEventListener("keydown", keydown);
  el.close.addEventListener("click", dismiss);
  el.dim.addEventListener("click", dismiss);
  el.entry.addEventListener("click", browse);
  el.focusImage.addEventListener("error", focusError);
  document.addEventListener("visibilitychange", visibility);
  motion.addEventListener("change", preference);
  coarse.addEventListener("change", preference);
  measure();
  wake();
  return {
    suspend(value: boolean) {
      suspended = value;
      pause();
    },
    destroy() {
      dead = true;
      caption?.destroy();
      caption = undefined;
      cancel();
      stopTimers();
      cancelAnimationFrame(raf);
      raf = 0;
      observer?.disconnect();
      resize?.disconnect();
      window.removeEventListener("resize", measure);
      el.stage.removeEventListener("pointerdown", down);
      el.root.removeEventListener("pointermove", move);
      el.stage.removeEventListener("pointerup", end);
      el.stage.removeEventListener("pointercancel", cancelled);
      el.stage.removeEventListener("lostpointercapture", cancelled);
      el.stage.removeEventListener("pointerleave", leave);
      el.grid.removeEventListener("click", click);
      el.root.removeEventListener("keydown", keydown);
      el.close.removeEventListener("click", dismiss);
      el.entry.removeEventListener("click", browse);
      el.dim.removeEventListener("click", dismiss);
      el.focusImage.removeEventListener("error", focusError);
      document.removeEventListener("visibilitychange", visibility);
      motion.removeEventListener("change", preference);
      coarse.removeEventListener("change", preference);
      cells.forEach((cell) => {
        cell.image.removeAttribute("src");
        cell.button.remove();
      });
      el.focusImage.removeAttribute("src");
      el.focus.hidden = true;
      el.grid.inert = false;
      delete el.root.dataset.focused;
      delete el.root.dataset.returning;
      delete el.root.dataset.dragging;
      delete el.root.dataset.cells;
    },
  };
}
