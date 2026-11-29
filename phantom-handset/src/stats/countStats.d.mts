export interface StatsInput {
  specs: { name: string; requirements: string | undefined }[];
  testFiles: string[];
}
export interface Stats {
  specs: number;
  requirements: number;
  tests: number;
}
export function stripCommentsAndStrings(src: string): string;
export function countTestCalls(source: string): number;
export function countRequirements(markdown: string): number;
export function countStats(input: StatsInput): Stats;
