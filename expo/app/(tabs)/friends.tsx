import { cn } from "@/lib/utils";
import { usePapers } from "@/lib/date-palette";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { PersonLine } from "@/components/PersonLine";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  listFriends,
  listGroups,
  respondToFriendRequest,
  respondToGroupInvitation,
  searchPeople,
  sendFriendRequest,
  type ListFriendsOutput,
  type ListGroupsOutput,
} from "@/lib/api.gen";
import { setPendingFriendRequests } from "@/lib/badges";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { sampleFriends, sampleGroups, useSampleData } from "@/lib/sample-data";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

type Person = ListFriendsOutput["friends"][number];
type Group = ListGroupsOutput["groups"][number];
type Row =
  | { kind: "group"; key: string; group: Group; invited: boolean }
  | { kind: "heading"; key: string; title: string }
  | { kind: "note"; key: string; text: string }
  | { kind: "request"; key: string; id: string; person: Person }
  | { kind: "result"; key: string; person: Person }
  | { kind: "friend"; key: string; person: Person };

function GroupLine({ group, children }: { group: Group; children?: React.ReactNode }) {
  const t = useT();
  const papers = usePapers();
  return (
    <View className="py-stack">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={group.name}
        onPress={() => router.push(`/group/${group.id}`)}
        className="min-h-[52px] flex-row items-center gap-item active:opacity-60"
      >
        <View className={cn("h-[44px] w-[44px] items-center justify-center rounded-control", papers[1])}>
          <Text className="text-[22px] leading-[28px]">{group.emoji}</Text>
        </View>
        <View className="flex-1">
          <Text className="font-display text-[17px] leading-[22px]" numberOfLines={1}>
            {group.name}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {group.memberCount === 1 ? t("1 member") : t("{n} members", { n: group.memberCount })}
          </Text>
        </View>
      </Pressable>
      {children}
    </View>
  );
}

