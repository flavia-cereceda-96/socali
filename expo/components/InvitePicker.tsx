import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { tick } from "@/lib/haptics";
import { searchInvitees } from "@/lib/invite-search";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { useT } from "@/lib/i18n";

type Friend = { userId: string; name: string; username: string; avatarUrl: string | null };
type Group = { id: string; name: string; memberCount: number };

// A short list under the field: a few suggestions before typing, a few more once the search narrows them.
const SUGGESTED_FRIENDS = 4;
const SUGGESTED_GROUPS = 2;
const FOUND = 6;

/**
 * Who to invite, search first: type a friend's or a group's name and tap a result. The people chosen sit above the
 * field, each removed with a tap; picking a group adds every friend in it.
 */
export function InvitePicker({
  friends,
  groups,
  chosen,
  onChange,
  groupMemberIds,
}: {
  friends: Friend[];
  groups: Group[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  /** The user ids in a group; only those who are friends get added. */
  groupMemberIds: (groupId: string) => Promise<string[]>;
}) {
  const t = useT();
  const colors = useThemeColors();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<string | null>(null);

  const typed = query.trim().length > 0;
  const found = useMemo(() => {
    const all = searchInvitees(query, friends, groups);
    if (typed) return { friends: all.friends.slice(0, FOUND), groups: all.groups.slice(0, FOUND) };
    // Before typing, suggest people not invited yet.
    return {
      friends: all.friends.filter((friend) => !chosen.includes(friend.userId)).slice(0, SUGGESTED_FRIENDS),
      groups: all.groups.slice(0, SUGGESTED_GROUPS),
    };
  }, [query, typed, friends, groups, chosen]);
  const chosenFriends = chosen
    .map((id) => friends.find((friend) => friend.userId === id))
    .filter((friend): friend is Friend => friend !== undefined);

  const toggle = (friend: Friend) => {
    tick();
    onChange(
      chosen.includes(friend.userId) ? chosen.filter((id) => id !== friend.userId) : [...chosen, friend.userId],
    );
    setQuery("");
  };

  const addGroup = async (group: Group) => {
    if (adding) return;
    tick();
    setAdding(group.id);
    try {
      const members = await groupMemberIds(group.id);
      // Only friends can be invited to a plan.
      const fresh = friends
        .filter((friend) => members.includes(friend.userId) && !chosen.includes(friend.userId))
        .map((friend) => friend.userId);
      if (fresh.length > 0) onChange([...chosen, ...fresh]);
      toast.show({
        message:
          fresh.length > 0
            ? t("Added {n} from {name} 🙌", { n: fresh.length, name: group.name })
            : t("Everyone you can invite from {name} is already added", { name: group.name }),
      });
      setQuery("");
    } catch {
      toast.show({ message: t("{name} couldn't be loaded. Try again. 😕", { name: group.name }) });
    } finally {
      setAdding(null);
    }
  };

  const nothing = found.friends.length === 0 && found.groups.length === 0;

  return (
    <View>
      {chosenFriends.length > 0 ? (
        <View className="mb-stack flex-row flex-wrap gap-stack">
          {chosenFriends.map((friend) => (
            <Pressable
              key={friend.userId}
              accessibilityRole="button"
              accessibilityLabel={t("Remove {name}", { name: friend.name })}
              onPress={() => toggle(friend)}
              className="min-h-[44px] flex-row items-center gap-stack rounded-full bg-primary pl-inline pr-item active:opacity-80"
            >
              <Avatar person={friend} size={36} />
              <Text className="font-strong text-[15px] leading-[20px] text-primary-foreground" numberOfLines={1}>
                {friend.name.split(" ")[0]}
              </Text>
              <SymbolView {...symbolProps("xmark")} size={14} tintColor={colors.primaryForeground} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <View className="min-h-[44px] flex-row items-center gap-stack rounded-control bg-input px-inset">
        <SymbolView {...symbolProps("magnifyingglass")} size={18} tintColor={colors.mutedForeground} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          accessibilityLabel={t("Search friends and groups")}
          placeholder={t("Search friends and groups")}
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

      <View className="mt-stack">
        {found.friends.map((friend) => {
          const on = chosen.includes(friend.userId);
          return (
            <Pressable
              key={friend.userId}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={friend.name}
              onPress={() => toggle(friend)}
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
              <SymbolView
                {...symbolProps(on ? "checkmark.circle.fill" : "plus.circle")}
                size={24}
                tintColor={on ? colors.primary : colors.mutedForeground}
              />
            </Pressable>
          );
        })}
        {found.groups.map((group) => (
          <Pressable
            key={group.id}
            accessibilityRole="button"
            accessibilityLabel={t("Add everyone in {name}", { name: group.name })}
            disabled={adding !== null}
            onPress={() => void addGroup(group)}
            className="min-h-[56px] flex-row items-center gap-item active:opacity-60"
          >
            <View className="h-[40px] w-[40px] items-center justify-center rounded-full bg-secondary">
              <SymbolView {...symbolProps("person.3")} size={20} tintColor={colors.foreground} />
            </View>
            <View className="flex-1">
              <Text className="font-strong text-[17px] leading-[22px]" numberOfLines={1}>
                {group.name}
              </Text>
              <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
                {adding === group.id
                  ? t("Adding…")
                  : group.memberCount === 1 ? t("Group · 1 member") : t("Group · {n} members", { n: group.memberCount })}
              </Text>
            </View>
            <SymbolView {...symbolProps("plus.circle")} size={24} tintColor={colors.mutedForeground} />
          </Pressable>
        ))}
        {nothing ? (
          <Text className="py-item text-[15px] leading-[20px] text-muted-foreground">
            {typed ? t("No friends or groups match “{query}”.", { query: query.trim() }) : t("Everyone is invited.")}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
