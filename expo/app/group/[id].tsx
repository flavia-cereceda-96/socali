import { cn } from "@/lib/utils";
import { usePapers } from "@/lib/date-palette";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { FriendChips } from "@/components/FriendChips";
import { HeaderActions } from "@/components/native";
import { PersonLine } from "@/components/PersonLine";
import { LoadFailed, RowsSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  deleteGroup,
  getGroup,
  getMe,
  inviteToGroup,
  listFriends,
  removeFromGroup,
  respondToGroupInvitation,
  updateGroup,
  type GetGroupOutput,
} from "@/lib/api.gen";
import { confirm } from "@/lib/confirm";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { sampleFriends, sampleGroup, sampleProfile, useSampleData } from "@/lib/sample-data";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

type Member = GetGroupOutput["members"][number];
type Row = { key: string; member: Member } | { key: string; invitedPerson: GetGroupOutput["invited"][number] };

export default function GroupScreen() {
  const t = useT();
  const papers = usePapers();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [mode, setMode] = useState<"view" | "edit" | "invite">("view");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const sample = useSampleData();
  const { data, failed, loading, reload } = useLoad(`group-${id}${sample ? "-sample" : ""}`, async () => {
    if (sample) return { ...sampleGroup(id), myId: sampleProfile().me.userId, friends: sampleFriends().friends };
    const [group, me, friends] = await Promise.all([getGroup({ id }), getMe(), listFriends()]);
    return { ...group, myId: me.me.userId, friends: friends.friends };
  });

  const run = async (work: () => Promise<unknown>, done: string, leave = false) => {
    setBusy(true);
    try {
      await work();
      toast.show({ message: done });
      if (leave) router.back();
      else {
        setMode("view");
        await reload();
      }
    } catch {
      toast.show({ message: t("That didn't go through. Try again. 😕") });
    } finally {
      setBusy(false);
    }
  };

  const group = data?.group;
  const inGroup = new Set([...(data?.members.map((m) => m.person.userId) ?? []), ...(data?.invited.map((p) => p.userId) ?? [])]);
  const addable = (data?.friends ?? []).filter((f) => !inGroup.has(f.userId));
  const isMember = !!data?.members.some((m) => m.person.userId === data.myId);

  const menu = data
    ? [
        ...(data.isAdmin
          ? [
              {
                label: t("Rename"),
                onPress: () => {
                  setName(data.group.name);
                  setAbout(data.group.description ?? "");
                  setMode("edit");
                },
              },
            ]
          : []),
        ...(isMember && !data.isCreator
          ? [
              {
                label: t("Leave group"),
                destructive: true,
                onPress: async () => {
                  if (await confirm(t("Leave {name}?", { name: data.group.name }), t("You'll need a new invitation to come back."), t("Leave")))
                    void run(() => removeFromGroup({ id, userId: data.myId }), t("You left the group"), true);
                },
              },
            ]
          : []),
        ...(data.isCreator
          ? [
              {
                label: t("Delete group"),
                destructive: true,
                onPress: async () => {
                  if (await confirm(t("Delete {name}?", { name: data.group.name }), t("The group is removed for everyone in it. This can't be undone."), t("Delete")))
                    void run(() => deleteGroup({ id }), t("Group deleted"), true);
                },
              },
            ]
          : [
              {
                label: t("Report group"),
                onPress: () => {
                  const creator = data.members.find((m) => m.isCreator);
                  if (creator)
                    router.push({
                      pathname: "/report",
                      params: { type: "group", id, authorId: creator.person.userId, name: creator.person.name },
                    });
                },
              },
            ]),
      ]
    : [];

  const rows: Row[] = [
    ...(data?.members ?? []).map((member) => ({ key: `m-${member.person.userId}`, member })),
    ...(data?.isAdmin ? data.invited : []).map((invitedPerson) => ({ key: `i-${invitedPerson.userId}`, invitedPerson })),
  ];

  const header = (
    <View>
      {menu.length > 0 ? <HeaderActions actions={[{ icon: "ellipsis.circle", label: t("More"), menu }]} /> : null}
      {loading && !data ? <RowsSkeleton /> : null}
      {failed && !data ? <LoadFailed what={t("this group")} onRetry={() => void reload()} /> : null}
      {group && data ? (
        <View>
          <View className={cn("h-[72px] w-[72px] items-center justify-center rounded-card", papers[1])}>
            <Text className="text-[34px] leading-[42px]">{group.emoji}</Text>
          </View>
          {mode === "edit" ? (
            <View>
              <Field label={t("Group name")} required>
                <Input value={name} onChangeText={setName} accessibilityLabel={t("Group name")} maxLength={60} />
              </Field>
              <Field label={t("About this group")}>
                <Input
                  value={about}
                  onChangeText={setAbout}
                  accessibilityLabel={t("About this group")}
                  placeholder={t("What you get up to together")}
                  maxLength={300}
                />
              </Field>
              <View className="mt-inset flex-row gap-stack">
                <Button className="flex-1" variant="tinted" onPress={() => setMode("view")}>
                  {t("Cancel")}
                </Button>
                <Button
                  className="flex-1"
                  disabled={busy || !name.trim()}
                  onPress={() =>
                    void run(() => updateGroup({ id, name: name.trim(), description: about.trim() || null }), t("Group saved ✅"))
                  }
                >
                  {t("Save")}
                </Button>
              </View>
            </View>
          ) : (
            <View>
              <Text accessibilityRole="header" className="mt-inset font-display text-[28px] leading-[34px]">
                {group.name}
              </Text>
              {group.description ? <Text className="mt-stack text-[17px] leading-[22px]">{group.description}</Text> : null}
            </View>
          )}

          {data.isInvited ? (
            <View className="mt-group flex-row gap-stack">
              <Button
                className="flex-1"
                disabled={busy}
                onPress={() => {
                  success();
                  void run(() => respondToGroupInvitation({ id, accept: true }), t("You joined {name} 🎉", { name: group.name }));
                }}
              >
                {t("Join group")}
              </Button>
              <Button
                className="flex-1"
                variant="tinted"
                disabled={busy}
                onPress={() => void run(() => respondToGroupInvitation({ id, accept: false }), t("Invitation declined"), true)}
              >
                {t("Decline")}
              </Button>
            </View>
          ) : null}

          {data.isAdmin && mode === "invite" ? (
            <View className="mt-group">
              <Text accessibilityRole="header" className="mb-stack font-display text-[17px] leading-[22px]">
                {t("Invite friends")}
              </Text>
              {addable.length === 0 ? (
                <Text className="text-[17px] leading-[22px] text-muted-foreground">{t("All your friends are already here.")}</Text>
              ) : (
                <FriendChips friends={addable} chosen={chosen} onChange={setChosen} />
              )}
              <View className="mt-inset flex-row gap-stack">
                <Button className="flex-1" variant="tinted" onPress={() => setMode("view")}>
                  {t("Cancel")}
                </Button>
                <Button
                  className="flex-1"
                  disabled={busy || chosen.length === 0}
                  onPress={() =>
                    void run(async () => {
                      await inviteToGroup({ id, userIds: chosen });
                      setChosen([]);
                    }, t("Invitations sent 💌"))
                  }
                >
                  {t("Send invitations")}
                </Button>
              </View>
            </View>
          ) : data.isAdmin && mode === "view" ? (
            <Button className="mt-group" variant="tinted" onPress={() => setMode("invite")}>
              {t("Invite friends")}
            </Button>
          ) : null}

          <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[17px] leading-[22px]">
            {group.memberCount === 1 ? t("1 member") : t("{n} members", { n: group.memberCount })}
          </Text>
        </View>
      ) : null}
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
        contentContainerStyle={[
          readable,
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
        ]}
        renderItem={({ item }) => {
          if ("invitedPerson" in item) return <PersonLine person={item.invitedPerson} note={t("Invited")} />;
          const { member } = item;
          const removable = data?.isAdmin && !member.isCreator && member.person.userId !== data.myId;
          return (
            <PersonLine person={member.person} note={member.isCreator ? t("Started the group") : member.isAdmin ? t("Admin") : undefined}>
              {removable ? (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onPress={async () => {
                    if (await confirm(t("Remove {name}?", { name: member.person.name }), t("They'll need a new invitation to come back."), t("Remove")))
                      void run(() => removeFromGroup({ id, userId: member.person.userId }), t("{name} removed", { name: member.person.name }));
                  }}
                >
                  {t("Remove")}
                </Button>
              ) : null}
            </PersonLine>
          );
        }}
      />
    </KeyboardAvoidingView>
  );
}
