import { describe, expect, it } from '../expect.js'
import {
  getReplaceActorCostInCredits,
  getReplaceActorCostInDollars,
  REPLACE_ACTOR_CREDITS_PER_SECOND,
  REPLACE_ACTOR_USD_PER_SECOND,
} from './replace-actor.js'

describe('replace-actor billing', () => {
  it('computes credits from input video duration', () => {
    expect(getReplaceActorCostInCredits({ videoDurationSeconds: 5 })).toBe(
      5 * REPLACE_ACTOR_CREDITS_PER_SECOND,
    )
    expect(getReplaceActorCostInCredits({ videoDurationSeconds: 5.2 })).toBe(
      Math.round(5.2 * REPLACE_ACTOR_CREDITS_PER_SECOND),
    )
  })

  it('computes dollars from input video duration', () => {
    expect(getReplaceActorCostInDollars({ videoDurationSeconds: 5 })).toBe(
      5 * REPLACE_ACTOR_USD_PER_SECOND,
    )
    expect(getReplaceActorCostInDollars({ videoDurationSeconds: 5.2 })).toBe(
      Math.round(5.2 * REPLACE_ACTOR_USD_PER_SECOND * 100) / 100,
    )
  })

  it('returns zero when duration is unknown', () => {
    expect(getReplaceActorCostInCredits({})).toBe(0)
    expect(getReplaceActorCostInDollars({})).toBe(0)
  })
})
