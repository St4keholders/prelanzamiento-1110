"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * Video del patrocinador a pantalla completa; al terminar (o con un clic) muestra el afiche.
 * El clic en el logo cuenta como gesto del usuario, así que el video arranca con sonido.
 */
export function PromoVideo({
  video,
  poster,
  posterWidth,
  posterHeight,
  background = "#18283F",
}: {
  video: string;
  poster: string;
  posterWidth: number;
  posterHeight: number;
  background?: string;
}) {
  const [stage, setStage] = useState<"video" | "poster">("video");

  if (stage === "video") {
    return (
      <div
        className="absolute inset-0 bg-black"
        onClick={(e) => {
          e.stopPropagation();
          setStage("poster");
        }}
      >
        <video
          src={video}
          autoPlay
          playsInline
          onEnded={() => setStage("poster")}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background }}>
      <Image
        src={poster}
        alt="Afiche del patrocinador"
        width={posterWidth}
        height={posterHeight}
        unoptimized
        priority
        className="h-full w-auto object-contain"
      />
    </div>
  );
}
