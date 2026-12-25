// features/files/dropzone.tsx  (drag and drop, or click to choose; checks type and size at once)
"use client";

import { useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DOC_EXTENSIONS, IMAGE_EXTENSIONS, checkFile, formatBytes } from "./utils";

export function Dropzone({
  kind,
  file,
  onFile,
  error,
  onError,
  disabled,
}: {
  kind: "document" | "image";
  file: File | null;
  onFile: (f: File | null) => void;
  error: string | null;
  onError: (message: string | null) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const exts = kind === "document" ? DOC_EXTENSIONS : IMAGE_EXTENSIONS;

  function take(f: File | undefined) {
    if (!f) return;
    const problem = checkFile(f, kind);
    onError(problem);
    onFile(problem ? null : f);
  }

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) take(e.dataTransfer.files[0]); }}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors",
          over ? "border-primary bg-primary/5" : "border-border",
          error && "border-destructive/60"
        )}
      >
        {file ? (
          <div className="flex w-full items-center justify-between gap-3 text-left">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove the chosen file" disabled={disabled} onClick={() => { onFile(null); onError(null); }}>
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <>
            <FileUp className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm">Drag a file here, or</p>
            <Button type="button" variant="outline" size="sm" className="mt-2" disabled={disabled} onClick={() => input.current?.click()}>
              Choose file
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              {exts.map((e) => e.toUpperCase()).join(", ")} · up to {kind === "document" ? 10 : 25} MB
            </p>
          </>
        )}
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          accept={exts.map((e) => `.${e}`).join(",")}
          onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }}
        />
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-destructive">{error}</p>}
    </div>
  );
}
