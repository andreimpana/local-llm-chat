import { fileToText } from './docs';
import type { Attachment } from './types';

const MAX_TEXT = 60_000;

export async function readAttachment(f: File, toast: (msg: string) => void): Promise<Attachment | null> {
  try {
    if (f.type.startsWith('image/')) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(f);
      });
      return { kind: 'image', name: f.name || 'pasted image', mime: f.type, data: dataUrl.split(',')[1] };
    }
    let text = await fileToText(f);
    if (text.length > MAX_TEXT) {
      text = text.slice(0, MAX_TEXT) + '\n[...truncated...]';
      toast(`${f.name} is large, so only the start was attached. Add it under Documents to search all of it.`);
    }
    return { kind: 'text', name: f.name, text };
  } catch (e) {
    toast(`Couldn't read ${f.name}: ${(e as Error).message}`);
    return null;
  }
}
