import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HeaderActions } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { deletePlanPhoto } from "@/lib/api.gen";
import { confirm } from "@/lib/confirm";

export default function PhotoScreen() {
  const insets = useSafeAreaInsets();
  // iPhone draws the screen under its see-through top bar, so a tall photo would start behind Back.
  const header = useHeaderHeight();
  const toast = useToast();
  const params = useLocalSearchParams<{ id: string; url: string; authorId: string; name: string; mine?: string }>();
  const mine = params.mine === "1";

  const remove = async () => {
    if (!(await confirm("Delete this photo?", "It's removed from the plan for everyone.", "Delete"))) return;
    try {
      await deletePlanPhoto({ id: params.id });
      toast.show({ message: "Photo deleted" });
      router.back();
    } catch {
      toast.show({ message: "The photo wasn't deleted. Try again." });
    }
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: Platform.OS === "ios" ? header : 0, paddingBottom: insets.bottom }}>
      <HeaderActions
        actions={[
          mine
            ? { icon: "trash", label: "Delete", onPress: () => void remove() }
            : {
                icon: "flag",
                label: "Report",
                onPress: () =>
                  router.push({
                    pathname: "/report",
                    params: { type: "event_photo", id: params.id, authorId: params.authorId, name: params.name },
                  }),
              },
        ]}
      />
      <Image
        source={{ uri: params.url }}
        contentFit="contain"
        transition={200}
        accessibilityLabel={`Photo shared by ${params.name}`}
        style={{ flex: 1 }}
      />
      <Text className="py-item text-center text-[13px] leading-[18px] text-muted-foreground">
        Shared by {mine ? "you" : params.name}
      </Text>
    </View>
  );
}
