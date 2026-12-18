import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { cn } from "@/lib/utils";

type Friend = { userId: string; name: string };

/** Friends as chips to tick: the chosen ones turn purple. */
export function FriendChips({
  friends,
  chosen,
  onChange,
}: {
  friends: Friend[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-stack">
      {friends.map((friend) => {
        const on = chosen.includes(friend.userId);
        return (
          <Pressable
            key={friend.userId}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={friend.name}
            onPress={() => {
              tick();
              onChange(on ? chosen.filter((id) => id !== friend.userId) : [...chosen, friend.userId]);
            }}
            className={cn(
              "min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-inset",
              on ? "bg-primary" : "bg-secondary active:bg-muted",
            )}
          >
            <Text
              className={cn("font-strong text-[17px] leading-[22px]", on && "text-primary-foreground")}
              numberOfLines={1}
            >
              {friend.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
