function ascii(bytes: Uint8Array, offset: number, length: number) {
  return new TextDecoder().decode(bytes.subarray(offset, offset + length));
}
// ISO and BIN overlap with GameCube and Genesis. Check the primary volume
// descriptor in the data portion of sector 16 before choosing a system.
export function isPSDisc(bytes: Uint8Array) {
  return [
    [2048, 0],
    [2352, 24],
    [2352, 16],
  ].some(([stride, offset]) => {
    const p = 16 * stride + offset;
    return (
      bytes.length >= stride * 20 &&
      bytes.length % stride === 0 &&
      bytes[p] === 1 &&
      ascii(bytes, p + 1, 5) === "CD001" &&
      bytes[p + 6] === 1 &&
      ascii(bytes, p + 8, 11) === "PLAYSTATION"
    );
  });
}
export function validatePSExe(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4096 || ascii(bytes, 0, 8) !== "PS-X EXE")
    throw Error("Expected PlayStation PS-X EXE homebrew.");
  const address = v.getUint32(0x18, true) & 0x1fffffff,
    size = v.getUint32(0x1c, true),
    pc = v.getUint32(0x10, true) & 0x1fffffff;
  if (
    !size ||
    size % 2048 ||
    size + 2048 > bytes.length ||
    address + size > 0x200000 ||
    pc < address ||
    pc >= address + size ||
    pc % 4
  )
    throw Error("Invalid PlayStation program bounds.");
}

export function psTrackName(index: number) {
  return "track" + (index + 1).toString().padStart(2, "0") + ".bin";
}

// Rebuild the sheet from known directives. Never pass user paths to the core.
export async function readPSCue(files: File[], limit: number) {
  const sheets = files.filter((f) => /\.cue$/i.test(f.name));
  if (!sheets.length) return;
  if (sheets.length > 1)
    throw Error("Import one PS1 CUE and its BIN tracks at a time.");
  const sheet = sheets[0];
  if (sheet.size > 65536) throw Error("PS1 CUE is too large.");
  const tracks: File[] = [],
    lines: string[] = [];
  let number = 0,
    total = 0,
    last = -1,
    hasTrack = false,
    indexed = false,
    gap = false;
  const invalid = () => {
    throw Error(
      "Expected a PS1 BIN/CUE with one data track followed by optional audio tracks.",
    );
  };
  for (const raw of (await sheet.text()).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^(REM|TITLE|PERFORMER|CATALOG|ISRC)\s/i.test(line)) continue;
    const file =
      /^FILE\s+(?:"([^"/\\:]+\.bin)"|([^\s"/\\:]+\.bin))\s+BINARY$/i.exec(line);
    if (file) {
      if (tracks.length && (!hasTrack || !indexed)) invalid();
      const name = (file[1] || file[2]).toLowerCase();
      const matches = files.filter((f) => f.name.toLowerCase() === name);
      if (matches.length !== 1)
        throw Error(
          "Select the CUE together with all its BIN files. Missing or duplicate track: " +
            name,
        );
      const track = matches[0];
      total += track.size;
      if (
        !track.size ||
        track.size % 2352 ||
        tracks.includes(track) ||
        total > limit ||
        tracks.length >= 99
      )
        invalid();
      lines.push('FILE "' + psTrackName(tracks.length) + '" BINARY');
      tracks.push(track);
      hasTrack = false;
      last = -1;
      continue;
    }
    const track = /^TRACK\s+(\d{2})\s+(MODE[12]\/2352|AUDIO)$/i.exec(line);
    if (track) {
      const mode = track[2].toUpperCase();
      if (
        !tracks.length ||
        (hasTrack && !indexed) ||
        +track[1] !== number + 1 ||
        (number === 0 ? mode === "AUDIO" : mode !== "AUDIO")
      )
        invalid();
      number++;
      hasTrack = true;
      indexed = gap = false;
      lines.push("  TRACK " + track[1] + " " + mode);
      continue;
    }
    const time = /^(INDEX\s+0[01]|PREGAP)\s+(\d{2}):([0-5]\d):(\d{2})$/i.exec(
      line,
    );
    if (!time || !hasTrack || indexed || +time[4] >= 75) return invalid();
    const command = time[1].toUpperCase().replace(/\s+/, " ");
    const frame = (+time[2] * 60 + +time[3]) * 75 + +time[4];
    if (command !== "PREGAP") {
      if (frame <= last || frame * 2352 >= tracks[tracks.length - 1].size)
        invalid();
      last = frame;
    }
    if (command === "INDEX 01") indexed = true;
    else {
      if (gap) invalid();
      gap = true;
    }
    lines.push("    " + command + " " + time.slice(2).join(":"));
  }
  if (!hasTrack || !indexed) invalid();
  const header = new Uint8Array(
    await tracks[0].slice(0, 20 * 2352).arrayBuffer(),
  );
  if (!isPSDisc(header))
    throw Error("The first BIN is not a PlayStation data track.");
  return {
    sheet,
    tracks,
    layout: { text: lines.join("\n") + "\n", sizes: tracks.map((t) => t.size) },
  };
}

// CHD v5 stores the track layout outside the (possibly compressed) sectors.
// This checks the CD container. Only the core can verify compressed game data.
export function validatePSChd(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const invalid = () => {
    throw Error("Choose a standalone CHD v5 PlayStation CD image.");
  };
  if (
    bytes.length < 124 ||
    ascii(bytes, 0, 8) !== "MComprHD" ||
    view.getUint32(8) !== 124 ||
    view.getUint32(12) !== 5 ||
    bytes.subarray(104, 124).some(Boolean)
  )
    invalid();
  const length = Number(view.getBigUint64(32)),
    map = Number(view.getBigUint64(40)),
    meta = Number(view.getBigUint64(48)),
    hunk = view.getUint32(56),
    unit = view.getUint32(60);
  if (
    unit !== 2448 ||
    length < 20 * unit ||
    length > 1024 ** 3 ||
    length % unit ||
    !hunk ||
    hunk > 1024 ** 2 ||
    hunk % unit ||
    map < 124 ||
    map + 4 > bytes.length ||
    meta < 124 ||
    meta + 16 > bytes.length
  )
    invalid();
  if (view.getUint32(16)) {
    const size = view.getUint32(map);
    if (!size || map + 16 + size > bytes.length) invalid();
  } else {
    const count = Math.ceil(length / hunk);
    if (map + 4 * count > bytes.length) invalid();
    for (let i = 0; i < count; i++) {
      const block = view.getUint32(map + i * 4);
      if (block && (block + 1) * hunk > bytes.length) invalid();
    }
  }
  const size = view.getUint32(meta + 4) & 0xffffff;
  if (
    !["CHT2", "CHTR"].includes(ascii(bytes, meta, 4)) ||
    size > 1024 ||
    meta + 16 + size > bytes.length ||
    !/^TRACK:1 TYPE:MODE[12](?:_RAW)? /.test(ascii(bytes, meta + 16, size))
  )
    invalid();
}
