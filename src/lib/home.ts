import { homeDir, join } from "@tauri-apps/api/path";

export async function inHome(fileName?: string): Promise<string | undefined> {
  try {
    const home = await homeDir();
    return fileName ? await join(home, fileName) : home;
  } catch {
    return fileName;
  }
}
