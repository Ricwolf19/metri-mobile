import { DemoFrame } from './DemoFrame';
import { isDemoId } from './ids';
import { DEMOS } from './registry';

/**
 * A guide's `metri-demo` block (`markdown-blocks.ts`): the demo in its frame,
 * or NOTHING for an id this build does not have — a guide synced after an
 * older app shipped must never show the fence as code.
 */
export const DocDemo = ({
  id,
  params,
}: {
  id: string;
  params: Readonly<Record<string, string>>;
}) => {
  if (!isDemoId(id)) return null;
  const Demo = DEMOS[id]();
  return <DemoFrame>{(round) => <Demo key={round} params={params} />}</DemoFrame>;
};
