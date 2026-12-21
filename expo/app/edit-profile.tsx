import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/Avatar";
import { Field } from "@/components/Field";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getMe, setMyAvatar, updateMe } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { photoPickingAvailable, pickPhoto } from "@/lib/pickPhoto";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/useLoad";
import { useT } from "@/lib/i18n";

export default function EditProfileScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { data, failed, reload } = useLoad("edit-profile", getMe);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [inviteTo, setInviteTo] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState<{ username?: string; bio?: string; form?: string; photo?: string }>({});

  // The fields start from the saved profile once, and then belong to the person typing.
  useEffect(() => {
    if (!data || loaded) return;
    setName(data.displayName ?? "");
    setUsername(data.me.username);
    setBio(data.bio ?? "");
    setInviteTo(data.inviteTo ?? "");
    setAvatarUrl(data.me.avatarUrl);
    setLoaded(true);
  }, [data, loaded]);

  const handle = username.trim().replace(/^@/, "").toLowerCase();

  const changePhoto = async () => {
    setProblems(({ photo: _photo, ...rest }) => rest);
    setUploading(true);
    try {
      const photo = await pickPhoto(512, true);
      if (!photo) return;
      const saved = await setMyAvatar({ imageBase64: photo.base64 });
      setAvatarUrl(saved.avatarUrl);
      toast.show({ message: t("Photo updated 📸") });
    } catch {
      setProblems((p) => ({ ...p, photo: t("Your photo wasn't saved. Try another one.") }));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const next: typeof problems = {};
    if (handle.length < 2) next.username = t("Use at least 2 characters.");
    else if (/[^a-z0-9_-]/.test(handle)) next.username = t("Use only letters, numbers, - and _.");
    if (!bio.trim()) next.bio = t("Add a line about you, so friends know it's you.");
    setProblems(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    try {
      await updateMe({
        displayName: name.trim() || null,
        username: handle,
        bio: bio.trim(),
        inviteTo: inviteTo.trim() || null,
      });
      toast.show({ message: t("Profile saved ✨") });
      router.back();
    } catch (cause) {
      setProblems(
        cause instanceof ApiError && cause.status === 409
          ? { username: t("That username is taken. Try another one.") }
          : { form: t("Your profile wasn't saved. Check your connection and try again.") },
      );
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
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: space.group },
        ]}
      >
        {failed && !data ? <LoadFailed what={t("your profile")} onRetry={() => void reload()} /> : null}
        <View className="items-center gap-item">
          <Avatar person={{ name: name || username || "?", avatarUrl }} size={112} />
          {photoPickingAvailable ? (
            <Button variant="tinted" disabled={uploading} onPress={() => void changePhoto()}>
              {uploading ? t("Saving photo…") : avatarUrl ? t("Change photo") : t("Add a photo")}
            </Button>
          ) : (
            <Text className="text-center text-[13px] leading-[18px] text-muted-foreground">
              {t("Update Cali to change your photo here.")}
            </Text>
          )}
          {problems.photo ? (
            <Text accessibilityLiveRegion="polite" className="text-[13px] leading-[18px] text-destructive">
              {problems.photo}
            </Text>
          ) : null}
        </View>

        <Field label={t("Name")}>
          <Input
            value={name}
            onChangeText={setName}
            accessibilityLabel={t("Name")}
            placeholder={t("What friends call you")}
            maxLength={40}
          />
        </Field>
        <Field label={t("Username")} required problem={problems.username}>
          <Input
            value={username}
            onChangeText={setUsername}
            accessibilityLabel={t("Username")}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={30}
          />
        </Field>
        <Field label={t("About you")} required problem={problems.bio} hint={`${bio.length}/200`}>
          <Input
            value={bio}
            onChangeText={setBio}
            accessibilityLabel={t("About you")}
            placeholder={t("Coffee first, plans second")}
            multiline
            maxLength={200}
            className="min-h-[88px]"
            textAlignVertical="top"
          />
        </Field>
        <Field label={t("Invite me to")} problem={problems.form}>
          <Input
            value={inviteTo}
            onChangeText={setInviteTo}
            accessibilityLabel={t("Invite me to")}
            placeholder={t("Hikes, gigs, lazy brunches…")}
            maxLength={200}
          />
        </Field>
      </ScrollView>
      <View
        className="flex-row gap-stack bg-background px-margin pt-item"
        style={{ paddingBottom: insets.bottom + space.item }}
      >
        <Button className="flex-1" variant="tinted" onPress={() => router.back()}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" disabled={busy || !loaded} onPress={() => void save()}>
          {busy ? t("Saving…") : t("Save")}
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}
