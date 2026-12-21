import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  assertUnlocked,
  computeFreeLimit,
  gateItems,
  gateSummary,
  hasProAccess,
  isProActive,
  preview,
  PRO_REQUIRED,
} from '../../src/common/utils/content-gating.js';
import { lockCard, lockedWord } from '../../src/modules/content/content.lock.js';

const DAY = 86_400_000;
const future = () => new Date(Date.now() + DAY);
const past = () => new Date(Date.now() - DAY);

describe('computeFreeLimit', () => {
  it.each([
    [-5, 0],
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 2],
    [10, 3],
    [11, 4],
    [100, 30],
    [405, 122],
    [4285, 1286],
  ])('%i items → %i free', (total, free) => {
    expect(computeFreeLimit(total)).toBe(free);
  });
});

describe('hasProAccess / isProActive', () => {
  it('guests have no Pro access', () => {
    expect(hasProAccess(undefined)).toBe(false);
    expect(hasProAccess(null)).toBe(false);
  });

  it('FREE learners have no Pro access, even with a future expiry', () => {
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'FREE', membershipExpiresAt: null })).toBe(false);
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'FREE', membershipExpiresAt: future() })).toBe(false);
  });

  it('active PRO has access (Date or ISO string expiry)', () => {
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'PRO', membershipExpiresAt: future() })).toBe(true);
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'PRO', membershipExpiresAt: future().toISOString() })).toBe(true);
  });

  it('expired PRO, or PRO without an expiry, has no access', () => {
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'PRO', membershipExpiresAt: past() })).toBe(false);
    expect(hasProAccess({ role: 'LEARNER', membershipTier: 'PRO', membershipExpiresAt: null })).toBe(false);
  });

  it('ADMIN always has access', () => {
    expect(hasProAccess({ role: 'ADMIN', membershipTier: 'FREE', membershipExpiresAt: null })).toBe(true);
    expect(isProActive({ role: 'ADMIN' })).toBe(true);
  });

  it('EDITOR is treated like any learner', () => {
    expect(hasProAccess({ role: 'EDITOR', membershipTier: 'FREE' })).toBe(false);
  });
});

describe('gateItems', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, title: `Story ${i}`, paragraphs: ['secret'] }));
  const toLockCard = ({ id, title }: (typeof items)[number]) => ({ id, title });

  it('locks everything past the first 30% for non-Pro readers and strips their content', () => {
    const gated = gateItems(items, { isPro: false, total: items.length, toLockCard });
    expect(gated.map((item) => item.locked)).toEqual([false, false, false, true, true, true, true, true, true, true]);
    expect(gated[0]).toEqual({ ...items[0], locked: false });
    expect(gated[3]).toEqual({ id: 's3', title: 'Story 3', locked: true });
    expect(gated.filter((item) => item.locked).every((item) => !('paragraphs' in item))).toBe(true);
  });

  it('unlocks everything for Pro readers', () => {
    const gated = gateItems(items, { isPro: true, total: items.length, toLockCard });
    expect(gated.every((item) => item.locked === false && 'paragraphs' in item)).toBe(true);
  });

  it('uses the global index when the list is a filtered slice', () => {
    const slice = [items[1], items[7]];
    const gated = gateItems(slice, { isPro: false, total: 10, toLockCard, indexOf: (item) => items.indexOf(item) });
    expect(gated.map((item) => item.locked)).toEqual([false, true]);
  });

  it('treats unknown positions (-1) as locked', () => {
    const gated = gateItems([items[0]], { isPro: false, total: 10, toLockCard, indexOf: () => -1 });
    expect(gated[0].locked).toBe(true);
  });
});

