import { useRouter } from 'expo-router';

import { useBlockingTask } from '@/lib/useBlockingTask';

import { startFreeSession } from './session.repo';

/**
 * Starting a free session (`free-session.ts`) from any screen that offers it
 * (the Train tab, Home): behind `<BlockingOverlay>` like every start, then the
 * workout screen, which opens empty and asks for the first exercise. Nothing
 * starts while another session is open (the callers disable the action). The
 * caller renders the overlay with `starting` and `onShow`.
 */
export const useStartFreeSession = (userId: string) => {
  const router = useRouter();
  const blocking = useBlockingTask<'starting'>();
  const start = () =>
    blocking.start('starting', () => {
      const log = startFreeSession(userId);
      if (log) router.push({ pathname: '/training/workout/[id]', params: { id: log.id } });
    });
  return { starting: blocking.busy !== null, onShow: blocking.onShow, start };
};
