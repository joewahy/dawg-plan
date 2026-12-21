import type { GpaInfo, SourceResult } from "../shared/messages";

// Placeholder until the DawgPath request format is captured from a real session.
export async function lookupGpa(_course: string): Promise<SourceResult<GpaInfo>> {
  return { status: "unavailable", reason: "DawgPath not connected yet" };
}
