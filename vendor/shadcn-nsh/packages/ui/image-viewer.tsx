// An image viewer: one image full screen over the media ground, fitted, pinched, panned and
// swiped away.

import type { TextStyle, ViewStyle, WheelEvent } from "nsh";
import {
  createAnimatedValue,
  effect,
  Image,
  safeArea,
  signal,
  split,
  Text,
  untracked,
  View,
} from "nsh";
import { t } from "nsh/i18n";

import { alpha, animate, font, MEDIA_GROUND, MEDIA_INK, motion } from "../theme";
import { IconButton } from "./button";
import { Dialog, DialogContent, dialogPage, type DialogContentProps } from "./dialog";
import { Icon, X } from "./lib/icons";
import { joinClass, lookClasses } from "./lib/look";
import { createMeasure } from "./lib/measure";
import { backdrop } from "./lib/popup";
import { partTestID } from "./lib/utils";

/** The image a viewer shows: what `TextView`'s `onImagePress` reports. */
export type ImageViewerImage = {
  /** The image's address. */
  src: string;
  /** What the image shows: it names the image for screen readers and is the caption. */
  alt?: string;
};

/**
 * An image viewer's props: `image` and `onClose`; apart from those, every prop of
 * `DialogContent` but its card's (`width`, `scroll`) passes through.
 */
export type ImageViewerProps = Omit<DialogContentProps, "children" | "scroll" | "width"> & {
  /** The image to show; the viewer is open while it is set. The image is the switch: there is no
   * `open`, because a viewer with no image has nothing to show. */
  image: ImageViewerImage | null;
  /**
   * Called when the viewer asks to close: the close button, Escape, the back button, a press on
   * the ground, a swipe down. Set `image` to `null` there.
   */
  onClose: () => void;
  /** Classes of the ground the image sits on, over its `media` fill. */
  groundClass?: string;
  /** Classes of the caption's strip, over its scrim. */
  captionClass?: string;
  /** Classes of the close button's chip, over its wash. */
  closeClass?: string;
};

/**
 * A full-screen viewer for one image, open while `image` is set (an `onImagePress` of `TextView`
 * reports one): the image fitted over the media ground, fading and growing in. Pinch (two
 * fingers, a touchpad, or Ctrl / Cmd + wheel) zooms up to 4×, a double tap or click toggles 2.5×
 * at the point, a drag pans the zoomed image, and at 1× a drag down closes it. The `alt` text is
 * the caption.
 *
 * The gestures run natively (`pinch` and `pan` drive animated values on the UI thread); JS only
 * settles the result into bounds when one ends. The image stays while the dialog fades out.
 */
