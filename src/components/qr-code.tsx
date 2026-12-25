import { qrPath } from "@/lib/qr";

export function QrCode({ url, className }: { url: string; className?: string }) {
  const { size, d } = qrPath(url);
  return <svg role="img" aria-label={`QR code for ${url.replace(/^https?:\/\//, "")}`} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className}><path fill="#fff" d={`M0 0h${size}v${size}H0z`} /><path fill="#000" d={d} /></svg>;
}
