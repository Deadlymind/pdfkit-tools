import type { ReactNode } from "react";
import type { ToolSlug } from "./list";

// Each tool as something that happens to pages. Paper is white in both themes, and what a tool marks is red.
const drawings: Record<ToolSlug, ReactNode> = {
  "merge-pdf": (
    <>
      <path className="paper" d="M5 7h17v24H5z" />
      <path className="paper" d="M26 7h17v24H26z" />
      <path className="blue loose" d="M13.5 35v5h21v-5M24 40v5M20.5 42l3.5 3.5 3.5-3.5" />
      <path className="line" d="M9 13h9M9 18h9M30 13h9M30 18h6" />
    </>
  ),
  "split-pdf": (
    <>
      <path className="paper" d="M4 9h16v27H4z" />
      <path className="paper" d="M28 9h16v27H28z" />
      <path className="cut loose" d="M24 3v42" />
      <path className="line" d="M8 15h8M8 20h8M8 25h5M32 15h8M32 20h8" />
    </>
  ),
  "extract-pages": (
    <>
      <path className="paper" d="M6 21h22v23H6z" />
      <path className="line" d="M10 28h14M10 33h14M10 38h9" />
      <path className="paper" d="M20 4h19v26H20z" />
      <path className="blue" d="M29.5 23V10M24.5 15l5-5 5 5" />
    </>
  ),
  "delete-pages": (
    <>
      <path className="paper" d="M5 9h21v29H5z" />
      <path className="paper" d="M22 13l21 5-7 27-21-5z" />
      <path className="red" d="M24.5 24.500l10 9.500M34.5 24l-10 10.5" />
    </>
  ),
  "organize-pdf": (
    <>
      <path className="paper" d="M4 18h15v21H4z" />
      <path className="paper" d="M29 18h15v21H29z" />
      <path className="paper" d="M16.5 8h15v21h-15z" />
      <path className="line" d="M8 32h7M33 32h7" />
      <path className="blue" d="M20 18.500h8M25 15l3.5 3.500L25 22" />
    </>
  ),
  "rotate-pdf": (
    <>
      <path className="paper" d="M6 22h28v19H6z" />
      <path className="line" d="M11 28h18M11 34h12" />
      <path className="blue loose" d="M20 9c10-4 21 2 21 14M41 24l-5-5M41 24l4.5-5.5" />
    </>
  ),
  "jpg-to-pdf": (
    <>
      <path className="paper" d="M9 4h30v40H9z" />
      <path className="pale" d="M14 10h20v20H14z" />
      <path className="ink" d="M14 30l7-10 5 6 3-3 5 7z" />
      <circle className="spot" cx="28.5" cy="15.5" r="2.6" />
      <path className="line" d="M14 37h12" />
    </>
  ),
  "pdf-to-image": (
    <>
      <path className="paper" d="M4 5h20v28H4z" />
      <path className="line" d="M8 11h12M8 16h12M8 21h6" />
      <path className="paper" d="M19 19h25v24H19z" />
      <path className="pale" d="M22 22h19v14H22z" />
      <path className="ink" d="M22 36l6.5-8 4.5 5 3-3 5 6z" />
    </>
  ),
  "add-page-numbers": (
    <>
      <path className="paper" d="M9 4h30v40H9z" />
      <path className="line" d="M15 12h18M15 18h18M15 24h11" />
      <path className="red" d="M21 32.500l3-2.500v9" />
      <path className="red" d="M18 39.500h12" />
    </>
  ),
  "text-watermark": (
    <>
      <path className="paper" d="M9 4h30v40H9z" />
      <path className="line" d="M15 11h18M15 37h18" />
      <path className="red" d="M12 30l21-14 3 5-21 14z" />
      <path className="red" d="M18.5 28.800l11-7.3" />
    </>
  ),
  "image-watermark": (
    <>
      <path className="paper" d="M9 4h30v40H9z" />
      <path className="line" d="M15 11h18M15 17h18M15 23h8" />
      <circle className="red" cx="29.5" cy="32.5" r="7" />
      <path className="red" d="M26.5 32.500l2.3 2.3 3.9-4.3" />
    </>
  ),
  "edit-metadata": (
    <>
      <path className="paper" d="M6 4h26v38H6z" />
      <path className="line" d="M11 11h16M11 17h16" />
      <path className="paper" d="M17 23h27v17H17l-5-8.500z" />
      <circle className="spot" cx="18.5" cy="31.5" r="1.9" />
      <path className="blue" d="M24 29h14M24 34.500h9" />
    </>
  ),
  "booklet-pdf": (
    <>
      <path className="paper" d="M4 12l20 5 20-5v26l-20 5-20-5z" />
      <path className="line" d="M9 19.500l10 2.500M9 25.500l10 2.500M29 22l10-2.500M29 28l10-2.5" />
      <path className="cut" d="M24 17v26" />
      <path className="blue loose" d="M14 7c6-4 14-4 20 0" />
    </>
  ),
  "crop-pdf": (
    <>
      <path className="paper" d="M7 5h34v38H7z" />
      <path className="pale" d="M15 13h18v22H15z" />
      <path className="line" d="M19 19h10M19 24h10M19 29h6" />
      <path className="red" d="M11 13h22v26M37 35H15V9" />
    </>
  ),
  "pdf-to-text": (
    <>
      <path className="paper" d="M4 5h22v32H4z" />
      <path className="pale" d="M8 10h6v17H8zM16.5 10h6v17h-6z" />
      <path className="blue" d="M11 12.5v12l8.5-12v11.5M17.3 22l2.2 2.3 2.2-2.3" />
      <path className="line loose" d="M31 12h13M31 18h13M31 24h13M31 30h8" />
    </>
  ),
};

export function Pictogram({ tool, size = 48 }: { tool: ToolSlug; size?: number }) {
  return (
    <svg className="pictogram" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      {drawings[tool]}
    </svg>
  );
}
