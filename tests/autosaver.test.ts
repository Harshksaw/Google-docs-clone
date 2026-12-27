import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { Autosaver, type SaveState } from '@/lib/autosaver';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup(save: (content: string, baseVersion: number) => Promise<{ version: number }>) {
  const states: SaveState[] = [];
  const spy = vi.fn(save);
  const saver = new Autosaver({ version: 1, save: spy, onChange: (s) => states.push(s), delayMs: 100, retryMs: 500 });
  return { saver, save: spy, last: () => states.at(-1) };
}

it('waits for a pause in typing, then saves only the latest text', async () => {
  const { saver, save, last } = setup(async (_c, v) => ({ version: v + 1 }));
  saver.change('a');
  await vi.advanceTimersByTimeAsync(60);
  saver.change('ab');
  await vi.advanceTimersByTimeAsync(100);
  expect(save.mock.calls).toEqual([['ab', 1]]);
  expect(last()).toEqual({ kind: 'saved' });
  expect(saver.dirty).toBe(false);
});

it('sends text typed during a slow save afterwards, using the new version', async () => {
  const { saver, save } = setup(async (_c, v) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { version: v + 1 };
  });
  saver.change('first');
  await vi.advanceTimersByTimeAsync(150);
  saver.change('second');
  await vi.advanceTimersByTimeAsync(1000);
  expect(save.mock.calls).toEqual([['first', 1], ['second', 2]]);
});

it('retries after a connection failure without losing text', async () => {
  let online = false;
  const { saver, save, last } = setup(async (_c, v) => {
    if (!online) throw new ApiError(0, 'test', 'offline');
    return { version: v + 1 };
  });
  saver.change('text');
  await vi.advanceTimersByTimeAsync(100);
  expect(last()?.kind).toBe('retrying');
  online = true;
  await vi.advanceTimersByTimeAsync(500);
  expect(save).toHaveBeenLastCalledWith('text', 1);
  expect(last()?.kind).toBe('saved');
});

it('stops saving on a conflict and stays dirty until reset', async () => {
  const { saver, save, last } = setup(async () => {
    throw new ApiError(409, 'test', 'Leo saved a newer version');
  });
  saver.change('mine');
  await vi.advanceTimersByTimeAsync(100);
  expect(last()).toMatchObject({ kind: 'blocked', reason: 'conflict' });
  saver.change('mine, more');
  await vi.advanceTimersByTimeAsync(5000);
  expect(save).toHaveBeenCalledTimes(1);
  expect(saver.dirty).toBe(true);
  saver.reset(7);
  expect(saver.dirty).toBe(false);
  expect(saver.currentVersion).toBe(7);
});
