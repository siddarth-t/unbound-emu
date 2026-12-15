export async function makeCover(file: Blob): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Choose a PNG, JPEG or WebP image.");
  if (!file.size || file.size > 8 * 1024 * 1024)
    throw Error("Cover images must be smaller than 8 MiB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 24000000)
      throw Error(
        "Cover image is too large. Choose an image under 24 megapixels.",
      );
    const scale = Math.min(1, 480 / bitmap.width, 360 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Image processing is unavailable.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.85);
  } finally {
    bitmap.close();
  }
}

// GPU canvases can be cleared by the browser as soon as a frame is
// presented. Sample during rendering and keep only the latest usable image.
export class CoverCapture {
  private canvas = document.createElement("canvas");
  private context = this.canvas.getContext("2d", { willReadFrequently: true });
  private pixels?: ImageData;
  private next = 0;

  sample = (source: HTMLCanvasElement, topScreen: boolean) => {
    const ctx = this.context;
    const now = performance.now();
    if (!ctx || now < this.next || !source.width || !source.height) return;
    this.next = now + 1000;
    try {
      // The primary 3DS display starts in the top left in both layouts.
      const width = topScreen ? 400 : source.width;
      const height = topScreen ? 240 : source.height;
      const scale = Math.min(1, 480 / width, 360 / height);
      this.canvas.width = Math.max(1, Math.round(width * scale));
      this.canvas.height = Math.max(1, Math.round(height * scale));
      ctx.drawImage(
        source,
        0,
        0,
        width,
        height,
        0,
        0,
        this.canvas.width,
        this.canvas.height,
      );
      const image = ctx.getImageData(
        0,
        0,
        this.canvas.width,
        this.canvas.height,
      );
      const data = image.data;
      // Avoid overwriting a good cover with a black loading screen or fade.
      for (let i = 0; i < data.length; i += 4 * 17) {
        if (
          data[i + 3] &&
          (Math.abs(data[i] - data[0]) > 12 ||
            Math.abs(data[i + 1] - data[1]) > 12 ||
            Math.abs(data[i + 2] - data[2]) > 12)
        ) {
          this.pixels = image;
          this.next = now + 5000;
          break;
        }
      }
    } catch {
      // A denied canvas read must never stop emulation.
      this.context = null;
    }
  };

  async screenshot(): Promise<Blob> {
    if (!this.pixels || !this.context) throw Error("No cover frame available");
    this.canvas.width = this.pixels.width;
    this.canvas.height = this.pixels.height;
    this.context.putImageData(this.pixels, 0, 0);
    return new Promise((resolve, reject) =>
      this.canvas.toBlob((blob) =>
        blob ? resolve(blob) : reject(Error("Cover encoding failed")),
      ),
    );
  }
}
