// The save rides in a compressed iTXt chunk of the exported PNG: the pixels stay intact, and any PNG reader skips it.
// A site that re-encodes the image (Twitter, WhatsApp photos) drops it.

// Keyword, null, compressed, deflate, empty language tag and translated keyword, then the text.
const PREFIX = new TextEncoder().encode('island-studio\0\x01\x00\0\0')
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// The PNG zlib stream is the 'deflate' format of CompressionStream.
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer())
}

function isPng(bytes: Uint8Array): boolean {
  return SIGNATURE.every((b, i) => bytes[i] === b)
}

export async function embedSave(png: Blob, text: string): Promise<Blob> {
  const bytes = new Uint8Array(await png.arrayBuffer())
  if (!isPng(bytes)) throw new Error('Not a PNG')
  const body = await pipe(new TextEncoder().encode(text), new CompressionStream('deflate'))
  const chunk = new Uint8Array(12 + PREFIX.length + body.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, PREFIX.length + body.length)
  chunk.set(new TextEncoder().encode('iTXt'), 4)
  chunk.set(PREFIX, 8)
  chunk.set(body, 8 + PREFIX.length)
  view.setUint32(chunk.length - 4, crc32(chunk.subarray(4, chunk.length - 4)))
  // Right after IHDR, the first chunk: signature 8 bytes, IHDR 25.
  const end = 8 + 25
  return new Blob([bytes.subarray(0, end) as BlobPart, chunk as BlobPart, bytes.subarray(end) as BlobPart], { type: 'image/png' })
}

export async function readSave(file: Blob): Promise<string | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!isPng(bytes)) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let at = 8; at + 12 <= bytes.length; ) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8))
    const data = bytes.subarray(at + 8, at + 8 + length)
    if (type === 'IEND') return undefined
    if (type === 'iTXt' && PREFIX.every((b, i) => data[i] === b)) {
      return new TextDecoder().decode(await pipe(data.subarray(PREFIX.length), new DecompressionStream('deflate')))
    }
    at += 12 + length
  }
  return undefined
}
