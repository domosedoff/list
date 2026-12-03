export function isSiteIntakeEnabled(): boolean {
  // Platform r13 supports a separate feed/intake flag, but this candidate does not enable intake.
  // Keep site requests off until the main release, exact mapping, and owner gates pass.
  return false;
}
