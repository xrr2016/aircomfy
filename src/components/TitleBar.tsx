import { Text, View } from "nsh";

const TITLE_BAR_HEIGHT = 40;

/** The app mark: a dark tile with the yellow "A" of the icon. */
function AppMark() {
  return (
    <View
      class="items-center justify-center rounded"
      style={{ width: 18, height: 18, backgroundColor: "#0B0B0C" }}
    >
      <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFD43B" }}>A</Text>
    </View>
  );
}

/** The app's own title bar: the window frame is hidden, this row drags it. */
export function TitleBar() {
  return (
    <View
      class="flex-row items-center gap-2 border-b border-border bg-card px-3 select-none"
      style={{ height: TITLE_BAR_HEIGHT }}
      desktop={{ windowDrag: true }}
      role="header"
      accessibilityLabel="AirComfy"
    >
      <AppMark />
      <Text class="text-sm font-medium text-foreground">AirComfy</Text>
    </View>
  );
}
