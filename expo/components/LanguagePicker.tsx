import { View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { LANGUAGES, setLanguage, useLanguage, useT } from "@/lib/i18n";

/**
 * The app's language, one segment per language under its own name. The choice applies at once and is remembered on
 * this phone; `signedIn` also saves it to the account.
 */
export function LanguagePicker({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const language = useLanguage();
  return (
    <View accessibilityLabel={t("Language")}>
      <SegmentedControl
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
        value={language}
        onChange={(next) => setLanguage(next, signedIn)}
      />
    </View>
  );
}