describe('assertUnlocked / gateSummary', () => {
  it('throws 403 PRO_REQUIRED outside the free part for non-Pro readers', () => {
    expect(() => assertUnlocked(false, 2, 10)).not.toThrow();
    try {
      assertUnlocked(false, 3, 10);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getStatus()).toBe(403);
      expect((error as ForbiddenException).getResponse()).toMatchObject({ code: PRO_REQUIRED });
    }
    expect(() => assertUnlocked(false, -1, 10)).toThrow(ForbiddenException);
    expect(() => assertUnlocked(true, 9, 10)).not.toThrow();
  });

  it('summarises the split', () => {
    expect(gateSummary(false, 10)).toEqual({ total: 10, freeLimit: 3, requiresUpgrade: true });
    expect(gateSummary(true, 10)).toEqual({ total: 10, freeLimit: 3, requiresUpgrade: false });
    expect(gateSummary(false, 1)).toEqual({ total: 1, freeLimit: 1, requiresUpgrade: false });
  });
});

describe('lock cards', () => {
  it('stories keep title/level and a short preview, never paragraphs', () => {
    const card = lockCard('STORY', {
      id: 'office-3',
      title: 'The meeting',
      bnTitle: 'মিটিং',
      level: 'B1',
      minutes: 4,
      blurb: 'word '.repeat(100),
      paragraphs: ['full text'],
      audioUrl: '/a.mp3',
      editorAddedField: 'x',
    });
    expect(card).toMatchObject({ id: 'office-3', title: 'The meeting', bnTitle: 'মিটিং', level: 'B1', minutes: 4 });
    expect(String(card.preview).length).toBeLessThanOrEqual(141);
    expect(card.blurb).toBe(card.preview);
    expect(card).not.toHaveProperty('paragraphs');
    expect(card).not.toHaveProperty('audioUrl');
    expect(card).not.toHaveProperty('editorAddedField');
  });

  it('strips the answer part of each content type', () => {
    expect(lockCard('REHEARSAL', { id: 'r', title: 'Call', lines: [{}], partner: { name: 'A' } })).toEqual({
      id: 'r',
      title: 'Call',
      partner: { name: 'A' },
    });
    expect(lockCard('FIX', { id: 'f', wrong: 'I am agree', right: 'I agree', bnWhy: '…', category: 'office' })).toEqual({
      id: 'f',
      wrong: 'I am agree',
      category: 'office',
    });
    expect(lockCard('PHRASE', { id: 'p', bn: 'আমি', situation: 's', variants: [{ en: 'I' }], roman: ['ami'] })).toEqual({
      id: 'p',
      bn: 'আমি',
      situation: 's',
    });
    expect(lockCard('MISSION', { id: 'm', title: 'Job', steps: [{}], wordIds: ['w'] })).toEqual({ id: 'm', title: 'Job' });
    expect(lockCard('SOUND_PAIR', { id: 'sp', contrast: 'v/w', a: 'vest', b: 'west', bnTip: 'tip' })).toEqual({
      id: 'sp',
      contrast: 'v/w',
    });
    const lesson = lockCard('GRAMMAR_LESSON', { slug: 'g', title: 'Tenses', intro: 'Intro', rules: [{}], quiz: [{}] });
    expect(lesson).toEqual({ slug: 'g', title: 'Tenses', intro: 'Intro', preview: 'Intro' });
  });

  it('locked words keep only id, lemma, part of speech and level', () => {
    expect(
      lockedWord({
        id: 'w1',
        lemma: 'deadline',
        partOfSpeech: 'NOUN',
        level: 'B1',
        frequencyRank: 900,
        meanings: [{ bnMeaning: 'শেষ সময়' }],
        examples: [{ en: 'x' }],
        bnHook: 'hook',
      }),
    ).toEqual({ id: 'w1', lemma: 'deadline', partOfSpeech: 'NOUN', level: 'B1', frequencyRank: 900 });
  });

  it('preview shortens on a word boundary', () => {
    expect(preview('short')).toBe('short');
    expect(preview(42)).toBeUndefined();
    const long = preview('alpha beta gamma delta epsilon', 12);
    expect(long).toBe('alpha beta…');
  });
});
