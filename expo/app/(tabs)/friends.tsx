import { useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { Avatar } from "@/components/Avatar";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  listFriends,
  respondToFriendRequest,
  searchPeople,
  sendFriendRequest,
  type ListFriendsOutput,
} from "@/lib/api.gen";
import { setPendingFriendRequests } from "@/lib/badges";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useLoad } from "@/lib/useLoad";

type Person = ListFriendsOutput["friends"][number];
type Row =
  | { kind: "heading"; key: string; title: string }
  | { kind: "note"; key: string; text: string }
  | { kind: "request"; key: string; id: string; person: Person }
  | { kind: "result"; key: string; person: Person }
  | { kind: "friend"; key: string; person: Person };

function PersonLine({ person, children }: { person: Person; children?: React.ReactNode }) {
  return (
    <View className="min-h-[60px] flex-row items-center gap-item py-stack">
      <Avatar person={person} />
      <View className="flex-1">
        <Text className="font-display text-[17px] leading-[22px]" numberOfLines={1}>
          {person.name}
        </Text>
        {person.username && person.name !== `@${person.username}` ? (
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            @{person.username}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export default function FriendsScreen() {
  const padding = useTabScreenPadding();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[] | null>(null);
  const [asked, setAsked] = useState<string[]>([]);
  const { data, setData, failed, loading, reload } = useLoad("friends", async () => {
    const next = await listFriends();
    setPendingFriendRequests(next.requests.length);
    return next;
  });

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
      toast.show({ message: accept ? `You and ${person.name} are now friends` : "Request declined" });
    } catch {
      setData(before);
      setPendingFriendRequests(before.requests.length);
      toast.show({ message: "That didn't go through. Try again." });
    }
  };

  const add = async (person: Person) => {
    setAsked((ids) => [...ids, person.userId]);
    try {
      await sendFriendRequest({ userId: person.userId });
      toast.show({ message: `Friend request sent to ${person.name}` });
    } catch {
      setAsked((ids) => ids.filter((id) => id !== person.userId));
      toast.show({ message: "The request wasn't sent. Try again." });
    }
  };

  const rows: Row[] = [];
  if (term) {
    rows.push({ kind: "heading", key: "h-results", title: "People" });
    if (results && results.length === 0) {
      rows.push({ kind: "note", key: "n-results", text: `No one found for "${term}". Try their exact username.` });
    }
    for (const person of results ?? []) rows.push({ kind: "result", key: `s-${person.userId}`, person });
  } else if (data) {
    if (data.requests.length > 0) {
      rows.push({ kind: "heading", key: "h-requests", title: "Friend requests" });
      for (const r of data.requests) rows.push({ kind: "request", key: `r-${r.id}`, id: r.id, person: r.from });
      rows.push({ kind: "heading", key: "h-friends", title: "Your friends" });
    }
    if (data.friends.length === 0) {
      rows.push({
        kind: "note",
        key: "n-friends",
        text: "No friends yet. Search for a username above to send your first request.",
      });
    }
    for (const person of data.friends) rows.push({ kind: "friend", key: `f-${person.userId}`, person });
  }

  const header = (
    <View>
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
        Friends
      </Text>
      <Input
        className="mt-inset"
        value={query}
        onChangeText={setQuery}
        placeholder="Find people by username"
        accessibilityLabel="Find people by username"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
      {!term && loading && !data ? (
        <View className="mt-group">
          <RowsSkeleton />
        </View>
      ) : null}
      {!term && failed && !data ? <LoadFailed what="your friends" onRetry={() => void reload()} /> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <FlatList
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
          if (item.kind === "request") {
            return (
              <View>
                <PersonLine person={item.person} />
                <View className="mb-stack flex-row gap-stack">
                  <Button className="flex-1" onPress={() => void respond(item.id, item.person, true)}>
                    Accept
                  </Button>
                  <Button className="flex-1" variant="tinted" onPress={() => void respond(item.id, item.person, false)}>
                    Decline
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
                  {sent ? "Requested" : "Add"}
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
