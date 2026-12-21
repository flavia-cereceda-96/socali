import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { FriendChips } from "@/components/FriendChips";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createGroup, listFriends } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

export default function NewGroupScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{ name?: string; members?: string }>({});
  const { data: friends } = useLoad("group-new-friends", listFriends);

  const submit = async () => {
    const next: typeof problems = {};
    if (!name.trim()) next.name = t("Give your group a name.");
    if (members.length === 0) next.members = t("Pick at least one friend.");
    setProblems(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      const group = await createGroup({ name: name.trim(), memberIds: members });
      success();
      toast.show({ message: t("Group made and invitations sent 🎉") });
      router.replace(`/group/${group.id}`);
    } catch {
      setProblems({ members: t("Your group wasn't saved. Check your connection and try again.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="bg-background"
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { paddingHorizontal: space.margin, paddingBottom: space.group },
        ]}
      >
        <Field label={t("Group name")} required problem={problems.name}>
          <Input
            value={name}
            onChangeText={setName}
            accessibilityLabel={t("Group name")}
            placeholder={t("Brunch club, hiking crew…")}
            maxLength={60}
            autoFocus
          />
        </Field>
        <Field label={t("Who's in it?")} required problem={problems.members}>
          {friends && friends.friends.length === 0 ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">
              {t("Add a friend first, then you can put them in a group.")}
            </Text>
          ) : (
            <FriendChips friends={friends?.friends ?? []} chosen={members} onChange={setMembers} />
          )}
        </Field>
      </ScrollView>
      <View
        className="flex-row gap-stack bg-background px-margin pt-item"
        style={{ paddingBottom: insets.bottom + space.item }}
      >
        <Button className="flex-1" variant="tinted" onPress={() => router.back()}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" disabled={busy} onPress={() => void submit()}>
          {busy ? t("Saving…") : t("Make group")}
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}
