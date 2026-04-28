"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  imageObjectKey,
  MATERIAL_IMAGES_BUCKET,
  publicImageUrl,
} from "@/lib/storage";
import type { MaterialImage } from "@/types/db";
import {
  deleteMaterialImage,
  registerMaterialImage,
  setMainImage,
} from "./actions";

interface Props {
  materialId: string;
  mainImageId: string | null;
  images: MaterialImage[];
}

export function MaterialImagePanel({ materialId, mainImageId, images }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const supabase = createClient();
    setBusy(true);
    setError(null);
    try {
      let i = 0;
      for (const file of files) {
        i += 1;
        setProgress(`업로드 중 (${i}/${files.length}) ${file.name}…`);
        if (!file.type.startsWith("image/")) {
          throw new Error(`이미지 파일이 아닙니다: ${file.name}`);
        }
        const path = imageObjectKey(materialId, file.name);
        const { error: upErr } = await supabase.storage
          .from(MATERIAL_IMAGES_BUCKET)
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type,
          });
        if (upErr) throw new Error(`Storage: ${upErr.message}`);
        await registerMaterialImage({
          material_id: materialId,
          storage_path: path,
          alt_text: file.name,
        });
      }
      setProgress(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "업로드 실패");
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleSetMain(imageId: string) {
    setBusy(true);
    setError(null);
    try {
      await setMainImage(materialId, imageId);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "메인 지정 실패");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(imageId: string) {
    if (!confirm("이 이미지를 삭제하시겠습니까?")) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMaterialImage(imageId);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }

  const mainImage =
    images.find((i) => i.id === mainImageId) ??
    images[0] ??
    null;
  const others = images.filter((i) => i.id !== (mainImage?.id ?? null));

  return (
    <div className="px-4 py-3 border-b border-line-2">
      <div className="text-[10px] text-text-4 uppercase tracking-widest font-medium mb-2">
        Images
      </div>

      {/* Main dropzone (also serves as upload target) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={[
          "relative aspect-[4/3] bg-concrete-2 border-2 border-dashed cursor-pointer overflow-hidden grid place-items-center",
          dragOver ? "border-hivis" : "border-line-2 hover:border-line-3",
        ].join(" ")}
      >
        {mainImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={publicImageUrl(mainImage.storage_path) ?? ""}
            alt={mainImage.alt_text ?? ""}
            className="w-full h-full object-contain bg-concrete-2"
          />
        ) : (
          <div className="text-center px-3">
            <div className="font-mono text-[10px] text-text-4 uppercase tracking-widest mb-1">
              Main image
            </div>
            <div className="text-[11px] text-text-3">
              드래그앤드롭 / 클릭하여 업로드
            </div>
            <div className="text-[10px] text-text-4 mt-1">PNG · JPG · WebP</div>
          </div>
        )}
        {dragOver && (
          <div className="absolute inset-0 bg-hivis/15 grid place-items-center pointer-events-none">
            <span className="font-mono text-[10px] uppercase tracking-widest text-hivis">
              Drop to upload
            </span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Gallery thumbnails */}
      {(others.length > 0 || mainImage) && (
        <div className="grid grid-cols-4 gap-1.5 mt-2">
          {mainImage && (
            <Thumb
              image={mainImage}
              isMain
              onSetMain={() => undefined}
              onDelete={() => handleDelete(mainImage.id)}
              disabled={busy}
            />
          )}
          {others.map((img) => (
            <Thumb
              key={img.id}
              image={img}
              isMain={false}
              onSetMain={() => handleSetMain(img.id)}
              onDelete={() => handleDelete(img.id)}
              disabled={busy}
            />
          ))}
        </div>
      )}

      {progress && (
        <div className="mt-2 font-mono text-[10px] text-text-3">{progress}</div>
      )}
      {error && (
        <div className="mt-2 font-mono text-[10px] text-alert">{error}</div>
      )}
    </div>
  );
}

function Thumb({
  image,
  isMain,
  onSetMain,
  onDelete,
  disabled,
}: {
  image: MaterialImage;
  isMain: boolean;
  onSetMain: () => void;
  onDelete: () => void;
  disabled: boolean;
}) {
  const url = publicImageUrl(image.storage_path);
  return (
    <div className="relative aspect-square bg-concrete-2 border border-line-2 group">
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={image.alt_text ?? ""} className="w-full h-full object-cover" />
      )}
      {isMain && (
        <span className="absolute top-1 left-1 bg-hivis text-concrete-0 font-mono text-[8px] uppercase tracking-widest px-1 py-0.5 leading-none">
          MAIN
        </span>
      )}
      <div className="absolute inset-0 bg-concrete-0/0 group-hover:bg-concrete-0/60 grid place-items-center gap-1 transition">
        {!isMain && (
          <button
            onClick={onSetMain}
            disabled={disabled}
            className="opacity-0 group-hover:opacity-100 bg-concrete-0 text-text-0 border border-line-3 font-mono text-[9px] uppercase tracking-widest px-1.5 py-0.5 hover:bg-hivis hover:text-concrete-0 disabled:opacity-30"
          >
            Set main
          </button>
        )}
        <button
          onClick={onDelete}
          disabled={disabled}
          className="opacity-0 group-hover:opacity-100 bg-concrete-0 text-alert border border-line-3 font-mono text-[9px] uppercase tracking-widest px-1.5 py-0.5 hover:bg-alert hover:text-concrete-0 disabled:opacity-30"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
