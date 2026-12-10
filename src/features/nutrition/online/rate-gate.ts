/**
 * A budget of `max` requests per `windowMs`, sliding: `take` spends one if any is left. Open Food
 * Facts allows 10 searches a minute per IP and bans past it, so the phone keeps under that on its
 * own (`client.ts`); a search over budget is answered as unavailable, quietly, and the next one
 * after the window goes out. The clock is passed in for the tests.
 */
export const createRateGate = ({
  max,
  windowMs,
  now = Date.now,
}: {
  max: number;
  windowMs: number;
  now?: () => number;
}) => {
  let spent: number[] = [];
  return {
    take: (): boolean => {
      const at = now();
      spent = spent.filter((t) => at - t < windowMs);
      if (spent.length >= max) return false;
      spent.push(at);
      return true;
    },
  };
};
