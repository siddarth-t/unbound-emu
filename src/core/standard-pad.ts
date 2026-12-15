// W3C standard button order: south, east, west, north, shoulders,
// triggers, select, start, stick clicks, then D-pad up/down/left/right.
// Entries are the engine input IDs in the console registry.
const panda = [
  2,
  1,
  2048,
  1024,
  512,
  256,
  512,
  256,
  4,
  8,
  null,
  null,
  64,
  128,
  32,
  16,
];
const gecko = [4, 6, 5, 7, 9, 11, 9, 10, null, 8, null, null, 12, 13, 14, 15];

export function readStandardPad(is3ds: boolean, pad: Gamepad) {
  const buttons = new Set<number>();
  (is3ds ? panda : gecko).forEach((input, i) => {
    if (input !== null && pad.buttons[i]?.pressed) buttons.add(input);
  });
  const [x = 0, y = 0, cx = 0, cy = 0] = pad.axes;
  let circleX = 0,
    circleY = 0;
  if (is3ds) {
    // Radial dead zone, preserving partial deflection and diagonal direction.
    const length = Math.hypot(x, y);
    if (length > 0.18) {
      const scale = (156 * (Math.min(1, length) - 0.18)) / (0.82 * length);
      circleX = Math.round(x * scale);
      circleY = Math.round(-y * scale);
    }
  } else {
    // Gecko's browser input bridge exposes directional keys for both sticks.
    for (const [axis, negative, positive] of [
      [x, 2, 3],
      [y, 0, 1],
      [cx, 18, 19],
      [cy, 16, 17],
    ]) {
      if (axis < -0.4) buttons.add(negative);
      if (axis > 0.4) buttons.add(positive);
    }
  }
  return { buttons, circleX, circleY };
}