export function ImageViewer(props: ImageViewerProps) {
  const [, rest] = split(props, [
    "image",
    "onClose",
    "style",
    "class",
    "animation",
    "groundClass",
    "captionClass",
    "closeClass",
  ]);
  const look = imageViewerLook;
  const shown = signal<ImageViewerImage | null>(null);
  const natural = signal<{ width: number; height: number } | null>(null);
  const viewportSize = createMeasure();
  const viewport = () => ({
    width: viewportSize.width() ?? 0,
    height: viewportSize.height() ?? 0,
  });
  const scale = createAnimatedValue(1);
  const x = createAnimatedValue(0);
  const y = createAnimatedValue(0);
  const enter = createAnimatedValue(0);
  // Where the animated values settle, the gestures' starting points. Signals, so a handler can
  // write them after render.
  const atScale = signal(1);
  const atX = signal(0);
  const atY = signal(0);
  const lastTap = signal(0);
  const tapX = signal(0);
  const tapY = signal(0);
  const tapAt = signal(0);
  const src = signal("");

  effect(() => {
    const image = props.image;
    if (!image) return;
    if (image.src !== untracked(src)) natural.set(null);
    src.set(image.src);
    shown.set(image);
    atScale.set(1);
    atX.set(0);
    atY.set(0);
    scale.set(1);
    x.set(0);
    y.set(0);
    enter.set(0);
    void animate(enter, 1, motion.slow);
  });

  /** The image's box at 1×: its aspect ratio fitted into the viewport. */
  const box = () => {
    const v = viewport();
    const n = natural();
    if (!n || !n.width || !n.height || !v.width) return v;
    const k = Math.min(v.width / n.width, v.height / n.height);
    return { width: n.width * k, height: n.height * k };
  };

  /** Springs to `next`, within the zoom limits and the image's edges. */
  const settle = (next: { scale: number; x: number; y: number }) => {
    const s = Math.max(1, Math.min(MAX_ZOOM, next.scale));
    const b = box();
    const v = viewport();
    const nextX = clamp(next.x, Math.max(0, (b.width * s - v.width) / 2));
    const nextY = clamp(next.y, Math.max(0, (b.height * s - v.height) / 2));
    atScale.set(s);
    atX.set(nextX);
    atY.set(nextY);
    void animate(scale, s, motion.slow);
    void animate(x, nextX, motion.slow);
    void animate(y, nextY, motion.slow);
  };

  /** A press on the image: the second of two zooms in at the point, or back out. */
  const pressImage = (e: { clickCount?: number }) => {
    const now = tapAt();
    const previous = lastTap();
    const doubled = (e.clickCount ?? 0) >= 2 || (previous > 0 && now - previous <= DOUBLE_TAP_MS);
    if (!doubled) {
      if (now > 0) lastTap.set(now);
      return;
    }
    lastTap.set(0);
    if (atScale() > 1.01) return settle({ scale: 1, x: 0, y: 0 });
    // The tapped point (from the box's middle, unzoomed) stays under the finger.
    const b = box();
    const dx = tapX() - b.width / 2;
    const dy = tapY() - b.height / 2;
    settle({
      scale: DOUBLE_TAP_ZOOM,
      x: atX() + (atScale() - DOUBLE_TAP_ZOOM) * dx,
      y: atY() + (atScale() - DOUBLE_TAP_ZOOM) * dy,
    });
  };

  // Windows and most browsers report a touchpad pinch as Control + wheel, and Ctrl / Cmd + a mouse
  // wheel zooms as well; the point under the pointer stays under it.
  const wheelZoom = (e: WheelEvent) => {
    if (!e.modifiers.control && !e.modifiers.platform) return;
    const step = e.deltaMode === "lines" ? WHEEL_LINE_ZOOM : WHEEL_POINT_ZOOM;
    const next = Math.max(1, Math.min(MAX_ZOOM, atScale() * Math.exp(-e.delta.y * step)));
    const v = viewport();
    const dx = e.position.x - v.width / 2;
    const dy = e.position.y - v.height / 2;
    const k = next / atScale();
    settle({ scale: next, x: dx - (dx - atX()) * k, y: dy - (dy - atY()) * k });
  };

  return (
    <Dialog open={!!props.image} onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent
        {...rest}
        animation={props.animation ?? "fade"}
        scroll={false}
        class={joinClass(look.page().class, props.class)}
        style={[look.page().rest, props.style ?? null]}
      >
        <View
          testID={partTestID(props.testID, "ground")}
          focusable={false}
          onPress={props.onClose}
          onLayout={({ bounds }) =>
            viewportSize.set({ width: bounds.size.width, height: bounds.size.height })
          }
          pinch={{ scale }}
          onWheel={wheelZoom}
          pan={{ x, y }}
          onPinchEnd={async () => settle({ scale: await scale.getValue(), x: atX(), y: atY() })}
          onPanEnd={(e) => {
            const dy = (e.value?.y ?? atY()) - atY();
            if (atScale() <= 1.01 && (dy > SWIPE_CLOSE || e.velocity.y > 1200))
              return props.onClose();
            settle({ scale: atScale(), x: e.value?.x ?? atX(), y: e.value?.y ?? atY() });
          }}
          class={joinClass(look.ground().class, props.groundClass)}
          style={look.ground().rest}
        >
          <View
            accessibilityLabel={shown()?.alt || t("ui.imageViewer.label")}
            role="image"
            onTouchStart={(e) => {
              tapX.set(e.locationX);
              tapY.set(e.locationY);
              tapAt.set(e.timestamp);
            }}
            onPress={pressImage}
            style={{
              width: box().width,
              height: box().height,
              opacity: enter,
              translate: [x, y],
              scale: scale.mul(enter.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] })),
            }}
          >
            <Image
              src={shown()?.src ?? ""}
              onLoad={({ size }) => natural.set({ width: size.width, height: size.height })}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </View>
          <If when={shown()?.alt}>
            <View
              class={joinClass(look.caption().class, props.captionClass)}
              style={look.caption().rest}
            >
              <Text class={look.captionText().class} style={look.captionText().rest}>
                {shown()?.alt}
              </Text>
            </View>
          </If>
          <View style={look.closeCorner()}>
            <IconButton
              accessibilityLabel={t("ui.close")}
              size="sm"
              onPress={props.onClose}
              class={joinClass(
                joinClass(look.close().class, lookClasses(look.closeHover(), "hover").class),
                props.closeClass,
              )}
              style={look.close().rest}
            >
              <Icon icon={X} size={16} tint={MEDIA_INK} />
            </IconButton>
          </View>
        </View>
      </DialogContent>
    </Dialog>
  );
}

