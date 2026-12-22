import { useRef, useState } from "react";
import { ImagePlus, Loader2, Star, X } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { toastError } from "@/core/data/errors";
import { parseImageLines } from "./lib";
import { MAX_PRODUCT_IMAGES, uploadProductImage } from "./product-images";

interface ProductImagesFieldProps {
  images: string[];
  /** Functional update: uploads finish after other edits may have happened. */
  onChange: (update: (images: string[]) => string[]) => void;
  onUploadingChange: (uploading: boolean) => void;
}

/** Photo manager: upload or drop files, paste a URL, pick the main photo. */
export function ProductImagesField({ images, onChange, onUploadingChange }: ProductImagesFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState("");

  const add = (urls: string[]) =>
    onChange((current) => [...new Set([...current, ...urls])].slice(0, MAX_PRODUCT_IMAGES));

  const upload = async (files: File[]) => {
    if (files.length === 0 || pending > 0) return;
    const room = MAX_PRODUCT_IMAGES - images.length;
    if (files.length > room) {
      void toastError(`A product can have ${MAX_PRODUCT_IMAGES} photos. Only the first ${Math.max(room, 0)} will be added.`);
    }
    const batch = files.slice(0, Math.max(room, 0));
    if (batch.length === 0) return;

    setPending(batch.length);
    onUploadingChange(true);
    const results = await Promise.allSettled(batch.map(uploadProductImage));
    // Keep the photos that worked, in the order they were picked.
    add(results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])));
    results.forEach((r) => r.status === "rejected" && void toastError(r.reason));
    setPending(0);
    onUploadingChange(false);
  };

  const addUrl = () => {
    const [valid] = parseImageLines(url);
    if (!valid) {
      void toastError("Paste a full image link that starts with https://");
      return;
    }
    add([valid]);
    setUrl("");
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload([...e.dataTransfer.files]);
        }}
        disabled={pending > 0}
        className={`flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-slate-400"
        }`}
      >
        {pending > 0 ? (
          <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
        ) : (
          <ImagePlus className="h-6 w-6 text-slate-500" />
        )}
        <span className="font-medium text-slate-900">
          {pending > 0 ? `Uploading ${pending} photo${pending === 1 ? "" : "s"}…` : "Choose photos or drop them here"}
        </span>
        <span className="text-xs text-slate-500">JPG, PNG or WebP, up to 12 MB each</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Upload product photos"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          void upload(files);
        }}
      />

      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {images.map((src, i) => (
            <li key={src} className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-white">
              <img src={src} alt={`Product photo ${i + 1}`} className="h-full w-full object-contain" />
              {i === 0 ? (
                <span className="absolute bottom-1 left-1 rounded bg-slate-900 px-1.5 py-0.5 text-xs font-medium text-white">
                  Main
                </span>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute bottom-1 left-1 h-7 w-7"
                  title="Make main photo"
                  aria-label={`Make photo ${i + 1} the main photo`}
                  onClick={() => onChange((current) => [src, ...current.filter((x) => x !== src)])}
                >
                  <Star className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-1 top-1 h-7 w-7"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => onChange((current) => current.filter((x) => x !== src))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addUrl();
            }
          }}
          placeholder="Or paste an image link"
          aria-label="Image link"
        />
        <Button type="button" variant="outline" onClick={addUrl} disabled={!url.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}
