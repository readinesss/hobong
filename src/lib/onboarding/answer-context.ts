import type { QuestionId } from './questions.ts';

export interface AnswerContextInput {
  promoted: boolean;
  hasPrior: boolean;
  atMax: boolean;
  hasSeries: boolean;
  paydayCustom: boolean;
}

/** No raw dates, ranks, pay, age or duration are passed to the reaction selector. */
export function answerContext(id: QuestionId, input: AnswerContextInput) {
  switch (id) {
    case 'rank':
      return input.promoted ? 'rankPromoted' : 'rankFirst';
    case 'military':
      return input.hasPrior ? 'militaryRecorded' : 'militaryNone';
    case 'step':
      if (input.hasPrior) return 'stepWithPrior';
      return input.atMax ? 'stepMax' : null;
    case 'payday':
      return input.paydayCustom ? 'paydayCustom' : 'paydayDefault';
    case 'series':
      return input.hasSeries ? 'seriesChosen' : null;
    case 'prop':
      return 'propChosen';
    default:
      return null;
  }
}
