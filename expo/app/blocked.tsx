import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { listBlocks, unblockPerson, type ListBlocksOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";

type Block = ListBlocksOutput["blocks"][number];

export default function BlockedScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data, setData, failed, loading, reload } = useLoad("blocks", listBlocks);

  const unblock = async (block: Block) => {
    const before = data;
    if (!before) return;
    setData({ blocks: before.blocks.filter((b) => b.id !== block.id) });
    try {
      await unblockPerson({ id: block.id });
      toast.show({ message: "Unblocked" });
    } catch {
      setData(before);
      toast.show({ message: "That didn't go through. Try again." });
    }
  };

  return (
    <FlatList
      contentInsetAdjustmentBehavior="automatic"
      className="flex-1 bg-background"
      data={data?.blocks ?? []}
      keyExtractor={(block) => block.id}
      contentContainerStyle={[
        readable,
        { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
      ]}
      ListHeaderComponent={
        <View>
          <Text className="text-[17px] leading-[22px] text-muted-foreground">
            People you block can't see your profile, and their profile and everything they post is hidden from you.
          </Text>
          {loading && !data ? (
            <View className="mt-group">
              <RowsSkeleton rows={2} />
            </View>
          ) : null}
          {failed && !data ? <LoadFailed what="your blocked people" onRetry={() => void reload()} /> : null}
        </View>
      }
      ListEmptyComponent={
        data ? <Text className="mt-group text-[17px] leading-[22px]">You haven't blocked anyone.</Text> : undefined
      }
      renderItem={({ item, index }) => (
        <View className="min-h-[60px] flex-row items-center gap-item py-stack">
          <View className="flex-1">
            <Text className="font-display text-[17px] leading-[22px]">Blocked person {index + 1}</Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">
              Blocked on {new Date(item.blockedAt).toLocaleDateString()}
            </Text>
          </View>
          <Button variant="tinted" onPress={() => void unblock(item)}>
            Unblock
          </Button>
        </View>
      )}
    />
  );
}
