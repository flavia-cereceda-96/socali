/**
 * This phone's place among the devices that receive the account's notifications. The server sends them; the phone
 * only hands over the address the system gave it, and takes it back on sign-out.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { registerPushDevice, removePushDevice, updateMe } from "@/lib/api.gen";

export const pushSupported = Platform.OS === "ios" || Platform.OS === "android";

let registered: string | undefined;

async function allowed(): Promise<boolean> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

/** True once this phone is on the account's list: permission given, push on in Settings, and the server reached. */
export async function registerThisDevice(): Promise<boolean> {
  if (!pushSupported || !(await allowed())) return false;
  const device = await Notifications.getDevicePushTokenAsync();
  if (typeof device.data !== "string" || !device.data) return false;
  const result = await registerPushDevice({ token: device.data, platform: Platform.OS === "ios" ? "ios" : "android" });
  if (result.registered) registered = device.data;
  return result.registered;
}

/** Call before signing out, while the account can still be named. Never throws: sign-out must go on. */
export async function forgetThisDevice(): Promise<void> {
  if (!pushSupported) return;
  try {
    const token = registered ?? ((await allowed()) ? (await Notifications.getDevicePushTokenAsync()).data : undefined);
    if (typeof token === "string" && token) await removePushDevice({ token });
  } catch {
    // Offline or already gone: the server drops the phone itself the first time Apple refuses it.
  }
  registered = undefined;
}

/** After the person said yes to the system prompt: turn push on for the account, then add this phone. */
export async function turnOnPush(): Promise<boolean> {
  await updateMe({ pushNotifications: true });
  return registerThisDevice();
}
