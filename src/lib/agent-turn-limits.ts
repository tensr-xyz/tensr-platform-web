/**
 * How long one chat turn may wait in total. A single signal covers every resume hop and the
 * wait on the saved turn, so it has to outlast them: a hop is bounded by the stream function
 * (240s) and a run can need several hops (TEN-277).
 */
export const AGENT_TURN_MAX_MS = 15 * 60_000;
