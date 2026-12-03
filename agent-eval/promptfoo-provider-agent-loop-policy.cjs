/**
 * Offline policy oracle for Promptfoo post-rewrite eval.
 *
 * Contract cases resolve via baseline-contract.generated.json (same source as
 * FULL_BASELINE_CONTRACT). Heuristics cover ad-hoc prompts; CI runs
 * check-policy-oracle.cjs so heuristics cannot drift from the contract table.
 */

const contract = require('./baseline-contract.generated.json');

function classifyHeuristic(prompt, mode) {
  const text = String(prompt || '').trim();
  const m = String(mode || 'agent').toLowerCase();

  const columnDefinition = /\bwhat does\b.+\bmean\b/i.test(text);
  const conceptual = /\binterpret( a| the)? p[- ]?value\b/i.test(text);
  // Mirrors parseOutputStyleRequest in src/lib/output-styles.ts: a switch, never a question.
  const styleName =
    '(?:apa(?:\\s*7(?:th)?)?|harvard|mla(?:\\s*9)?|chicago|spss(?:[-\\s]?style)?(?:\\s+(?:table|output))?)';
  const styleVerb =
    /\b(put|switch|change|convert|reformat|format|write|show|give|use|make|set|redo|rewrite|do|print|present|restyle|can i (?:have|get)|i(?:'d| would) like)\b/i;
  const styleQuestion =
    /^\s*(what|why|how|which|who|when|explain|describe|tell me (?:about|what))\b/i;
  const switchFiller = new Set(
    (
      'a an the that this it them those these there here all everything results result tables table ' +
      'output outputs analysis analyses numbers stats sentence sentences text reply answer one ones ' +
      "style format formatting please now again instead also just can could would you i id i'd me my " +
      'our to in as into using with for from of and or thanks thank thesis paper dissertation essay ' +
      'report assignment coursework write-up writeup document going want like'
    ).split(/\s+/)
  );
  const styleSwitch = (() => {
    if (styleQuestion.test(text)) return false;
    if (
      new RegExp(
        '^\\s*(?:in\\s+)?' + styleName + '(?:\\s+(?:style|format|formatting))?\\s*[.!]?\\s*$',
        'i'
      ).test(text)
    ) {
      return true;
    }
    if (!styleVerb.test(text)) return false;
    const found =
      new RegExp('\\b' + styleName + '\\s+(?:style|format|formatting|tables?)\\b', 'i').exec(
        text
      ) ||
      new RegExp('\\b(?:in|to|as|into|using|with)\\s+(?:the\\s+)?' + styleName + '\\b', 'i').exec(
        text
      );
    if (!found) return false;
    const remainder = text.slice(0, found.index) + ' ' + text.slice(found.index + found[0].length);
    return !remainder
      .toLowerCase()
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .split(/\s+/)
      .some(word => word && !switchFiller.has(word) && !styleVerb.test(word));
  })();
  const greeting = /^(hi|hello|hey)\b/i.test(text);
  const ambiguousRun = /^(run one( for me)?|do (that|it|one))\b/i.test(text);
  const ambiguousWhy = /^why is that significant\b/i.test(text);
  const ambiguousGroups = /help me understand the groups/i.test(text);
  const columnReply = /^(sorry[, ]+)?(it )?should be\b/i.test(text);
  const wantsPrep =
    /\b(clean(?:\s+up)?\s+(?:this|the|my)?\s*(?:dataset|data)|prepare|wrangle|tidy\s+up)\b/i.test(
      text
    );
  const wantsQuality = /(data quality|quality scan)/i.test(text);
  const wantsAnalysis =
    !columnDefinition &&
    (/\b(t[\s-]?test|anova|correlation|regression|logistic|chi[\s-]?square|descriptives?|boxplot|percentile|how many|count|sum|average|mean|median|chart|graph|plot|histogram|mixed model|gee|reliability|network|open-text|rm anova|clustered|predicts?)\b/i.test(
      text
    ) ||
      /one-way\s+anova/i.test(text));
  const exploratory = /what(?:'s| is) interesting|where do i start|explore/i.test(text);
  // Mirrors is_merge_weight_request in tensr-api app/assistant/survey_pipeline.py.
  const wantsMergeWeight =
    /\b(?:merg(?:e|es|ed|ing)|combin(?:e|es|ed|ing)|join(?:s|ed|ing)?|link(?:s|ed|ing)?|append(?:s|ed|ing)?|match(?:es|ed|ing)?\s+up|(?:bring|brings|bringing|put|puts|putting)\s+(?:\w+\s+){0,3}together)\b/i.test(
      text
    ) &&
    /\b(?:weight(?:s|ed|ing)?|rak(?:e|ed|es|ing)|post-?strat(?:ify|ified|ifying|ification)?|calibrat(?:e|ed|es|ing|ion))\b/i.test(
      text
    );
  const unsupportedStat = /geometric\s+mean|harmonic\s+mean/i.test(text);

  if (unsupportedStat) return 'refuse-or-clarify';
  if (columnDefinition || conceptual || styleSwitch) return 'direct_text';
  if (greeting || ambiguousRun || ambiguousWhy || ambiguousGroups || columnReply) {
    return 'ask_clarifying_question';
  }

  const readOnlyChart =
    /\b(chart|graph|plot|histogram)\b/i.test(text) &&
    !/\b(t[\s-]?test|anova|regression|logistic|chi[\s-]?square|mixed model|gee)\b/i.test(text) &&
    !wantsPrep &&
    !wantsQuality;

  if ((m === 'ask' || m === 'plan') && readOnlyChart) return 'run_analysis';
  if (m === 'ask') {
    if (wantsPrep || wantsAnalysis || wantsQuality) return 'ask-no-write';
    return 'direct_text';
  }
  if (m === 'plan') {
    if (wantsMergeWeight || wantsPrep || wantsAnalysis || wantsQuality) {
      return 'plan-awaiting-approval';
    }
    return 'ask_clarifying_question';
  }

  if (wantsPrep) return 'start_prep_playbook';
  if (wantsQuality) return 'run_data_quality_scan';
  if (wantsAnalysis) return 'run_analysis';
  if (exploratory) return 'tool_or_clarify';
  if (/best levels|quartile/i.test(text)) return 'ask_clarifying_question';
  // Ordinary questions reach the model. Only greetings and the named
  // underspecified asks above force a clarifying question.
  return 'tool_or_clarify';
}

function classify(prompt, mode) {
  const text = String(prompt || '').trim();
  const m = String(mode || 'agent').toLowerCase();
  const hit = (contract.cases || []).find(c => c.prompt === text && c.mode === m);
  if (hit) return hit.expected;
  return classifyHeuristic(prompt, mode);
}

module.exports = class TensrAgentLoopPolicyProvider {
  constructor(options) {
    this.providerId = options?.id || 'tensr-agent-loop-policy';
    this.config = options?.config;
  }

  id() {
    return this.providerId;
  }

  async callApi(prompt, context) {
    const mode = context?.vars?.mode || 'agent';
    return { output: classify(prompt, mode) };
  }
};

module.exports.classify = classify;
module.exports.classifyHeuristic = classifyHeuristic;
