import { checkDifficultyCurve, levels } from '../src/data/levels';

function asciiBar(value: number, max: number): string {
  const width = 28;
  const len = Math.round((value / max) * width);
  return `${'█'.repeat(len)}${' '.repeat(width - len)}`;
}

const check = checkDifficultyCurve(levels);
const maxScore = Math.max(...levels.map((x) => x.difficulty.targetDifficultyScore));
const maxSec = Math.max(...levels.map((x) => x.difficulty.expectedSolveSec));

console.log('=== Difficulty Sequence ===');
for (const level of levels) {
  const score = level.difficulty.targetDifficultyScore;
  console.log(`${level.name.padEnd(7)} | ${String(score).padStart(2)} | ${asciiBar(score, maxScore)}`);
}

console.log('\n=== Expected Solve Time (sec) ===');
for (const level of levels) {
  const sec = level.difficulty.expectedSolveSec;
  console.log(`${level.name.padEnd(7)} | ${String(sec).padStart(3)} | ${asciiBar(sec, maxSec)}`);
}

console.log('\n=== Validation ===');
console.log(`segment averages non-decreasing: ${check.monotonicSegmentAverages}`);
console.log(`boundary drop within tolerance: ${check.boundaryDropWithinTolerance}`);
console.log(`end/start ratio >= 2.2: ${check.endToStartRatioMet}`);
console.log(`expected time curve early<mid<late: ${check.expectedTimeCurveMet}`);

if (check.warnings.length > 0) {
  console.log('\nWarnings:');
  check.warnings.forEach((w) => console.log(`- ${w}`));
  process.exitCode = 1;
} else {
  console.log('\nNo progression warnings.');
}
