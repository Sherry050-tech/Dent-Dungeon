// features/files/auth-image.tsx
// Images are private, so a plain <img src> cannot send the Bearer token. We fetch the bytes with the token,
// make a local blob URL, and only start loading when the picture scrolls into view.
"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { fetchImageBlob } from "./api";

export function AuthImage({
  imageId,
  alt,
  fit = "cover",
  className,
}: {
  imageId: string;
  alt: string;
  fit?: "cover" | "contain";
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const q = useQuery({
    queryKey: queryKeys.imageBlob(imageId),
    queryFn: async () => URL.createObjectURL(await fetchImageBlob(imageId)),
    enabled: visible,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });

  return (
    <div ref={box} className={cn("relative overflow-hidden bg-muted", className)}>
      {q.data && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={q.data}
          alt={alt}
          onError={() => setBroken(true)}
          className={cn("h-full w-full", fit === "cover" ? "object-cover" : "object-contain")}
        />
      ) : q.isError || broken ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center text-xs text-muted-foreground">
          <ImageOff className="h-5 w-5" aria-hidden="true" />
          {broken ? "No preview. Use Download." : "Could not load"}
        </div>
      ) : (
        <Skeleton className="h-full w-full rounded-none" />
      )}
    </div>
  );
}
