// Card pictures: Claude's SVG drawings (cleaned before use) or your own uploaded photos.
// Drawings are shown through blob: URLs in <img>, where an SVG can never run code.

import { use } from "./platform.js";

const MAX_SVG_CHARS = 60000;
const SVG_NS = "http://www.w3.org/2000/svg";
const ALLOWED = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "defs", "lineargradient", "radialgradient", "stop", "clippath", "use"]);
const WIDTH = 400;
const HEIGHT = 300;
const urls = new Map(); // svg text -> blob: URL, so each drawing is turned into a URL once

// Claude's SVG reduced to plain drawing elements, with a fixed size; null if it isn't usable.
export function cleanSvg(text) {
  if (typeof text !== "string" || !text.includes("<svg") || text.length > MAX_SVG_CHARS) return null;
  const source = /xmlns\s*=/.test(text) ? text : text.replace(/<svg\b/, `<svg xmlns="${SVG_NS}"`);
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.localName !== "svg" || root.namespaceURI !== SVG_NS || doc.getElementsByTagName("parsererror").length) return null;
  for (const element of [...root.querySelectorAll("*")]) {
    if (!ALLOWED.has(element.localName.toLowerCase())) element.remove();
  }
  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const link = name === "href" || name.endsWith(":href");
      if (name.startsWith("on") || (link && !attribute.value.startsWith("#"))) element.removeAttribute(attribute.name);
    }
  }
  if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  root.setAttribute("width", String(WIDTH));
  root.setAttribute("height", String(HEIGHT));
  if (!root.querySelector("path, rect, circle, ellipse, polygon, polyline, line")) return null;
  return new XMLSerializer().serializeToString(root);
}

// Where the card's picture can be loaded from, or null when it only has an emoji.
export function pictureUrl(card) {
  if (card.photo_id && /^[\w.~:-]+$/.test(card.photo_id)) return `/_blob/${encodeURIComponent(card.photo_id)}`;
  if (!card.svg) return null;
  if (!urls.has(card.svg)) urls.set(card.svg, URL.createObjectURL(new Blob([card.svg], { type: "image/svg+xml" })));
  return urls.get(card.svg);
}

// The drawing as a PNG on a white background, for Claude to look at.
export async function svgToPng(svg) {
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * 1.5;
  canvas.height = HEIGHT * 1.5;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(image.src);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/png"));
}

export async function canUploadPhotos() {
  return Boolean(await use("assets"));
}

// Store a photo the learner picked; returns the id to keep on the card.
export async function uploadPhoto(file) {
  const assets = await use("assets");
  if (!assets) throw new Error("Photos can't be saved from this view.");
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file?.type || "")) throw new Error("Pick a JPEG, PNG, WebP or GIF picture.");
  try {
    return (await assets.upload(file)).id;
  } catch (error) {
    throw new Error(error?.message || "The photo couldn't be saved.");
  }
}
