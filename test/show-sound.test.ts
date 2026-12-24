// A tome show's sound is scheduled whole when it starts, so ending the show has to cut it off.
import { expect, it, vi } from "vitest";

it("stops the show's sound, and only that, when the show ends early or the sound button goes off", async () => {
  const cut: object[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => {
    const n = { gain: param(), pan: param(), frequency: param(), Q: param(), connect: (to: object) => to, disconnect: () => void cut.push(n), start() {}, stop() {} };
    return n;
  };
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("window", {
    AudioContext: class {
      state = "running";
      currentTime = 0;
      sampleRate = 10;
      createGain = node;
      createStereoPanner = node;
      createOscillator = node;
      createBufferSource = node;
      createBiquadFilter = node;
      createBuffer = () => ({ getChannelData: () => new Float32Array(10) });
    },
  });
  const { sounds } = await import("../src/sounds");
  const play = (sound: "partyRooftop" | "chat") => sounds.event({ sound, by: "me", me: "me", myFocus: false, visible: true });
  play("chat");
  sounds.endShow();
  expect(cut).toHaveLength(0);
  play("partyRooftop");
  sounds.endShow();
  sounds.endShow();
  expect(cut).toHaveLength(1);
  play("partyRooftop");
  sounds.toggleSound();
  expect(cut).toHaveLength(2);
  vi.unstubAllGlobals();
});
