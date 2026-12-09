import { Image } from "nsh";
import { kubai, type KubaiName } from "./kubai";

/** A Kubai icon as an SVG `data:` URL. The markup carries its colors, so the
 * image shows without a request and reads on the background it was made for. */
export function kubaiSvg(name: KubaiName): string {
  return `data:image/svg+xml,${encodeURIComponent(kubai[name])}`;
}

/** A Kubai icon on the 24 grid plus its shadow margin, at `size` points. */
export function KubaiIcon(props: { name: KubaiName; size?: number }) {
  const size = props.size ?? 20;
  return (
    <Image
      src={kubaiSvg(props.name)}
      class="object-contain"
      style={{ width: size, height: size }}
    />
  );
}
