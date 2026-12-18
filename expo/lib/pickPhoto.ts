import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

// Photo picking arrives with the next version of the installed app: until then these modules are missing there.
const available =
  Platform.OS === "web" ||
  (requireOptionalNativeModule("ExponentImagePicker") !== null &&
    requireOptionalNativeModule("ExpoImageManipulator") !== null);

/* eslint-disable @typescript-eslint/no-require-imports */
const ImagePicker = available ? (require("expo-image-picker") as typeof import("expo-image-picker")) : null;
const Manipulator = available ? (require("expo-image-manipulator") as typeof import("expo-image-manipulator")) : null;
/* eslint-enable @typescript-eslint/no-require-imports */

export const photoPickingAvailable = available;

export type PickedPhoto = { base64: string; uri: string };

/**
 * Lets the person choose one photo from their library and returns it as a JPEG no wider than `maxWidth`, small enough
 * to send. Resolves null when they cancel, and throws when the photo cannot be read.
 */
export async function pickPhoto(maxWidth: number, square = false): Promise<PickedPhoto | null> {
  if (!ImagePicker || !Manipulator) throw new Error("Photo picking is not available");
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: square,
    ...(square ? { aspect: [1, 1] as [number, number] } : {}),
    quality: 1,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const context = Manipulator.ImageManipulator.manipulate(asset.uri);
  if (asset.width > maxWidth) context.resize({ width: maxWidth });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: Manipulator.SaveFormat.JPEG, base64: true });
  if (!saved.base64) throw new Error("The photo could not be read");
  return { base64: saved.base64.replace(/^data:image\/[a-z]+;base64,/, ""), uri: saved.uri };
}