// Private helpers & looks

/** An image viewer's parts as the classes they wear and the style that is left: spread each one. */
interface ImageViewerLook {
  /** The dialog itself: a page with no ground of its own (the ground is `ground()`). */
  page(): { class: string; rest: ViewStyle | undefined };
  /** The ground the image sits on: the fixed `MEDIA_GROUND`, filling the window. */
  ground(): { class: string; rest: ViewStyle | undefined };
  /** The caption's strip along the bottom, under the safe area, over a scrim of its own. */
  caption(): { class: string; rest: ViewStyle | undefined };
  /** The caption's type: the fixed `MEDIA_INK`, centered, in the theme's `body` role. */
  captionText(): { class: string; rest: TextStyle | undefined };
  /** The close button's place: the top end, under the safe area. */
  closeCorner(): ViewStyle;
  /** The close button's chip: a soft `MEDIA_INK` wash. */
  close(): { class: string; rest: ViewStyle | undefined };
  /** The close button's chip under the pointer. */
  closeHover(): ViewStyle;
}

/**
 * An image viewer's look: the dialog as a page on the fixed `MEDIA_GROUND`, which is dark in
 * either appearance, with the ink `MEDIA_INK` on it; the caption and the close chip carry a wash of
 * that ink so they read over any photograph. The ground's fill, the caption's scrim and ink and
 * the chip's wash are classes (so an app's `class` per part restyles them); the placement, the
 * type's size and the wash under the pointer stay in the style.
 */
const imageViewerLook: ImageViewerLook = {
  page: () => {
    const page = dialogPage("transparent");
    return { class: page.class, rest: page.style };
  },
  ground: () =>
    lookClasses({
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: MEDIA_GROUND,
    }),
  caption: () =>
    lookClasses({
      pointerEvents: "none",
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 24,
      paddingTop: 32,
      paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)",
      ...backdrop(),
    }),
  captionText: () =>
    lookClasses({
      fontSize: font.size("body"),
      lineHeight: font.lineHeight("body"),
      textAlign: "center",
      color: MEDIA_INK,
    }),
  closeCorner: () => ({
    position: "absolute",
    top: safeArea().top + 12,
    end: safeArea().right + 12,
  }),
  close: () => lookClasses({ borderRadius: 999, backgroundColor: alpha(MEDIA_INK, 0.16) }),
  closeHover: () => ({ backgroundColor: alpha(MEDIA_INK, 0.28) }),
};

/** The deepest zoom, and where a double tap zooms in to. */
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
/** Zoom per point of a touchpad's Control + wheel, and per line of a mouse wheel's notch. */
const WHEEL_POINT_ZOOM = 0.01;
const WHEEL_LINE_ZOOM = 0.05;
/** Two taps this close in time (ms) are a double tap. */
const DOUBLE_TAP_MS = 300;
/** A drag this far down (points) at 1× closes the viewer. */
const SWIPE_CLOSE = 120;

const clamp = (value: number, bound: number) => Math.max(-bound, Math.min(bound, value));
