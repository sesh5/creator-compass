import { formatNumber } from "./format";

export type PeerBand = { lo: number; hi: number; coreLo: number; coreHi: number; label: string };

/** Which channel sizes count as peers. Shared by the search and by every page that describes it. */
export function pickPeerBand(userSubs: number): PeerBand {
  const band =
    userSubs < 1_000
      ? { lo: 5_000, hi: 200_000, coreLo: 10_000, coreHi: 100_000 }
      : {
          lo: Math.floor(userSubs * 0.5),
          hi: Math.ceil(userSubs * 8),
          coreLo: userSubs * 2,
          coreHi: userSubs * 5,
        };
  return { ...band, label: `${formatNumber(band.lo)} to ${formatNumber(band.hi)}` };
}
