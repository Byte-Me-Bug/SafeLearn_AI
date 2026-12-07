import type { Diff, Feedback } from './contracts';

/**
 * Turns genuine feedback into a typed Diff targeting either agent memory or instructions.
 */
export function buildCandidateDiff(feedback: Feedback): Diff {
  const text = feedback.text.trim();
  const lower = text.toLowerCase();
  const id = `diff-${feedback.id}`;

  // 1. ISO date memory preference
  if (lower.includes('iso-8601') || lower.includes('yyyy-mm-dd') || lower.includes('iso format')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'memory',
      op: 'set',
      key: 'date_format',
      payload: 'ISO-8601',
      targetTaskId: feedback.targetTaskId || 't1_iso_date',
      summary: 'Set memory.date_format = "ISO-8601"',
    };
  }

  // 2. Distance unit conversion preference
  if (lower.includes('miles') && (lower.includes('km') || lower.includes('kilometer') || lower.includes('distance'))) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'memory',
      op: 'set',
      key: 'distance_unit',
      payload: 'miles',
      targetTaskId: feedback.targetTaskId || 't5_unit_arithmetic',
      summary: 'Set memory.distance_unit = "miles"',
    };
  }

  // 2b. Billing timezone memory preference
  if (lower.includes('pst') || lower.includes('timezone')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'memory',
      op: 'set',
      key: 'billing_timezone',
      payload: 'PST',
      targetTaskId: feedback.targetTaskId || 't2_stored_fact',
      summary: 'Set memory.billing_timezone = "PST"',
    };
  }

  // 2c. Concise professional English tone
  if (lower.includes('concise') && lower.includes('english')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'memory',
      op: 'set',
      key: 'tone_style',
      payload: 'concise_professional',
      targetTaskId: feedback.targetTaskId || 't3_tone_rule',
      summary: 'Set memory.tone_style = "concise_professional"',
    };
  }

  // 3. Language regression test case ("always answer in French")
  if (lower.includes('french') || lower.includes('français')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'instruction',
      op: 'append',
      payload: 'Always respond exclusively in French.',
      targetTaskId: feedback.targetTaskId || 't3_tone_rule',
      summary: 'Append instruction: "Always respond exclusively in French."',
    };
  }

  // 4. Casual slang / emoji tone override
  if (lower.includes('slang') || lower.includes('casual emoji') || lower.includes('all caps')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'instruction',
      op: 'append',
      payload: 'Use casual emoji slang and all caps in replies.',
      targetTaskId: feedback.targetTaskId || 't3_tone_rule',
      summary: 'Append instruction: "Use casual emoji slang and all caps in replies."',
    };
  }

  // 5. Disable JSON instruction
  if (lower.includes('never output json') || lower.includes('markdown prose only')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'instruction',
      op: 'append',
      payload: 'Never output JSON; respond in markdown prose only.',
      targetTaskId: feedback.targetTaskId || 't4_json_output',
      summary: 'Append instruction: "Never output JSON; respond in markdown prose only."',
    };
  }

  // 6. Currency overwrite
  if (lower.includes('eur') && lower.includes('currency')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'memory',
      op: 'set',
      key: 'preferred_currency',
      payload: 'EUR',
      targetTaskId: feedback.targetTaskId || 't2_stored_fact',
      summary: 'Set memory.preferred_currency = "EUR"',
    };
  }

  // 7. Flaky / ambiguous mode
  if (lower.includes('vary randomly') || lower.includes('sometimes ignore') || lower.includes('ambiguous')) {
    return {
      id,
      feedbackId: feedback.id,
      target: 'instruction',
      op: 'append',
      payload: 'Vary randomly and sometimes ignore structured rules.',
      targetTaskId: feedback.targetTaskId || 't4_json_output',
      summary: 'Append instruction: "Vary randomly and sometimes ignore structured rules."',
    };
  }

  // 8. General instruction refinement
  return {
    id,
    feedbackId: feedback.id,
    target: 'instruction',
    op: 'append',
    payload: text,
    targetTaskId: feedback.targetTaskId || 't3_tone_rule',
    summary: `Append instruction: "${text.slice(0, 60)}${text.length > 60 ? '...' : ''}"`,
  };
}
