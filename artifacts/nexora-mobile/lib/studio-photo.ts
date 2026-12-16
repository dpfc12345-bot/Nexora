import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CREATOR_IMAGE_MAX_CHARS, type CreatorImageReadResponse } from '@nexora/shared';

/** 웹: 고른 사진을 긴 변 768px JPEG 로 줄여 data URL 로 (보내는 크기를 줄인다) */
async function shrinkOnWeb(file: File): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new window.Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const scale = Math.min(1, 768 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/**
 * 사진 하나 고르기 (기기 안에서만 읽고, 아직 아무 데도 보내지 않는다).
 * null = 취소, 'tooBig' = 너무 큼, 그 밖에는 data URL.
 */
export async function pickStudioPhoto(): Promise<string | 'tooBig' | null> {
  let data: string | null = null;
  if (Platform.OS === 'web') {
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
    if (!file) return null;
    data = await shrinkOnWeb(file);
  } else {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.5 });
    const a = picked.canceled ? null : picked.assets[0];
    if (!a?.base64) return null;
    data = `data:${a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg'};base64,${a.base64}`;
  }
  if (!data || data.length > CREATOR_IMAGE_MAX_CHARS) return 'tooBig';
  return data;
}

/** 사내 LLM 이 읽은 사진 내용을 AI 작가에게 넘길 글로 (사진 자체는 넘기지 않는다) */
export function photoNote(out: Extract<CreatorImageReadResponse, { kind: string }>, label: string, max = 600): string {
  return `[${label}] ${out.summary}${out.look ? ` (look: ${out.look})` : ''}${out.mood ? ` (mood: ${out.mood})` : ''}`.slice(0, max);
}
