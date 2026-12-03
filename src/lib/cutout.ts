// Removes the near-black studio background of a product photo by flood-filling
// from the borders (so dark bun interiors are preserved), feathers the edge,
// and crops to the burger's bounding box. Returns a transparent PNG data URL.
export type Cutout = { url: string; ratio: number }; // ratio = height / width

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function cutout(src: string, maxSize = 720): Promise<Cutout> {
  const img = await load(src);
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  const THRESH = 26;
  const bg = new Uint8Array(w * h);
  const lum = (i: number) => Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!bg[i] && lum(i) < THRESH) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }

  // alpha: 0 in bg, 255 elsewhere, then blur 2 passes for a soft edge
  let alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = bg[i] ? 0 : 255;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= w) continue;
            s += alpha[yy * w + xx];
            c++;
          }
        }
        out[y * w + x] = s / c;
      }
    }
    alpha = out;
  }
  // tighten the blur a bit so no dark halo remains
  let minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (let i = 0; i < w * h; i++) {
    const a = Math.max(0, Math.min(255, (alpha[i] - 70) * 1.6));
    px[i * 4 + 3] = a;
    if (a > 40) {
      const x = i % w;
      const y = (i / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  ctx.putImageData(data, 0, 0);

  const cw = Math.max(1, maxX - minX + 1);
  const ch = Math.max(1, maxY - minY + 1);
  const crop = document.createElement("canvas");
  crop.width = cw;
  crop.height = ch;
  crop.getContext("2d")!.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return { url: crop.toDataURL("image/png"), ratio: ch / cw };
}
