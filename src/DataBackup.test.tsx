// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataBackup } from "./DataBackup";
import { createBackupFile, parseBackup } from "./storage/backup";
import { studyStorage } from "./storage/indexedDb";

const snapshot = createBackupFile({
  attempts: [{ id: "a1", answer: "かん字𠮷" }],
  kanjiStates: [],
  customQuestions: [],
  sessions: [],
  settings: [],
  motivation: [],
  unitStates: [],
}, new Date("2026-11-30T03:00:00Z"));

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openBackup() {
  const read = vi.spyOn(studyStorage, "exportBackup").mockResolvedValue(snapshot);
  await act(async () => root.render(<DataBackup onBack={() => undefined} />));
  return read;
}

async function press(label: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  expect(button).toBeDefined();
  await act(async () => button!.click());
}

it("ファイルの保存完了を断定せず、同じバックアップを別の方法で取り出せる", async () => {
  const alternate = "ファイルが見つからないとき";
  const read = await openBackup();
  const objectUrl = vi.fn(() => "blob:backup-test");
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = objectUrl;
  });
  const downloaded: { href: string; filename: string }[] = [];
  const primary = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloaded.push({ href: this.href, filename: this.download });
  });

  await press("今のデータをファイルに保存");
  expect(primary).toHaveBeenCalledOnce();
  expect(container.textContent).toContain("ダウンロードを確認");
  expect(container.textContent).not.toContain("保存しました");
  await press(alternate);

  const link = container.querySelector<HTMLAnchorElement>("a[download]")!;
  const prefix = "data:application/octet-stream,";
  expect(link.getAttribute("href")).toContain(prefix);
  const json = decodeURIComponent(link.getAttribute("href")!.slice(prefix.length));
  expect(parseBackup(json)).toEqual(snapshot);
  expect(container.querySelector("textarea")?.value).toBe(json);
  expect(downloaded).toEqual([{ href: "blob:backup-test", filename: link.download }]);
  expect(read).toHaveBeenCalledTimes(2);
});

it("読み取り失敗後に再試行でき、失敗時は古いバックアップのリンクを残さない", async () => {
  const read = await openBackup();
  const primary = vi.spyOn(HTMLAnchorElement.prototype, "click");
  read.mockRejectedValueOnce(new Error("read failed"));
  await press("今のデータをファイルに保存");
  expect(primary).not.toHaveBeenCalled();
  expect(container.querySelector("[role=alert]")?.textContent).toContain("もう一度");

  // Even if the browser cannot start the Blob download, the new snapshot is available.
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL(): string { throw new Error("unavailable"); }
  });
  await press("今のデータをファイルに保存");
  await press("ファイルが見つからないとき");
  expect(container.querySelector("a[download]")).not.toBeNull();

  read.mockRejectedValueOnce(new Error("read failed again"));
  await press("今のデータをファイルに保存");
  expect(container.querySelector("a[download]")).toBeNull();
  expect(container.querySelector("textarea")).toBeNull();
});

it.each([
  { format: "JSON", encode: (json: string) => json },
  { format: "パーセントエンコード", encode: encodeURIComponent },
])("拡張子で絞り込まず、$format の正しいDATだけを内容確認に進める", async ({ encode }) => {
  await openBackup();
  const restore = vi.spyOn(studyStorage, "restoreBackup").mockResolvedValue(undefined);
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  expect(input.hasAttribute("accept")).toBe(false);

  async function pickDat(json: string) {
    const file = new File([json], "backup.dat", { type: "application/octet-stream" });
    Object.defineProperty(file, "text", { value: async () => json });
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  }

  await pickDat(encode(JSON.stringify(snapshot)));
  expect(container.querySelector(".backup-pending")?.textContent).toContain("backup.dat");
  expect(restore).not.toHaveBeenCalled();

  await press("この内容で置き換える");
  expect(restore).not.toHaveBeenCalled();

  await pickDat(encode("{}"));
  expect(container.querySelector(".backup-pending")).toBeNull();
  expect(container.querySelector("[role=alert]")?.textContent).toContain("おさらいノートのバックアップではありません");
  expect(restore).not.toHaveBeenCalled();
});
