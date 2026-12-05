const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });

export const LY_PER_PC = 3.26156;
const AU_PER_PC = 206264.8;
const C_PER_PCS = 1.02927e8; // 1 pc/s in Lichtgeschwindigkeiten
const KMS_PER_PCS = 3.0857e13;

function num(x) {
  if (x >= 100) return nf0.format(x);
  if (x >= 10) return nf1.format(x);
  return nf2.format(x);
}

export function formatDist(pc) {
  const ly = pc * LY_PER_PC;
  if (ly >= 0.05) return `${num(ly)} Lj`;
  return `${num(pc * AU_PER_PC)} AE`;
}

export function formatSpeed(pcs) {
  const c = pcs * C_PER_PCS;
  if (c >= 1e9) return `${nf1.format(c / 1e9)} Mrd. c`;
  if (c >= 1e6) return `${nf1.format(c / 1e6)} Mio. c`;
  if (c >= 1) return `${num(c)} c`;
  return `${nf0.format(pcs * KMS_PER_PCS)} km/s`;
}
