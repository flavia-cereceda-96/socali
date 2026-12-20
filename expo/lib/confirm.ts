import { Alert } from "react-native";

import { t } from "./i18n";

/** Asks before something that cannot be undone. Resolves true when the person goes ahead. */
export function confirm(title: string, message: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: t("Cancel"), style: "cancel", onPress: () => resolve(false) },
      { text: action, style: "destructive", onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
