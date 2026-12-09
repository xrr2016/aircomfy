import { List, Text, View } from "nsh";
import { Badge, Button, Card, Empty, Spinner } from "../ui";
import { models, scanModels, scanning, scanError } from "../comfy";
import type { ModelGroup } from "../comfy";

export function Models() {
  return (
    <View class="flex-1 gap-4">
      <View class="flex-row items-center gap-3">
        <Button icon="sync" variant="secondary" onPress={() => void scanModels()} disabled={scanning()}>
          Rescan
        </Button>
        <Text class="flex-1 text-right text-xs text-muted-foreground">
          {models().reduce((n, g) => n + g.files.length, 0)} files
        </Text>
      </View>
      {scanError() ? (
        <Card class="border-destructive/40">
          <Text class="text-sm text-destructive">{scanError()}</Text>
        </Card>
      ) : null}
      {scanning() && <Spinner label="Scanning models…" />}
      {!scanning() && models().length === 0 && !scanError() && (
        <Empty icon="folder-open" title="No scan yet" hint="Press Rescan to list the models folder" />
      )}
      <List
        class="flex-1"
        each={models()}
        keyExtractor={(g) => g.name}
        contentClass="gap-3"
        children={(g) => <ModelGroupRow group={g()} />}
      />
    </View>
  );
}

function ModelGroupRow(props: { group: ModelGroup }) {
  const g = props.group;
  return (
    <Card>
      <View class="mb-2 flex-row items-center justify-between">
        <Text class="text-sm font-semibold text-foreground">{g.name}</Text>
        <Badge>{String(g.files.length)}</Badge>
      </View>
      {g.files.slice(0, 8).map((f) => (
        <Text class="text-xs text-muted-foreground">{f}</Text>
      ))}
      {g.files.length > 8 && (
        <Text class="text-xs text-muted-foreground/60">{`…and ${g.files.length - 8} more`}</Text>
      )}
    </Card>
  );
}
