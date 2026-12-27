"use client";

import { toPng } from "html-to-image";

function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "perumahan"
  );
}

export async function exportBrochureElementToPng(
  element: HTMLElement,
  projectName: string
): Promise<void> {
  const exportWidth = element.offsetWidth || 794;
  const exportHeight = element.scrollHeight || element.offsetHeight || 1123;
  const dataUrl = await toPng(element, {
    width: exportWidth,
    height: exportHeight,
    pixelRatio: 2,
    cacheBust: true,
    skipFonts: false,
    style: {
      transform: "none",
      position: "static",
    },
  });

  const link = document.createElement("a");
  link.download = `brosur-${slugifyFilename(projectName)}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
