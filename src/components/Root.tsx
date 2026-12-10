import type { Signal } from "nsh";
import { Canvas, type TabId } from "../pages/Canvas";

export function Root(props: { tab: Signal<TabId> }) {
  return <Canvas tab={props.tab} />;
}