// Breaks a pop-up into pieces of itself. Every piece holds a copy of the real
// pop-up, cut to its own shape, so the header, buttons and comments fly apart
// with it. It runs outside React because the pop-up is already unmounting.

type Point = [number, number];
const DURATION = 950;

// Cracks run from the impact point to the edge, crossed by one uneven ring.
// Kept to a few dozen pieces so weak phones can still move them.
function makeShards(w: number, h: number, x: number, y: number) {
  const edge: Point[] = [];
  const corners: Point[] = [[0, 0], [w, 0], [w, h], [0, h]];
  corners.forEach(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % 4];
    const steps = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 260));
    for (let s = 0; s < steps; s++) {
      const t = s === 0 ? 0 : (s + (Math.random() - 0.5) * 0.6) / steps;
      edge.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    }
  });
  const ring = edge.map(([px, py]): Point => {
    const t = 0.42 * (0.75 + Math.random() * 0.5);
    return [x + (px - x) * t, y + (py - y) * t];
  });

  return edge.flatMap((_, i) => {
    const j = (i + 1) % edge.length;
    return [
      [[x, y], ring[i], ring[j]] as Point[],
      [ring[i], edge[i], edge[j], ring[j]] as Point[],
    ];
  });
}

/** The thumbnail standing in for whatever the video frame was showing. */
function still(image: string | null) {
  const box = document.createElement("div");
  // Sized from the frame itself: the frame is not a positioned box on desktop
  box.style.cssText =
    "width:100%;height:100%;overflow:hidden;background:#000;display:flex;align-items:center;justify-content:center;color:#fff;font-size:44px";
  if (!image) {
    box.textContent = "▶";
    return box;
  }
  const img = new Image();
  img.src = image;
  img.alt = "";
  img.style.cssText = "display:block;width:100%;height:100%;object-fit:cover";
  box.appendChild(img);
  return box;
}

/** One frozen copy of the pop-up, without anything that would load or play. */
function snapshot(panel: HTMLElement, image: string | null) {
  // Cloning inside a blank document means players in the copy never start loading
  const blank = document.implementation.createHTMLDocument("");
  const copy = blank.importNode(panel, true);
  copy.querySelectorAll("[data-video-frame]").forEach((frame) => {
    if (frame.querySelector("iframe, video")) frame.replaceChildren(still(image));
  });
  copy.querySelectorAll("iframe, video, audio, script, [data-shard-skip]").forEach((el) => el.remove());
  [copy, ...copy.querySelectorAll("[id]")].forEach((el) => el.removeAttribute("id"));
  copy.removeAttribute("data-player-panel");
  copy.classList.add("pv-moving", "shard-copy");
  return document.adoptNode(copy);
}

/**
 * Hides the pop-up and throws its pieces off the screen. `hit` is the button
 * that was pressed: the cracks start there.
 */
export function shatter(panel: HTMLElement, hit: HTMLElement, image: string | null) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const box = panel.getBoundingClientRect();
  const at = hit.getBoundingClientRect();
  const x = at.left + at.width / 2 - box.left;
  const y = at.top + at.height / 2 - box.top;

  // Tag where each area was scrolled to, so the copies can be put at the same
  // place, and leave out comments that are below what can be seen anyway
  const tagged: HTMLElement[] = [];
  for (const el of panel.querySelectorAll<HTMLElement>("*")) {
    if (el.scrollTop || el.scrollLeft) {
      el.dataset.shardScroll = `${el.scrollTop},${el.scrollLeft}`;
      tagged.push(el);
    }
  }
  for (const list of panel.querySelectorAll<HTMLElement>("[data-shard-trim]")) {
    const bottom = Math.min(list.getBoundingClientRect().bottom, box.bottom);
    for (const item of list.children as HTMLCollectionOf<HTMLElement>) {
      if (item.getBoundingClientRect().top < bottom) continue;
      item.dataset.shardSkip = "";
      tagged.push(item);
    }
  }

  const source = snapshot(panel, image);
  for (const el of tagged) {
    delete el.dataset.shardScroll;
    delete el.dataset.shardSkip;
  }
  Object.assign(source.style, {
    position: "absolute",
    margin: "0",
    inset: "auto",
    transform: "none",
    translate: "none",
    scale: "none",
    width: `${box.width}px`,
    height: `${box.height}px`,
    maxWidth: "none",
    maxHeight: "none",
  });

  const layer = document.createElement("div");
  layer.setAttribute("data-glass-shatter", "");
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("inert", "");
  layer.style.cssText = "position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:100";

  const copies: HTMLElement[] = [];
  for (const points of makeShards(box.width, box.height, x, y)) {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(...xs) - left;
    const height = Math.max(...ys) - top;
    if (width < 1 || height < 1) continue;

    // The piece is only as big as its own shape, which keeps phone memory low
    const local = points.map(([px, py]): Point => [px - left, py - top]);
    const cx = local.reduce((sum, p) => sum + p[0], 0) / local.length;
    const cy = local.reduce((sum, p) => sum + p[1], 0) / local.length;
    const dist = Math.hypot(left + cx - x, top + cy - y) || 1;
    const push = 30 + Math.random() * 90;
    const delay = Math.min(110, dist * 0.14);

    const shard = document.createElement("div");
    shard.className = "glass-shard";
    shard.style.cssText = `position:absolute;overflow:hidden;left:${box.left + left}px;top:${box.top + top}px;width:${width}px;height:${height}px;transform-origin:${cx}px ${cy}px;clip-path:polygon(${local.map(([px, py]) => `${px}px ${py}px`).join(",")});animation-delay:${delay}ms;animation-duration:${DURATION - delay}ms`;
    shard.style.setProperty("--dx", `${((left + cx - x) / dist) * push}px`);
    shard.style.setProperty("--dy", `${((top + cy - y) / dist) * push}px`);
    shard.style.setProperty("--fall", `${window.innerHeight * (0.35 + Math.random() * 0.5)}px`);
    shard.style.setProperty("--turn", `${(Math.random() - 0.5) * 120}deg`);

    const copy = source.cloneNode(true) as HTMLElement;
    copy.style.left = `${-left}px`;
    copy.style.top = `${-top}px`;
    copies.push(copy);

    // The broken glass edge
    const outline = local.map((p) => p.join(",")).join(" ");
    const edges = document.createElement("div");
    edges.style.cssText = "position:absolute;inset:0";
    edges.innerHTML = `<svg width="${width}" height="${height}" style="display:block"><polygon points="${outline}" fill="#bfefff" fill-opacity="${(Math.random() * 0.14).toFixed(3)}" stroke="rgba(255,255,255,0.9)" stroke-width="2"/><polygon points="${outline}" fill="none" stroke="rgba(15,23,42,0.45)" stroke-width="0.6"/></svg>`;

    shard.append(copy, edges);
    layer.appendChild(shard);
  }

  document.body.appendChild(layer);
  // Scroll positions only stick once the copies are on the page
  for (const copy of copies) {
    for (const el of copy.querySelectorAll<HTMLElement>("[data-shard-scroll]")) {
      const [top, left] = el.dataset.shardScroll!.split(",").map(Number);
      el.scrollTop = top;
      el.scrollLeft = left;
    }
  }
  panel.style.visibility = "hidden";

  // Clear up when the pieces have finished falling, not after a fixed time: a
  // slow phone can take a while to start. The timer is only a backstop.
  const clear = () => layer.remove();
  Promise.all(layer.getAnimations({ subtree: true }).map((a) => a.finished)).then(clear, clear);
  setTimeout(clear, 5000);
}
