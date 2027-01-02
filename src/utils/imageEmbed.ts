import type { FlowProject, SuiteExportEnvelope } from '../types/flowchart';
import { normalizeProject } from './normalizeProject';

const PNG_TEXT_KEYWORD = 'RouteWeaverProject';
const SVG_METADATA_ID = 'routeweaver-project-data';

export function createExportJsonString(project: FlowProject): string {
  const envelope: SuiteExportEnvelope<FlowProject> = {
    schemaVersion: 1,
    tool: 'route-weaver-flowchart',
    moduleType: 'flowchart',
    exportedAt: new Date().toISOString(),
    project: {
      ...project,
      schemaVersion: 1,
      moduleType: 'flowchart',
    },
  };
  return JSON.stringify(envelope, null, 2);
}

export function parseImportedProjectJson(rawText: string): FlowProject | null {
  try {
    return normalizeProject(JSON.parse(rawText));
  } catch {
    return null;
  }
}

// CRC32 テーブル（PNG チャンク生成用）
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function uint32ToBytes(val: number): Uint8Array {
  return new Uint8Array([
    (val >>> 24) & 0xff,
    (val >>> 16) & 0xff,
    (val >>> 8) & 0xff,
    val & 0xff,
  ]);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const b64 = dataUrl.slice(comma + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function uint8ArrayToPngDataUrl(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/**
 * PNG DataURL の IEND チャンク直前に RouteWeaverProject tEXt チャンク（Base64化JSON）を埋め込む
 */
export function embedProjectInPngDataUrl(
  pngDataUrl: string,
  project: FlowProject
): string {
  try {
    const pngBytes = dataUrlToUint8Array(pngDataUrl);
    if (
      pngBytes.length < 24 ||
      pngBytes[0] !== 0x89 ||
      pngBytes[1] !== 0x50 ||
      pngBytes[2] !== 0x4e ||
      pngBytes[3] !== 0x47
    ) {
      return pngDataUrl;
    }

    const jsonStr = createExportJsonString(project);
    const b64Payload = utf8ToBase64(jsonStr);
    const keyBytes = new TextEncoder().encode(PNG_TEXT_KEYWORD);
    const valBytes = new TextEncoder().encode(b64Payload);

    const chunkData = new Uint8Array(keyBytes.length + 1 + valBytes.length);
    chunkData.set(keyBytes, 0);
    chunkData[keyBytes.length] = 0;
    chunkData.set(valBytes, keyBytes.length + 1);

    const typeBytes = new Uint8Array([0x74, 0x45, 0x58, 0x74]); // "tEXt"
    const typeAndData = new Uint8Array(4 + chunkData.length);
    typeAndData.set(typeBytes, 0);
    typeAndData.set(chunkData, 4);

    const chunkCrc = crc32(typeAndData);
    const newChunk = new Uint8Array(4 + typeAndData.length + 4);
    newChunk.set(uint32ToBytes(chunkData.length), 0);
    newChunk.set(typeAndData, 4);
    newChunk.set(uint32ToBytes(chunkCrc), 4 + typeAndData.length);

    let offset = 8;
    let iendPos = -1;
    while (offset + 8 <= pngBytes.length) {
      const length = readUint32(pngBytes, offset);
      const type = String.fromCharCode(
        pngBytes[offset + 4],
        pngBytes[offset + 5],
        pngBytes[offset + 6],
        pngBytes[offset + 7]
      );
      if (type === 'IEND') {
        iendPos = offset;
        break;
      }
      offset += 12 + length;
    }
    if (iendPos < 0) return pngDataUrl;

    const merged = new Uint8Array(pngBytes.length + newChunk.length);
    merged.set(pngBytes.subarray(0, iendPos), 0);
    merged.set(newChunk, iendPos);
    merged.set(pngBytes.subarray(iendPos), iendPos + newChunk.length);

    return uint8ArrayToPngDataUrl(merged);
  } catch {
    return pngDataUrl;
  }
}

/**
 * PNG バイナリから埋め込まれた RouteWeaver プロジェクトを抽出する
 */
export function extractProjectFromPngBuffer(
  buffer: ArrayBuffer
): FlowProject | null {
  try {
    const bytes = new Uint8Array(buffer);
    if (
      bytes.length < 24 ||
      bytes[0] !== 0x89 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x4e ||
      bytes[3] !== 0x47
    ) {
      return null;
    }

    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const length = readUint32(bytes, offset);
      const type = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7]
      );
      if (type === 'tEXt' && offset + 8 + length <= bytes.length) {
        const data = bytes.subarray(offset + 8, offset + 8 + length);
        const nullIdx = data.indexOf(0);
        if (nullIdx > 0) {
          const keyword = new TextDecoder().decode(data.subarray(0, nullIdx));
          if (keyword === PNG_TEXT_KEYWORD) {
            const b64 = new TextDecoder().decode(data.subarray(nullIdx + 1));
            const jsonStr = base64ToUtf8(b64);
            return parseImportedProjectJson(jsonStr);
          }
        }
      }
      if (type === 'IEND') break;
      offset += 12 + length;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * SVG 文字列に <metadata> としてプロジェクトデータを埋め込む
 */
export function embedProjectInSvgString(
  svgBody: string,
  project: FlowProject
): string {
  try {
    const b64 = utf8ToBase64(createExportJsonString(project));
    const metaTag = `<metadata id="${SVG_METADATA_ID}">${b64}</metadata>`;
    return svgBody.replace(/<\/svg>\s*$/i, `${metaTag}</svg>`);
  } catch {
    return svgBody;
  }
}

/**
 * SVG 文字列から埋め込まれた RouteWeaver プロジェクトを抽出する
 */
export function extractProjectFromSvgString(
  svgText: string
): FlowProject | null {
  try {
    const re = new RegExp(
      `<metadata[^>]*id=["']${SVG_METADATA_ID}["'][^>]*>([\\s\\S]*?)<\\/metadata>`,
      'i'
    );
    const m = svgText.match(re);
    if (!m || !m[1]) return null;
    const jsonStr = base64ToUtf8(m[1].trim());
    return parseImportedProjectJson(jsonStr);
  } catch {
    return null;
  }
}