export default function FriendsScreen() {
  const t = useT();
  const padding = useTabScreenPadding();
  const toast = useToast();
  const [tab, setTab] = useState<"friends" | "groups">("friends");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[] | null>(null);
  const [asked, setAsked] = useState<string[]>([]);
  const sample = useSampleData();
  const { data, setData, failed, loading, reload } = useLoad(sample ? "friends-sample" : "friends", async () => {
    // Store screenshots: made-up friends in place of the signed-in account's.
    if (sample) return sampleFriends();
    const next = await listFriends();
    setPendingFriendRequests(next.requests.length);
    return next;
  });

  const groups = useLoad(sample ? "groups-sample" : "groups", async () => (sample ? sampleGroups() : listGroups()));

  const answerGroup = async (group: Group, accept: boolean) => {
    const before = groups.data;
    if (!before) return;
    groups.setData({
      groups: accept ? [...before.groups, group] : before.groups,
      invitations: before.invitations.filter((g) => g.id !== group.id),
    });
    try {
      await respondToGroupInvitation({ id: group.id, accept });
      toast.show({ message: accept ? t("You joined {name} 🎉", { name: group.name }) : t("Invitation declined") });
      void groups.reload();
    } catch {
      groups.setData(before);
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  // Search a moment after typing stops, so each keystroke is not a request.
  const term = query.trim();
  useEffect(() => {
    if (!term) {
      setResults(null);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await searchPeople({ query: term });
        if (current) setResults(found.people);
      } catch {
        if (current) setResults([]);
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term]);

  const respond = async (id: string, person: Person, accept: boolean) => {
    const before = data;
    if (!before) return;
    const requests = before.requests.filter((r) => r.id !== id);
    setData({ requests, friends: accept ? [...before.friends, person] : before.friends });
    setPendingFriendRequests(requests.length);
    try {
      await respondToFriendRequest({ id, accept });
      toast.show({ message: accept ? t("You and {name} are now friends 🤝", { name: person.name }) : t("Request declined") });
    } catch {
      setData(before);
      setPendingFriendRequests(before.requests.length);
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    }
  };

  const add = async (person: Person) => {
    setAsked((ids) => [...ids, person.userId]);
    try {
      await sendFriendRequest({ userId: person.userId });
      toast.show({ message: t("Friend request sent to {name} 💌", { name: person.name }) });
    } catch {
      setAsked((ids) => ids.filter((id) => id !== person.userId));
      toast.show({ message: t("The request wasn't sent. Try again. 😕") });
    }
  };

  const rows: Row[] = [];
  if (tab === "groups") {
    const mine = groups.data;
    if (mine && mine.invitations.length > 0) {
      rows.push({ kind: "heading", key: "h-invitations", title: t("Invitations") });
      for (const group of mine.invitations) rows.push({ kind: "group", key: `gi-${group.id}`, group, invited: true });
      rows.push({ kind: "heading", key: "h-groups", title: t("Your groups") });
    }
    if (mine && mine.groups.length === 0) {
      rows.push({ kind: "note", key: "n-groups", text: t("Groups keep the friends you plan with together. Make your first one below.") });
    }
    for (const group of mine?.groups ?? []) rows.push({ kind: "group", key: `g-${group.id}`, group, invited: false });
  } else if (term) {
    rows.push({ kind: "heading", key: "h-results", title: t("People") });
    if (results && results.length === 0) {
      rows.push({ kind: "note", key: "n-results", text: t("No one found for “{term}”. Try their exact username.", { term }) });
    }
    for (const person of results ?? []) rows.push({ kind: "result", key: `s-${person.userId}`, person });
  } else if (data) {
    if (data.requests.length > 0) {
      rows.push({ kind: "heading", key: "h-requests", title: t("Friend requests") });
      for (const r of data.requests) rows.push({ kind: "request", key: `r-${r.id}`, id: r.id, person: r.from });
      rows.push({ kind: "heading", key: "h-friends", title: t("Your friends") });
    }
    if (data.friends.length === 0) {
      rows.push({
        kind: "note",
        key: "n-friends",
        text: t("No friends yet. Search for a username above to send your first request."),
      });
    }
    for (const person of data.friends) rows.push({ kind: "friend", key: `f-${person.userId}`, person });
  }

  const header = (
    <View>
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
        {t("Friends")}
      </Text>
      <View className="mt-inset">
        <SegmentedControl
          options={[
            { value: "friends", label: t("Friends") },
            { value: "groups", label: t("Groups") },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "friends" ? (
        <Input
          className="mt-inset"
          value={query}
          onChangeText={setQuery}
          placeholder={t("Find people by username")}
          accessibilityLabel={t("Find people by username")}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      ) : (
        <Button className="mt-inset" variant="tinted" onPress={() => router.push("/group/new")}>
          {t("New group")}
        </Button>
      )}
      {tab === "groups" && groups.loading && !groups.data ? (
        <View className="mt-group">
          <RowsSkeleton />
        </View>
      ) : null}
      {tab === "groups" && groups.failed && !groups.data ? (
        <LoadFailed what={t("your groups")} onRetry={() => void groups.reload()} />
      ) : null}
      {tab === "friends" && !term && loading && !data ? (
        <View className="mt-group">
          <RowsSkeleton />
        </View>
      ) : null}
      {tab === "friends" && !term && failed && !data ? <LoadFailed what={t("your friends")} onRetry={() => void reload()} /> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={rows}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        contentContainerStyle={[readable, padding, { paddingHorizontal: 20 }]}
        renderItem={({ item }) => {
          if (item.kind === "heading") {
            return (
              <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
                {item.title}
              </Text>
            );
          }
          if (item.kind === "note") {
            return <Text className="mt-inset text-[17px] leading-[22px] text-muted-foreground">{item.text}</Text>;
          }
          if (item.kind === "group") {
            return (
              <GroupLine group={item.group}>
                {item.invited ? (
                  <View className="mt-stack flex-row gap-stack">
                    <Button className="flex-1" onPress={() => void answerGroup(item.group, true)}>
                      {t("Join")}
                    </Button>
                    <Button className="flex-1" variant="tinted" onPress={() => void answerGroup(item.group, false)}>
                      {t("Decline")}
                    </Button>
                  </View>
                ) : null}
              </GroupLine>
            );
          }
          if (item.kind === "request") {
            return (
              <View>
                <PersonLine person={item.person} />
                <View className="mb-stack flex-row gap-stack">
                  <Button className="flex-1" onPress={() => void respond(item.id, item.person, true)}>
                    {t("Accept")}
                  </Button>
                  <Button className="flex-1" variant="tinted" onPress={() => void respond(item.id, item.person, false)}>
                    {t("Decline")}
                  </Button>
                </View>
              </View>
            );
          }
          if (item.kind === "result") {
            const sent = asked.includes(item.person.userId);
            return (
              <PersonLine person={item.person}>
                <Button variant="tinted" disabled={sent} onPress={() => void add(item.person)}>
                  {sent ? t("Requested") : t("Add")}
                </Button>
              </PersonLine>
            );
          }
          return <PersonLine person={item.person} />;
        }}
      />
    </KeyboardAvoidingView>
  );
}
