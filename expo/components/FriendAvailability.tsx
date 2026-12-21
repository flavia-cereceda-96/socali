import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { friendDot, MAX_COMPARED } from "@/lib/availability";
import { tick } from "@/lib/haptics";
import { useT } from "@/lib/i18n";
import { searchInvitees } from "@/lib/invite-search";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Friend = { userId: string; name: string; username: string; avatarUrl: string | null };

const FOUND = 4;

/**
 * Search for friends to see when they are busy. Each friend chosen sits above the field with the dot colour that
 * marks their busy days in the month; a tap removes them.
 */
export function FriendAvailability({
  friends,
  chosen,
  onChange,
}: {
  friends: Friend[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useT();
  const colors = useThemeColors();
  const toast = useToast();
  const [query, setQuery] = useState("");

  const typed = query.trim().length > 0;
  const found = useMemo(
    () =>
      typed
        ? searchInvitees(query, friends, [])
            .friends.filter((friend) => !chosen.includes(friend.userId))
            .slice(0, FOUND)
        : [],
    [query, typed, friends, chosen],
  );
  const chosenFriends = chosen
    .map((id) => friends.find((friend) => friend.userId === id))
    .filter((friend): friend is Friend => friend !== undefined);

  const add = (friend: Friend) => {
    tick();
    if (chosen.length >= MAX_COMPARED) {
      toast.show({ message: t("You can compare up to {n} friends at once. 👀", { n: MAX_COMPARED }) });
      return;
    }
    onChange([...chosen, friend.userId]);
    setQuery("");
  };

  return (
    <View className="mb-inset">
      {chosenFriends.length > 0 ? (
        <View className="mb-stack flex-row flex-wrap gap-stack">
          {chosenFriends.map((friend, place) => (
            <Pressable
              key={friend.userId}
              accessibilityRole="button"
              accessibilityLabel={t("Remove {name}", { name: friend.name })}
              onPress={() => {
                tick();
                onChange(chosen.filter((id) => id !== friend.userId));
              }}
              className="min-h-[44px] flex-row items-center gap-stack rounded-full bg-secondary px-inset active:opacity-60"
            >
              <View className={cn("h-[10px] w-[10px] rounded-full", friendDot(place))} />
              <Text className="font-strong text-[15px] leading-[20px]">{friend.name.split(" ")[0]}</Text>
              <SymbolView {...symbolProps("xmark")} size={12} tintColor={colors.mutedForeground} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View className="min-h-[44px] flex-row items-center gap-stack rounded-control bg-input px-inset">
        <SymbolView {...symbolProps("magnifyingglass")} size={18} tintColor={colors.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel={t("Check a friend's availability")}
          placeholder={t("Check a friend's availability")}
          placeholderTextColor={colors.mutedForeground}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="min-h-[44px] flex-1 py-3 text-base text-foreground"
        />
        {typed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("Clear search")}
            onPress={() => setQuery("")}
            hitSlop={8}
            className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
          >
            <SymbolView {...symbolProps("xmark.circle")} size={18} tintColor={colors.mutedForeground} />
          </Pressable>
        ) : null}
      </View>

      {typed ? (
        <View className="mt-stack">
          {found.map((friend) => (
            <Pressable
              key={friend.userId}
              accessibilityRole="button"
              accessibilityLabel={friend.name}
              onPress={() => add(friend)}
              className="min-h-[56px] flex-row items-center gap-item active:opacity-60"
            >
              <Avatar person={friend} size={40} />
              <View className="flex-1">
                <Text className="font-strong text-[17px] leading-[22px]" numberOfLines={1}>
                  {friend.name}
                </Text>
                {friend.username ? (
                  <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
                    @{friend.username}
                  </Text>
                ) : null}
              </View>
              <SymbolView {...symbolProps("plus.circle")} size={24} tintColor={colors.mutedForeground} />
            </Pressable>
          ))}
          {found.length === 0 ? (
            <Text className="py-item text-[15px] leading-[20px] text-muted-foreground">
              {t("No friends match “{query}”.", { query: query.trim() })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
