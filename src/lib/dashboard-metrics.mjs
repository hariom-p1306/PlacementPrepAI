/** @param {{ atsScore: number } | null | undefined} latestResumeAnalysis */
export function getDashboardResumeAtsScore(latestResumeAnalysis) {
  return typeof latestResumeAnalysis?.atsScore === "number"
    ? Math.round(latestResumeAnalysis.atsScore)
    : 0;
}
