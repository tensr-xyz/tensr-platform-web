import {
  SURVEY_PASS_LIVE_REFETCH_MS,
  isSurveyPassLive,
  setSurveyPassLive,
  subscribeSurveyPassLive,
  surveyPassOverviewEpoch,
} from './survey-pass-live';

describe('survey pass live flag', () => {
  afterEach(() => {
    while (isSurveyPassLive()) setSurveyPassLive(false);
  });

  it('notifies subscribers when the pass goes live and idle', () => {
    const ticks: boolean[] = [];
    const unsub = subscribeSurveyPassLive(() => ticks.push(isSurveyPassLive()));
    setSurveyPassLive(true);
    expect(isSurveyPassLive()).toBe(true);
    setSurveyPassLive(false);
    expect(isSurveyPassLive()).toBe(false);
    unsub();
    expect(ticks).toEqual([true, false]);
  });

  it.each([1, 2, 3])('balances %i nested start/stop pairs', n => {
    for (let i = 0; i < n; i += 1) setSurveyPassLive(true);
    expect(isSurveyPassLive()).toBe(true);
    for (let i = 0; i < n; i += 1) setSurveyPassLive(false);
    expect(isSurveyPassLive()).toBe(false);
  });

  it('ignores a stop when nothing is live', () => {
    setSurveyPassLive(false);
    expect(isSurveyPassLive()).toBe(false);
  });

  it('refetches Report every two seconds while live', () => {
    expect(SURVEY_PASS_LIVE_REFETCH_MS).toBe(2000);
  });

  it('bumps the Report overview cache when a pass stops', () => {
    const before = surveyPassOverviewEpoch();
    setSurveyPassLive(true);
    expect(surveyPassOverviewEpoch()).toBe(before);
    setSurveyPassLive(false);
    expect(surveyPassOverviewEpoch()).toBe(before + 1);
  });
});
