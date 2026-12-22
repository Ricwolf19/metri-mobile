import * as ImagePicker from 'expo-image-picker';

import { keepUnlockedWhile } from '@/features/app-lock/lock';

import type { PickedMedia } from './import-plan';

/**
 * The system pickers. Each runs through `keepUnlockedWhile`: the picker (and
 * a permission dialog) is another activity on Android, and that trip must not
 * relock the private section that opened it.
 */

/** Launch the camera; returns the picked image uri, or null if denied/cancelled. */
export const pickFromCamera = (): Promise<string | null> =>
  keepUnlockedWhile(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
    return res.canceled ? null : res.assets[0].uri;
  });

/** Launch the photo library; returns the picked image uri, or null. */
export const pickFromLibrary = (): Promise<string | null> =>
  keepUnlockedWhile(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    return res.canceled ? null : res.assets[0].uri;
  });

/**
 * Pick one photo for a pose of a check-in (the camera's gallery button, a pose
 * replaced from the viewer), with what it carries to say when it was taken
 * (`pickedTakenAt`). Null if denied or cancelled.
 */
export const pickPhotoFromLibrary = (): Promise<PickedMedia | null> =>
  keepUnlockedWhile(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      exif: true,
      quality: 1,
    });
    if (res.canceled) return null;
    const asset = res.assets[0];
    return {
      uri: asset.uri,
      assetId: asset.assetId ?? null,
      kind: 'photo',
      durationMs: null,
      fileName: asset.fileName ?? null,
      exif: asset.exif ?? null,
    };
  });

/**
 * Pick many photos and clips at once (the import from the gallery); null if
 * denied or cancelled. EXIF comes along, so each photo can say when it was
 * taken. A Live Photo is its still; the video half the picker may pair with
 * it is left out.
 */
export const pickManyFromLibrary = (): Promise<PickedMedia[] | null> =>
  keepUnlockedWhile(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      // 0: as many as the platform's picker allows.
      selectionLimit: 0,
      orderedSelection: true,
      exif: true,
      quality: 1,
    });
    if (res.canceled) return null;
    return res.assets.flatMap((asset): PickedMedia[] => {
      if (asset.type === 'pairedVideo') return [];
      const video =
        asset.type === 'video' || (!asset.type && !!asset.mimeType?.startsWith('video/'));
      return [
        {
          uri: asset.uri,
          assetId: asset.assetId ?? null,
          kind: video ? 'video' : 'photo',
          durationMs: video ? (asset.duration ?? null) : null,
          fileName: asset.fileName ?? null,
          exif: asset.exif ?? null,
        },
      ];
    });
  });

export type PickedClip = { uri: string; durationMs: number | null };

/** Pick a clip from the library; null if denied or cancelled. */
export const pickClipFromLibrary = (): Promise<PickedClip | null> =>
  keepUnlockedWhile(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
    if (res.canceled) return null;
    const asset = res.assets[0];
    return { uri: asset.uri, durationMs: asset.duration ?? null };
  });
