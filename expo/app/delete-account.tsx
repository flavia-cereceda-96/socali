import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Field } from "@/components/Field";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export default function DeleteAccountScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = typed.trim().toUpperCase() === "DELETE";

  const remove = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await deleteMyAccount({ confirmation: "DELETE" });
      // The account is gone on the server, so only this phone's copy of the session is left to clear.
      await supabase.auth.signOut({ scope: "local" });
      toast.show({ message: t("Your account was deleted 👋") });
      router.replace("/");
    } catch {
      setProblem(t("Your account wasn't deleted. Check your connection and try again."));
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
          { paddingHorizontal: space.margin, paddingTop: space.inset, paddingBottom: insets.bottom + space.group },
        ]}
      >
        <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px]">
          {t("Delete your account")}
        </Text>
        <Text className="mt-item text-[17px] leading-[22px]">
          {t("This removes your profile, your photos, and every plan and group you made, for everyone in them. It can't be undone.")}
        </Text>
        <Field label={t("Type DELETE to confirm")} required problem={problem}>
          <Input
            value={typed}
            onChangeText={setTyped}
            accessibilityLabel={t("Type DELETE to confirm")}
            placeholder="DELETE"
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </Field>
        <Button
          className={ready && !busy ? "mt-group bg-destructive active:bg-destructive/90" : "mt-group opacity-50"}
          disabled={!ready || busy}
          onPress={() => void remove()}
        >
          {busy ? t("Deleting…") : t("Delete my account")}
        </Button>
        <Button className="mt-stack" variant="tinted" onPress={() => router.back()}>
          {t("Keep my account")}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
