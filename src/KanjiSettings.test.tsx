// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KanjiSettings } from "./KanjiSettings";
import { studyStorage } from "./storage/indexedDb";

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(studyStorage, "listKanjiStates").mockResolvedValue([]);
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

it("未習漢字とミニゲーム確認は初期状態で閉じており、開いて操作できる", async () => {
  const onOpenFreeGame = vi.fn();
  await act(async () => {
    root.render(
      <KanjiSettings
        onBack={() => undefined}
        onOpenBackup={() => undefined}
        onOpenFreeGame={onOpenFreeGame}
      />,
    );
  });

  const triggers = [...container.querySelectorAll<HTMLButtonElement>(".settings-disclosure-trigger")];
  expect(triggers).toHaveLength(2);
  expect(triggers[0].getAttribute("aria-expanded")).toBe("false");
  expect(triggers[1].getAttribute("aria-expanded")).toBe("false");
  expect(container.querySelector("#settings-kanji-body")).toBeNull();
  expect(container.querySelector("#settings-games-body")).toBeNull();

  await act(async () => triggers[0].click());
  expect(triggers[0].getAttribute("aria-expanded")).toBe("true");
  expect(container.querySelector("#settings-kanji-body")).not.toBeNull();

  await act(async () => triggers[1].click());
  expect(triggers[1].getAttribute("aria-expanded")).toBe("true");
  const previewButtons = [...container.querySelectorAll<HTMLButtonElement>(".settings-preview-btn")];
  expect(previewButtons).toHaveLength(4);

  await act(async () => previewButtons[0].click());
  expect(onOpenFreeGame).toHaveBeenCalledWith("whack-a-mole");
});
