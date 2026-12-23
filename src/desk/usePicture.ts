"use client";
// The address of a picture that somebody brought, so that the page can show it. Photos are shown from a smaller copy:
// a hundred of them at full size would be more than a phone can hold.
import { useEffect, useState } from "react";
import { picture } from "@/kit";
import type { PictureItem } from "./desk";
import { bytesOf, whenGone } from "./store";

const known = new Map<string, Promise<string>>();
const ready = new Map<string, string>();
whenGone((id) => {
  const url = ready.get(id);
  if (url) URL.revokeObjectURL(url);
  ready.delete(id);
  known.delete(id);
});
const most = 1400;

async function addressOf({ id, width, height }: PictureItem): Promise<string> {
  const file = new Blob([await bytesOf(id)]);
  const scale = most / Math.max(width, height);
  if (scale >= 0.7) return URL.createObjectURL(file);
  const small = await createImageBitmap(file, { resizeWidth: Math.round(width * scale), resizeHeight: Math.round(height * scale), resizeQuality: "medium" });
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [small.width, small.height];
  canvas.getContext("2d")?.drawImage(small, 0, 0);
  small.close();
  const url = URL.createObjectURL(await picture(canvas, "image/webp", 0.86));
  canvas.width = 0;
  return url;
}

/** Undefined until it is there. */
export function usePicture(item: PictureItem | undefined): string | undefined {
  const [, again] = useState(0);
  const id = item?.id;
  const own = id?.startsWith("/samples/") ? `${id}?look=new` : id ? ready.get(id) : undefined;
  useEffect(() => {
    if (!item || own) return;
    let wanted = true;
    let address = known.get(item.id);
    if (!address) {
      address = addressOf(item);
      known.set(item.id, address);
      address.then(
        (url) => ready.set(item.id, url),
        () => known.delete(item.id),
      );
    }
    address.then(
      () => {
        if (wanted) again((count) => count + 1);
      },
      () => undefined,
    );
    return () => {
      wanted = false;
    };
  }, [item, own]);
  return own;
}
